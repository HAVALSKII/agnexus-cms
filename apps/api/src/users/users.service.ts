import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { CreateUserDto } from './dto/create-user.dto';
import { FindUsersDto } from './dto/find-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const SUPER_ADMIN_ROLE = 'SUPER_ADMIN';

const USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  isActive: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  roles: {
    select: {
      role: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

type AuditContext = {
  actorId: string;
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(dto: FindUsersDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const search = dto.search?.trim();

    const where: Prisma.UserWhereInput = {
      ...(dto.isActive !== undefined && {
        isActive: dto.isActive,
      }),
      ...(search && {
        OR: [
          {
            email: {
              contains: search,
              mode: 'insensitive',
            },
          },
          {
            displayName: {
              contains: search,
              mode: 'insensitive',
            },
          },
        ],
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async create(dto: CreateUserDto, context: AuditContext) {
    const email = dto.email.trim().toLowerCase();
    const displayName = dto.displayName.trim();

    if (displayName.length < 2) {
      throw new BadRequestException(
        'Display name must contain at least 2 characters',
      );
    }

    const roleIds = [...new Set(dto.roleIds ?? [])];

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const roles = await tx.role.findMany({
            where: {
              id: {
                in: roleIds,
              },
            },
            select: {
              id: true,
              slug: true,
            },
          });

          if (roles.length !== roleIds.length) {
            throw new BadRequestException('One or more roles do not exist');
          }

          const assignsSuperAdmin = roles.some(
            (role) => role.slug === SUPER_ADMIN_ROLE,
          );

          if (assignsSuperAdmin) {
            await this.lockSuperAdminChanges(tx);

            await this.ensureActorIsSuperAdmin(
              tx,
              context.actorId,
              'Only an active SUPER_ADMIN can assign the SUPER_ADMIN role',
            );
          }

          const user = await tx.user.create({
            data: {
              email,
              displayName,
              passwordHash,
              isActive: true,
              ...(roleIds.length > 0 && {
                roles: {
                  create: roleIds.map((roleId) => ({
                    role: {
                      connect: { id: roleId },
                    },
                  })),
                },
              }),
            },
            select: USER_SELECT,
          });

          await tx.auditLog.create({
            data: {
              actorId: context.actorId,
              action: 'user.created',
              entityType: 'USER',
              entityId: user.id,
              changes: {
                email: user.email,
                displayName: user.displayName,
                roleIds,
              },
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
            },
          });

          return user;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async update(id: string, dto: UpdateUserDto, context: AuditContext) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Update payload cannot be empty');
    }

    const existing = await this.findOne(id);

    const data: Prisma.UserUpdateInput = {};

    if (dto.email !== undefined) {
      data.email = dto.email.trim().toLowerCase();
    }

    if (dto.displayName !== undefined) {
      const displayName = dto.displayName.trim();

      if (displayName.length < 2) {
        throw new BadRequestException(
          'Display name must contain at least 2 characters',
        );
      }

      data.displayName = displayName;
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id },
          data,
          select: USER_SELECT,
        });

        await tx.auditLog.create({
          data: {
            actorId: context.actorId,
            action: 'user.updated',
            entityType: 'USER',
            entityId: id,
            changes: {
              fields: Object.keys(dto),
              previous: {
                email: existing.email,
                displayName: existing.displayName,
              },
              current: {
                email: user.email,
                displayName: user.displayName,
              },
            },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
        });

        return user;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async updateRoles(id: string, roleIds: string[], context: AuditContext) {
    const uniqueRoleIds = [...new Set(roleIds)];

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Serialize all role changes. This prevents another transaction
          // from changing SUPER_ADMIN membership while this operation runs.
          await this.lockSuperAdminChanges(tx);

          const user = await tx.user.findUnique({
            where: { id },
            select: {
              id: true,
              isActive: true,
              roles: {
                select: {
                  role: {
                    select: {
                      id: true,
                      slug: true,
                    },
                  },
                },
              },
            },
          });

          if (!user) {
            throw new NotFoundException('User not found');
          }

          const roles = await tx.role.findMany({
            where: {
              id: {
                in: uniqueRoleIds,
              },
            },
            select: {
              id: true,
              slug: true,
            },
          });

          if (roles.length !== uniqueRoleIds.length) {
            throw new BadRequestException('One or more roles do not exist');
          }

          const hadSuperAdmin = user.roles.some(
            (item) => item.role.slug === SUPER_ADMIN_ROLE,
          );

          const hasSuperAdmin = roles.some(
            (role) => role.slug === SUPER_ADMIN_ROLE,
          );

          if (hadSuperAdmin || hasSuperAdmin) {
            await this.ensureActorIsSuperAdmin(tx, context.actorId);
          }

          if (hadSuperAdmin && !hasSuperAdmin && user.isActive) {
            await this.ensureAnotherActiveSuperAdminExists(tx, id);
          }

          await tx.userRole.deleteMany({
            where: { userId: id },
          });

          if (uniqueRoleIds.length > 0) {
            await tx.userRole.createMany({
              data: uniqueRoleIds.map((roleId) => ({
                userId: id,
                roleId,
              })),
            });
          }

          const updatedUser = await tx.user.findUniqueOrThrow({
            where: { id },
            select: USER_SELECT,
          });

          await tx.auditLog.create({
            data: {
              actorId: context.actorId,
              action: 'user.roles.updated',
              entityType: 'USER',
              entityId: id,
              changes: {
                previousRoleIds: user.roles.map((item) => item.role.id),
                roleIds: uniqueRoleIds,
              },
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
            },
          });

          return updatedUser;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async updateStatus(id: string, isActive: boolean, context: AuditContext) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Status changes use the same lock as role changes.
          // This prevents deactivation racing with SUPER_ADMIN assignment.
          await this.lockSuperAdminChanges(tx);

          const existing = await tx.user.findUnique({
            where: { id },
            select: {
              id: true,
              isActive: true,
              roles: {
                select: {
                  role: {
                    select: {
                      slug: true,
                    },
                  },
                },
              },
            },
          });

          if (!existing) {
            throw new NotFoundException('User not found');
          }

          if (existing.isActive === isActive) {
            return tx.user.findUniqueOrThrow({
              where: { id },
              select: USER_SELECT,
            });
          }

          const isSuperAdmin = existing.roles.some(
            (item) => item.role.slug === SUPER_ADMIN_ROLE,
          );

          if (isSuperAdmin) {
            await this.ensureActorIsSuperAdmin(tx, context.actorId);
          }

          if (!isActive && isSuperAdmin) {
            await this.ensureAnotherActiveSuperAdminExists(tx, id);
          }

          const user = await tx.user.update({
            where: { id },
            data: { isActive },
            select: USER_SELECT,
          });

          if (!isActive) {
            await tx.session.updateMany({
              where: {
                userId: id,
                revokedAt: null,
              },
              data: {
                revokedAt: new Date(),
              },
            });
          }

          await tx.auditLog.create({
            data: {
              actorId: context.actorId,
              action: isActive ? 'user.activated' : 'user.deactivated',
              entityType: 'USER',
              entityId: id,
              changes: {
                isActive,
              },
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
            },
          });

          return user;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  private async lockSuperAdminChanges(
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    // All operations changing roles or active status use the same
    // transaction-scoped PostgreSQL advisory lock.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(72194621, 1)`;
  }

  private async ensureActorIsSuperAdmin(
    tx: Prisma.TransactionClient,
    actorId: string,
    message = 'Only an active SUPER_ADMIN can manage SUPER_ADMIN accounts',
  ): Promise<void> {
    const assignment = await tx.userRole.findFirst({
      where: {
        userId: actorId,
        role: {
          slug: SUPER_ADMIN_ROLE,
        },
        user: {
          isActive: true,
        },
      },
      select: {
        userId: true,
      },
    });

    if (!assignment) {
      throw new ForbiddenException(message);
    }
  }

  private async ensureAnotherActiveSuperAdminExists(
    tx: Prisma.TransactionClient,
    excludedUserId: string,
  ): Promise<void> {
    const count = await tx.userRole.count({
      where: {
        userId: {
          not: excludedUserId,
        },
        role: {
          slug: SUPER_ADMIN_ROLE,
        },
        user: {
          isActive: true,
        },
      },
    });

    if (count < 1) {
      throw new ConflictException(
        'The last active SUPER_ADMIN cannot be removed or deactivated',
      );
    }
  }

  private handlePrismaError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string'
    ) {
      switch (error.code) {
        case 'P2002':
          throw new ConflictException('A user with this email already exists');

        case 'P2025':
          throw new NotFoundException('User not found');

        case 'P2034':
          throw new ConflictException(
            'The operation conflicted with another update. Please retry.',
          );
      }
    }

    throw error;
  }
}
