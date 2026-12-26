import { AuthenticatedUser } from '../auth/auth.types';

import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

describe('SettingsController', () => {
  let controller: SettingsController;

  const settingsService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'user-id',
    email: 'admin@example.com',
    displayName: 'Test Admin',
    roles: ['SUPER_ADMIN'],
    permissions: ['settings.read', 'settings.manage'],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new SettingsController(
      settingsService as unknown as SettingsService,
    );
  });

  it('returns all settings', async () => {
    const settings = [{ key: 'site.name', value: 'AG NEXUS' }];

    settingsService.findAll.mockResolvedValue(settings);

    await expect(controller.findAll()).resolves.toEqual(settings);

    expect(settingsService.findAll).toHaveBeenCalled();
  });

  it('passes setting key to the service', async () => {
    const setting = {
      key: 'site.name',
      value: 'AG NEXUS',
    };

    settingsService.findOne.mockResolvedValue(setting);

    await expect(controller.findOne('site.name')).resolves.toEqual(setting);

    expect(settingsService.findOne).toHaveBeenCalledWith('site.name');
  });

  it('passes key, DTO and current user ID to the service', async () => {
    const dto = {
      value: 'New site name',
    };

    const setting = {
      key: 'site.name',
      value: 'New site name',
    };

    settingsService.update.mockResolvedValue(setting);

    await expect(controller.update('site.name', dto, user)).resolves.toEqual(
      setting,
    );

    expect(settingsService.update).toHaveBeenCalledWith(
      'site.name',
      dto,
      user.id,
    );
  });
});
