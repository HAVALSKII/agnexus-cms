import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

const SYSTEM_ROLE_SLUGS = ['SUPER_ADMIN', 'ADMIN', 'EDITOR'] as const;

const ROLE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      users: true,
    },
  },
} satisfies Prisma.RoleSelect;

type AuditContext = {
  actorId: string;
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.role.findMany({
      select: {
        ...ROLE_SELECT,
        permissions: {
          select: {
            permission: {
              select: {
                id: true,
                key: true,
                description: true,
              },
            },
          },
        },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async findPermissions() {
    return this.prisma.permission.findMany({
      select: {
        id: true,
        key: true,
        description: true,
        createdAt: true,
        _count: {
          select: {
            roles: true,
          },
        },
      },
      orderBy: [{ key: 'asc' }, { id: 'asc' }],
    });
  }

  async findOne(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      select: {
        ...ROLE_SELECT,
        permissions: {
          select: {
            permission: {
              select: {
                id: true,
                key: true,
                description: true,
              },
            },
          },
          orderBy: {
            permission: {
              key: 'asc',
            },
          },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    return role;
  }

  async create(dto: CreateRoleDto, context: AuditContext) {
    const name = dto.name.trim();
    const slug = dto.slug.trim();
    const description = dto.description?.trim() || null;
    const permissionIds = [...new Set(dto.permissionIds ?? [])];

    if (name.length < 2) {
      throw new BadRequestException(
        'Role name must contain at least 2 characters',
      );
    }

    if (this.isSystemRole(slug)) {
      throw new BadRequestException('This slug is reserved for a system role');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.validatePermissions(tx, permissionIds);

        const role = await tx.role.create({
          data: {
            name,
            slug,
            description,
            ...(permissionIds.length > 0 && {
              permissions: {
                create: permissionIds.map((permissionId) => ({
                  permission: {
                    connect: { id: permissionId },
                  },
                })),
              },
            }),
          },
          select: ROLE_SELECT,
        });

        await tx.auditLog.create({
          data: {
            actorId: context.actorId,
            action: 'role.created',
            entityType: 'ROLE',
            entityId: role.id,
            changes: {
              name,
              slug,
              description,
              permissionIds,
            },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
        });

        return role;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async update(id: string, dto: UpdateRoleDto, context: AuditContext) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Update payload cannot be empty');
    }

    const name = dto.name?.trim();

    if (name !== undefined && name.length < 2) {
      throw new BadRequestException(
        'Role name must contain at least 2 characters',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockRole(tx, id);

        const existing = await tx.role.findUnique({
          where: { id },
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
          },
        });

        if (!existing) {
          throw new NotFoundException('Role not found');
        }

        if (this.isSystemRole(existing.slug) && name !== undefined) {
          throw new BadRequestException('System role names cannot be changed');
        }

        const role = await tx.role.update({
          where: { id },
          data: {
            ...(name !== undefined && { name }),
            ...(dto.description !== undefined && {
              description: dto.description.trim() || null,
            }),
          },
          select: ROLE_SELECT,
        });

        await tx.auditLog.create({
          data: {
            actorId: context.actorId,
            action: 'role.updated',
            entityType: 'ROLE',
            entityId: id,
            changes: {
              previous: {
                name: existing.name,
                description: existing.description,
              },
              current: {
                name: role.name,
                description: role.description,
              },
              fields: Object.keys(dto),
            },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
        });

        return role;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async updatePermissions(
    id: string,
    permissionIds: string[],
    context: AuditContext,
  ) {
    const uniquePermissionIds = [...new Set(permissionIds)];

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockRole(tx, id);

        const role = await tx.role.findUnique({
          where: { id },
          select: {
            id: true,
            slug: true,
            permissions: {
              select: {
                permissionId: true,
              },
            },
          },
        });

        if (!role) {
          throw new NotFoundException('Role not found');
        }

        if (role.slug === 'SUPER_ADMIN') {
          throw new BadRequestException(
            'SUPER_ADMIN permissions cannot be changed',
          );
        }

        await this.validatePermissions(tx, uniquePermissionIds);

        const previousPermissionIds = role.permissions.map(
          (item) => item.permissionId,
        );

        await tx.rolePermission.deleteMany({
          where: { roleId: id },
        });

        if (uniquePermissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: uniquePermissionIds.map((permissionId) => ({
              roleId: id,
              permissionId,
            })),
          });
        }

        const updatedRole = await tx.role.findUniqueOrThrow({
          where: { id },
          select: {
            ...ROLE_SELECT,
            permissions: {
              select: {
                permission: {
                  select: {
                    id: true,
                    key: true,
                    description: true,
                  },
                },
              },
              orderBy: {
                permission: {
                  key: 'asc',
                },
              },
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: context.actorId,
            action: 'role.permissions.updated',
            entityType: 'ROLE',
            entityId: id,
            changes: {
              previousPermissionIds,
              permissionIds: uniquePermissionIds,
            },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
        });

        return updatedRole;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(id: string, context: AuditContext) {
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockRole(tx, id);

        const role = await tx.role.findUnique({
          where: { id },
          select: {
            id: true,
            name: true,
            slug: true,
            users: {
              select: {
                userId: true,
              },
            },
          },
        });

        if (!role) {
          throw new NotFoundException('Role not found');
        }

        if (this.isSystemRole(role.slug)) {
          throw new BadRequestException('System roles cannot be deleted');
        }

        if (role.users.length > 0) {
          throw new ConflictException(
            'Role assigned to users cannot be deleted',
          );
        }

        await tx.role.delete({
          where: { id },
        });

        await tx.auditLog.create({
          data: {
            actorId: context.actorId,
            action: 'role.deleted',
            entityType: 'ROLE',
            entityId: id,
            changes: {
              name: role.name,
              slug: role.slug,
            },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
        });
      });

      return { success: true };
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  private isSystemRole(slug: string): boolean {
    return (SYSTEM_ROLE_SLUGS as readonly string[]).includes(slug);
  }

  private async validatePermissions(
    tx: Prisma.TransactionClient,
    permissionIds: string[],
  ): Promise<void> {
    if (permissionIds.length === 0) {
      return;
    }

    const permissions = await tx.permission.findMany({
      where: {
        id: {
          in: permissionIds,
        },
      },
      select: {
        id: true,
      },
    });

    if (permissions.length !== permissionIds.length) {
      throw new BadRequestException('One or more permissions do not exist');
    }
  }

  private async lockRole(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<void> {
    await tx.$queryRaw`
      SELECT id
      FROM roles
      WHERE id = ${id}::uuid
      FOR UPDATE
    `;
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
          throw new ConflictException('Role with this slug already exists');

        case 'P2025':
          throw new NotFoundException('Role not found');

        case 'P2003':
          throw new ConflictException(
            'Role is still referenced by another record',
          );

        case 'P2034':
          throw new ConflictException(
            'The operation conflicted with another update. Please retry.',
          );
      }
    }

    throw error;
  }
}
