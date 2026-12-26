import { AuthenticatedUser } from '../auth/auth.types';

import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';

describe('RolesController', () => {
  let controller: RolesController;

  const rolesService = {
    findAll: jest.fn(),
    findPermissions: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updatePermissions: jest.fn(),
    remove: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'super-admin-id',
    email: 'admin@example.com',
    displayName: 'Super Admin',
    roles: ['SUPER_ADMIN'],
    permissions: ['roles.manage'],
  };

  const request = {
    ip: '127.0.0.1',
    headers: {
      'user-agent': 'Jest',
    },
  } as never;

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new RolesController(rolesService as unknown as RolesService);
  });

  it('passes list requests to the service', async () => {
    rolesService.findAll.mockResolvedValue([]);

    await controller.findAll();

    expect(rolesService.findAll).toHaveBeenCalled();
  });

  it('returns the permission catalog', async () => {
    rolesService.findPermissions.mockResolvedValue([]);

    await controller.findPermissions();

    expect(rolesService.findPermissions).toHaveBeenCalled();
  });

  it('passes role ID when getting a role', async () => {
    rolesService.findOne.mockResolvedValue({ id: 'role-id' });

    await controller.findOne('role-id');

    expect(rolesService.findOne).toHaveBeenCalledWith('role-id');
  });

  it('passes actor context when creating a role', async () => {
    const dto = {
      name: 'Content Manager',
      slug: 'CONTENT_MANAGER',
      permissionIds: ['permission-id'],
    };

    rolesService.create.mockResolvedValue({ id: 'role-id' });

    await controller.create(dto, user, request);

    expect(rolesService.create).toHaveBeenCalledWith(dto, {
      actorId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Jest',
    });
  });

  it('passes actor context when updating a role', async () => {
    const dto = {
      description: 'Updated description',
    };

    rolesService.update.mockResolvedValue({ id: 'role-id' });

    await controller.update('role-id', dto, user, request);

    expect(rolesService.update).toHaveBeenCalledWith('role-id', dto, {
      actorId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Jest',
    });
  });

  it('passes permission IDs when updating role permissions', async () => {
    const dto = {
      permissionIds: ['permission-id'],
    };

    rolesService.updatePermissions.mockResolvedValue({
      id: 'role-id',
    });

    await controller.updatePermissions('role-id', dto, user, request);

    expect(rolesService.updatePermissions).toHaveBeenCalledWith(
      'role-id',
      dto.permissionIds,
      {
        actorId: user.id,
        ipAddress: '127.0.0.1',
        userAgent: 'Jest',
      },
    );
  });

  it('passes actor context when deleting a role', async () => {
    rolesService.remove.mockResolvedValue({ success: true });

    await controller.remove('role-id', user, request);

    expect(rolesService.remove).toHaveBeenCalledWith('role-id', {
      actorId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Jest',
    });
  });
});
