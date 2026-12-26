import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';

import { PrismaService } from '../prisma/prisma.service';

import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  const tx = {
    user: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    role: {
      findMany: jest.fn(),
    },
    userRole: {
      findFirst: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    session: {
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  const prisma = {
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    role: {
      findMany: jest.fn(),
    },
    userRole: {
      findFirst: jest.fn(),
    },
    session: {
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const context = {
    actorId: 'admin-id',
    ipAddress: '127.0.0.1',
    userAgent: 'Jest',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation((operation: unknown) => {
      if (Array.isArray(operation)) {
        return Promise.all(operation);
      }

      if (typeof operation === 'function') {
        return operation(tx);
      }

      throw new Error('Unsupported transaction operation');
    });

    tx.$queryRaw.mockResolvedValue([]);

    tx.user.create.mockResolvedValue({});
    tx.user.update.mockResolvedValue({});
    tx.user.findUnique.mockResolvedValue(null);
    tx.user.findUniqueOrThrow.mockResolvedValue({});

    tx.role.findMany.mockResolvedValue([]);

    tx.userRole.findFirst.mockResolvedValue(null);
    tx.userRole.count.mockResolvedValue(0);
    tx.userRole.deleteMany.mockResolvedValue({ count: 0 });
    tx.userRole.createMany.mockResolvedValue({ count: 0 });

    tx.session.updateMany.mockResolvedValue({ count: 0 });
    tx.auditLog.create.mockResolvedValue({});

    service = new UsersService(prisma as unknown as PrismaService);
  });

  describe('findAll', () => {
    it('returns paginated users', async () => {
      const users = [{ id: 'user-1', email: 'user@example.com' }];

      prisma.user.findMany.mockResolvedValue(users);
      prisma.user.count.mockResolvedValue(1);

      await expect(service.findAll({ page: 1, limit: 20 })).resolves.toEqual({
        items: users,
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        }),
      );
    });

    it('applies search and status filters', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await service.findAll({
        page: 2,
        limit: 10,
        search: '  admin  ',
        isActive: false,
      });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: false,
            OR: [
              {
                email: {
                  contains: 'admin',
                  mode: 'insensitive',
                },
              },
              {
                displayName: {
                  contains: 'admin',
                  mode: 'insensitive',
                },
              },
            ],
          },
          skip: 10,
          take: 10,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('returns a user by ID', async () => {
      const user = {
        id: 'user-id',
        email: 'user@example.com',
      };

      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.findOne('user-id')).resolves.toEqual(user);
    });

    it('throws when the user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('creates a user with a hashed password and audit log', async () => {
      tx.role.findMany.mockResolvedValue([
        { id: 'editor-role-id', slug: 'EDITOR' },
      ]);

      const createdUser = {
        id: 'new-user-id',
        email: 'new@example.com',
        displayName: 'New User',
        isActive: true,
        roles: [
          {
            role: {
              id: 'editor-role-id',
              name: 'Editor',
              slug: 'EDITOR',
            },
          },
        ],
      };

      tx.user.create.mockImplementation(async (args) => {
        const passwordHash = args.data.passwordHash;

        expect(passwordHash).not.toBe('StrongPassword123!');
        await expect(
          argon2.verify(passwordHash, 'StrongPassword123!'),
        ).resolves.toBe(true);

        return createdUser;
      });

      const result = await service.create(
        {
          email: '  NEW@example.com ',
          displayName: ' New User ',
          password: 'StrongPassword123!',
          roleIds: ['editor-role-id'],
        },
        context,
      );

      expect(result).toEqual(createdUser);

      expect(tx.role.findMany).toHaveBeenCalled();
      expect(tx.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'new@example.com',
            displayName: 'New User',
            isActive: true,
            roles: {
              create: [
                {
                  role: {
                    connect: {
                      id: 'editor-role-id',
                    },
                  },
                },
              ],
            },
          }),
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: context.actorId,
            action: 'user.created',
            entityType: 'USER',
            entityId: 'new-user-id',
          }),
        }),
      );

      expect(JSON.stringify(result)).not.toContain('passwordHash');
    });

    it('rejects unknown roles', async () => {
      tx.role.findMany.mockResolvedValue([]);

      await expect(
        service.create(
          {
            email: 'user@example.com',
            displayName: 'New User',
            password: 'StrongPassword123!',
            roleIds: ['missing-role-id'],
          },
          context,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(tx.user.create).not.toHaveBeenCalled();
    });

    it('rejects assigning SUPER_ADMIN to a non-super-admin actor', async () => {
      tx.role.findMany.mockResolvedValue([
        { id: 'super-role-id', slug: 'SUPER_ADMIN' },
      ]);
      tx.userRole.findFirst.mockResolvedValue(null);

      await expect(
        service.create(
          {
            email: 'user@example.com',
            displayName: 'New User',
            password: 'StrongPassword123!',
            roleIds: ['super-role-id'],
          },
          context,
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.userRole.findFirst).toHaveBeenCalled();
      expect(tx.user.create).not.toHaveBeenCalled();

      expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        tx.userRole.findFirst.mock.invocationCallOrder[0],
      );
    });

    it('rejects a display name shorter than two characters', async () => {
      await expect(
        service.create(
          {
            email: 'user@example.com',
            displayName: ' A ',
            password: 'StrongPassword123!',
          },
          context,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('updates user data and writes an audit log', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id',
        email: 'old@example.com',
        displayName: 'Old Name',
      });

      const updatedUser = {
        id: 'user-id',
        email: 'new@example.com',
        displayName: 'New Name',
      };

      tx.user.update.mockResolvedValue(updatedUser);

      await expect(
        service.update(
          'user-id',
          {
            email: ' NEW@example.com ',
            displayName: 'New Name',
          },
          context,
        ),
      ).resolves.toEqual(updatedUser);

      expect(tx.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-id' },
          data: {
            email: 'new@example.com',
            displayName: 'New Name',
          },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalled();
    });

    it('rejects an empty update payload', async () => {
      await expect(service.update('user-id', {}, context)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects an unknown user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing-id', { displayName: 'New Name' }, context),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateRoles', () => {
    it('replaces user roles and writes an audit log', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'user-id',
        isActive: true,
        roles: [
          {
            role: {
              id: 'old-role-id',
              slug: 'EDITOR',
            },
          },
        ],
      });

      tx.role.findMany.mockResolvedValue([
        {
          id: 'new-role-id',
          slug: 'ADMIN',
        },
      ]);

      tx.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-id',
        roles: [
          {
            role: {
              id: 'new-role-id',
              name: 'Admin',
              slug: 'ADMIN',
            },
          },
        ],
      });

      const result = await service.updateRoles(
        'user-id',
        ['new-role-id'],
        context,
      );

      expect(result.id).toBe('user-id');

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.user.findUnique).toHaveBeenCalled();
      expect(tx.role.findMany).toHaveBeenCalled();

      expect(tx.userRole.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-id' },
      });

      expect(tx.userRole.createMany).toHaveBeenCalledWith({
        data: [
          {
            userId: 'user-id',
            roleId: 'new-role-id',
          },
        ],
      });

      expect(tx.auditLog.create).toHaveBeenCalled();
    });

    it('rejects assigning an unknown role', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'user-id',
        isActive: true,
        roles: [],
      });

      tx.role.findMany.mockResolvedValue([]);

      await expect(
        service.updateRoles('user-id', ['missing-role-id'], context),
      ).rejects.toThrow(BadRequestException);

      expect(tx.userRole.deleteMany).not.toHaveBeenCalled();
    });

    it('rejects removing the last active SUPER_ADMIN', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'super-admin-id',
        isActive: true,
        roles: [
          {
            role: {
              id: 'super-role-id',
              slug: 'SUPER_ADMIN',
            },
          },
        ],
      });

      tx.role.findMany.mockResolvedValue([]);

      tx.userRole.findFirst.mockResolvedValue({
        userId: context.actorId,
      });

      tx.userRole.count.mockResolvedValue(0);

      await expect(
        service.updateRoles('super-admin-id', [], context),
      ).rejects.toThrow(ConflictException);

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.userRole.findFirst).toHaveBeenCalled();
      expect(tx.userRole.count).toHaveBeenCalled();

      expect(tx.userRole.deleteMany).not.toHaveBeenCalled();

      expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        tx.userRole.findFirst.mock.invocationCallOrder[0],
      );
    });

    it('rejects managing SUPER_ADMIN roles when the actor is not SUPER_ADMIN', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'super-admin-id',
        isActive: true,
        roles: [
          {
            role: {
              id: 'super-role-id',
              slug: 'SUPER_ADMIN',
            },
          },
        ],
      });

      tx.role.findMany.mockResolvedValue([]);

      tx.userRole.findFirst.mockResolvedValue(null);

      await expect(
        service.updateRoles('super-admin-id', [], context),
      ).rejects.toThrow(ForbiddenException);

      expect(tx.userRole.deleteMany).not.toHaveBeenCalled();
      expect(tx.userRole.count).not.toHaveBeenCalled();
    });

    it('throws when the target user does not exist', async () => {
      tx.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateRoles('missing-id', [], context),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('deactivates a user and revokes active sessions', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'user-id',
        isActive: true,
        roles: [],
      });

      tx.user.update.mockResolvedValue({
        id: 'user-id',
        email: 'user@example.com',
        isActive: false,
        roles: [],
      });

      const result = await service.updateStatus('user-id', false, context);

      expect(result.isActive).toBe(false);

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.user.findUnique).toHaveBeenCalled();

      expect(tx.session.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-id',
          revokedAt: null,
        },
        data: {
          revokedAt: expect.any(Date),
        },
      });

      expect(tx.auditLog.create).toHaveBeenCalled();
    });

    it('rejects deactivating the last active SUPER_ADMIN', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'super-admin-id',
        isActive: true,
        roles: [
          {
            role: {
              slug: 'SUPER_ADMIN',
            },
          },
        ],
      });

      tx.userRole.findFirst.mockResolvedValue({
        userId: context.actorId,
      });

      tx.userRole.count.mockResolvedValue(0);

      await expect(
        service.updateStatus('super-admin-id', false, context),
      ).rejects.toThrow(ConflictException);

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.userRole.findFirst).toHaveBeenCalled();
      expect(tx.userRole.count).toHaveBeenCalled();

      expect(tx.user.update).not.toHaveBeenCalled();

      expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        tx.userRole.findFirst.mock.invocationCallOrder[0],
      );
    });

    it('rejects managing SUPER_ADMIN status when the actor is not SUPER_ADMIN', async () => {
      tx.user.findUnique.mockResolvedValue({
        id: 'super-admin-id',
        isActive: true,
        roles: [
          {
            role: {
              slug: 'SUPER_ADMIN',
            },
          },
        ],
      });

      tx.userRole.findFirst.mockResolvedValue(null);

      await expect(
        service.updateStatus('super-admin-id', false, context),
      ).rejects.toThrow(ForbiddenException);

      expect(tx.user.update).not.toHaveBeenCalled();
      expect(tx.userRole.count).not.toHaveBeenCalled();
    });

    it('throws when the user does not exist', async () => {
      tx.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatus('missing-id', false, context),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
