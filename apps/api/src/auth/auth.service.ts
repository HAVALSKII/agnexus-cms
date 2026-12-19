import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import * as argon2 from 'argon2';

import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { AUTH_ERROR_MESSAGE, SESSION_TTL_MS } from './auth.constants';
import { generateSessionToken, hashSessionToken } from './auth.utils';
import { AuthenticatedUser } from './auth.types';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(
    dto: LoginDto,
    request: Request,
  ): Promise<{
    token: string;
    sessionId: string;
    expiresAt: Date;
    user: AuthenticatedUser;
  }> {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      await this.writeLoginFailure(request);
      throw new UnauthorizedException(AUTH_ERROR_MESSAGE);
    }

    const passwordIsValid = await argon2.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordIsValid) {
      await this.writeLoginFailure(request);
      throw new UnauthorizedException(AUTH_ERROR_MESSAGE);
    }

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const session = await this.prisma.$transaction(async (tx) => {
      const createdSession = await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'auth.login.success',
          entityType: 'session',
          entityId: createdSession.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });

      return createdSession;
    });

    return {
      token,
      sessionId: session.id,
      expiresAt: session.expiresAt,
      user: this.mapUser(user),
    };
  }

  async validateSession(token: string): Promise<{
    session: {
      id: string;
      userId: string;
      expiresAt: Date;
    };
    user: AuthenticatedUser;
  } | null> {
    const tokenHash = hashSessionToken(token);

    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            roles: {
              include: {
                role: {
                  include: {
                    permissions: {
                      include: {
                        permission: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      !session.user.isActive
    ) {
      return null;
    }

    return {
      session: {
        id: session.id,
        userId: session.userId,
        expiresAt: session.expiresAt,
      },
      user: this.mapUser(session.user),
    };
  }

  async logout(
    sessionId: string,
    userId: string,
    request: Request,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: {
          id: sessionId,
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'auth.logout',
          entityType: 'session',
          entityId: sessionId,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });
    });
  }

  private mapUser(user: {
    id: string;
    email: string;
    displayName: string;
    roles: {
      role: {
        slug: string;
        permissions: {
          permission: {
            key: string;
          };
        }[];
      };
    }[];
  }): AuthenticatedUser {
    const roles = user.roles.map((item) => item.role.slug);

    const permissions = [
      ...new Set(
        user.roles.flatMap((item) =>
          item.role.permissions.map((permission) => permission.permission.key),
        ),
      ),
    ];

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      roles,
      permissions,
    };
  }

  private async writeLoginFailure(request: Request): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        action: 'auth.login.failure',
        entityType: 'auth',
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });
  }
}
