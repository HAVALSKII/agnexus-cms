import { AuthenticatedUser } from '../auth/auth.types';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  let controller: UsersController;

  const usersService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateRoles: jest.fn(),
    updateStatus: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'admin-id',
    email: 'admin@example.com',
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: ['users.read', 'users.manage'],
  };

  const request = {
    ip: '127.0.0.1',
    headers: {
      'user-agent': 'Jest',
    },
  } as never;

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new UsersController(usersService as unknown as UsersService);
  });

  it('passes filters to the service when listing users', async () => {
    const dto = {
      page: 2,
      limit: 10,
      search: 'admin',
      isActive: true,
    };

    usersService.findAll.mockResolvedValue({ items: [], pagination: {} });

    await controller.findAll(dto);

    expect(usersService.findAll).toHaveBeenCalledWith(dto);
  });

  it('passes user ID when getting a user', async () => {
    usersService.findOne.mockResolvedValue({ id: 'user-id' });

    await controller.findOne('user-id');

    expect(usersService.findOne).toHaveBeenCalledWith('user-id');
  });

  it('passes creator context when creating a user', async () => {
    const dto = {
      email: 'new@example.com',
      displayName: 'New User',
      password: 'StrongPassword123!',
    };

    usersService.create.mockResolvedValue({ id: 'new-user-id' });

    await controller.create(dto, user, request);

    expect(usersService.create).toHaveBeenCalledWith(dto, {
      actorId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Jest',
    });
  });

  it('passes actor context when updating a user', async () => {
    const dto = {
      displayName: 'Updated Name',
    };

    usersService.update.mockResolvedValue({ id: 'user-id' });

    await controller.update('user-id', dto, user, request);

    expect(usersService.update).toHaveBeenCalledWith('user-id', dto, {
      actorId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Jest',
    });
  });

  it('passes role IDs when updating user roles', async () => {
    const dto = {
      roleIds: ['role-id'],
    };

    usersService.updateRoles.mockResolvedValue({ id: 'user-id' });

    await controller.updateRoles('user-id', dto, user, request);

    expect(usersService.updateRoles).toHaveBeenCalledWith(
      'user-id',
      dto.roleIds,
      expect.objectContaining({
        actorId: user.id,
      }),
    );
  });

  it('passes active status when updating user status', async () => {
    const dto = {
      isActive: false,
    };

    usersService.updateStatus.mockResolvedValue({
      id: 'user-id',
      isActive: false,
    });

    await controller.updateStatus('user-id', dto, user, request);

    expect(usersService.updateStatus).toHaveBeenCalledWith(
      'user-id',
      false,
      expect.objectContaining({
        actorId: user.id,
      }),
    );
  });
});
