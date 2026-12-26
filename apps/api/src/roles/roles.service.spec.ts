import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { RolesService } from './roles.service';

describe('RolesService', () => {
  let service: RolesService;

  const tx = {
    role: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    permission: {
      findMany: jest.fn(),
    },
    rolePermission: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  const prisma = {
    role: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    permission: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const context = {
    actorId: 'super-admin-id',
    ipAddress: '127.0.0.1',
    userAgent: 'Jest',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation((operation: unknown) => {
      if (typeof operation === 'function') {
        return operation(tx);
      }

      throw new Error('Unsupported transaction operation');
    });

    tx.$queryRaw.mockResolvedValue([]);
    tx.role.create.mockResolvedValue({});
    tx.role.findUnique.mockResolvedValue(null);
    tx.role.findUniqueOrThrow.mockResolvedValue({});
    tx.role.update.mockResolvedValue({});
    tx.role.delete.mockResolvedValue({});
    tx.permission.findMany.mockResolvedValue([]);
    tx.rolePermission.deleteMany.mockResolvedValue({ count: 0 });
    tx.rolePermission.createMany.mockResolvedValue({ count: 0 });
    tx.auditLog.create.mockResolvedValue({});

    service = new RolesService(prisma as unknown as PrismaService);
  });

  describe('findAll', () => {
    it('returns roles with permissions', async () => {
      const roles = [{ id: 'role-id', slug: 'EDITOR' }];
      prisma.role.findMany.mockResolvedValue(roles);

      await expect(service.findAll()).resolves.toEqual(roles);

      expect(prisma.role.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
      );
    });
  });

  describe('findPermissions', () => {
    it('returns the permission catalog', async () => {
      const permissions = [{ id: 'permission-id', key: 'content.read' }];
      prisma.permission.findMany.mockResolvedValue(permissions);

      await expect(service.findPermissions()).resolves.toEqual(permissions);
    });
  });

  describe('findOne', () => {
    it('returns a role by ID', async () => {
      const role = { id: 'role-id', slug: 'EDITOR' };
      prisma.role.findUnique.mockResolvedValue(role);

      await expect(service.findOne('role-id')).resolves.toEqual(role);
    });

    it('throws when the role does not exist', async () => {
      prisma.role.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('creates a custom role and writes an audit log', async () => {
      tx.permission.findMany.mockResolvedValue([{ id: 'permission-id' }]);
      tx.role.create.mockResolvedValue({
        id: 'new-role-id',
        name: 'Content Manager',
        slug: 'CONTENT_MANAGER',
      });

      await service.create(
        {
          name: ' Content Manager ',
          slug: 'CONTENT_MANAGER',
          description: ' Content operations ',
          permissionIds: ['permission-id'],
        },
        context,
      );

      expect(tx.role.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'Content Manager',
            slug: 'CONTENT_MANAGER',
            description: 'Content operations',
          }),
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: context.actorId,
            action: 'role.created',
            entityType: 'ROLE',
            entityId: 'new-role-id',
          }),
        }),
      );
    });

    it('rejects reserved system role slugs', async () => {
      await expect(
        service.create(
          {
            name: 'Super Admin',
            slug: 'SUPER_ADMIN',
          },
          context,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(tx.role.create).not.toHaveBeenCalled();
    });

    it('rejects unknown permission IDs', async () => {
      tx.permission.findMany.mockResolvedValue([]);

      await expect(
        service.create(
          {
            name: 'Content Manager',
            slug: 'CONTENT_MANAGER',
            permissionIds: ['missing-permission-id'],
          },
          context,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(tx.role.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates a custom role', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        name: 'Editor',
        slug: 'EDITOR_CUSTOM',
        description: null,
      });
      tx.role.update.mockResolvedValue({
        id: 'role-id',
        name: 'Senior Editor',
      });

      await service.update('role-id', { name: 'Senior Editor' }, context);

      expect(tx.role.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'role-id' },
          data: { name: 'Senior Editor' },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalled();
    });

    it('allows updating a system role description', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        name: 'Administrator',
        slug: 'ADMIN',
        description: 'Old description',
      });
      tx.role.update.mockResolvedValue({
        id: 'role-id',
        name: 'Administrator',
        description: 'New description',
      });

      await service.update(
        'role-id',
        { description: 'New description' },
        context,
      );

      expect(tx.role.update).toHaveBeenCalled();
    });

    it('rejects renaming a system role', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        name: 'Administrator',
        slug: 'ADMIN',
        description: null,
      });

      await expect(
        service.update('role-id', { name: 'New Administrator' }, context),
      ).rejects.toThrow(BadRequestException);

      expect(tx.role.update).not.toHaveBeenCalled();
    });

    it('rejects an empty payload', async () => {
      await expect(service.update('role-id', {}, context)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws when the role does not exist', async () => {
      tx.role.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing-id', { description: 'Updated' }, context),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updatePermissions', () => {
    it('replaces permissions and writes an audit log', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        slug: 'CONTENT_MANAGER',
        permissions: [{ permissionId: 'old-permission-id' }],
      });
      tx.permission.findMany.mockResolvedValue([{ id: 'new-permission-id' }]);
      tx.role.findUniqueOrThrow.mockResolvedValue({
        id: 'role-id',
        slug: 'CONTENT_MANAGER',
        permissions: [],
      });

      await service.updatePermissions(
        'role-id',
        ['new-permission-id'],
        context,
      );

      expect(tx.rolePermission.deleteMany).toHaveBeenCalledWith({
        where: { roleId: 'role-id' },
      });

      expect(tx.rolePermission.createMany).toHaveBeenCalledWith({
        data: [
          {
            roleId: 'role-id',
            permissionId: 'new-permission-id',
          },
        ],
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'role.permissions.updated',
          }),
        }),
      );
    });

    it('rejects changing SUPER_ADMIN permissions', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        slug: 'SUPER_ADMIN',
        permissions: [],
      });

      await expect(
        service.updatePermissions('role-id', [], context),
      ).rejects.toThrow(BadRequestException);

      expect(tx.rolePermission.deleteMany).not.toHaveBeenCalled();
    });

    it('rejects unknown permission IDs', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        slug: 'CONTENT_MANAGER',
        permissions: [],
      });
      tx.permission.findMany.mockResolvedValue([]);

      await expect(
        service.updatePermissions(
          'role-id',
          ['missing-permission-id'],
          context,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(tx.rolePermission.deleteMany).not.toHaveBeenCalled();
    });

    it('throws when the role does not exist', async () => {
      tx.role.findUnique.mockResolvedValue(null);

      await expect(
        service.updatePermissions('missing-id', [], context),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes an unassigned custom role', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        name: 'Content Manager',
        slug: 'CONTENT_MANAGER',
        users: [],
      });

      await expect(service.remove('role-id', context)).resolves.toEqual({
        success: true,
      });

      expect(tx.role.delete).toHaveBeenCalledWith({
        where: { id: 'role-id' },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'role.deleted',
            entityId: 'role-id',
          }),
        }),
      );
    });

    it('rejects deleting a system role', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        name: 'Administrator',
        slug: 'ADMIN',
        users: [],
      });

      await expect(service.remove('role-id', context)).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.role.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting a role assigned to users', async () => {
      tx.role.findUnique.mockResolvedValue({
        id: 'role-id',
        name: 'Content Manager',
        slug: 'CONTENT_MANAGER',
        users: [{ userId: 'user-id' }],
      });

      await expect(service.remove('role-id', context)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.role.delete).not.toHaveBeenCalled();
    });

    it('throws when the role does not exist', async () => {
      tx.role.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing-id', context)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
