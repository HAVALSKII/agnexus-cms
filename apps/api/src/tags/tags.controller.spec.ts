import { AuthenticatedUser } from '../auth/auth.types';

import { TagsController } from './tags.controller';
import { TagsService } from './tags.service';

describe('TagsController', () => {
  let controller: TagsController;

  const tagsService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findContentByTag: jest.fn(),
    setContentTags: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'user-id',
    email: 'admin@example.com',
    displayName: 'Test Admin',
    roles: ['ADMIN'],
    permissions: ['tags.manage', 'content.read', 'content.update'],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new TagsController(tagsService as unknown as TagsService);
  });

  it('passes query to findAll', async () => {
    const query = { page: 1, limit: 20 };
    const response = { items: [], pagination: {} };

    tagsService.findAll.mockResolvedValue(response);

    await expect(controller.findAll(query)).resolves.toEqual(response);

    expect(tagsService.findAll).toHaveBeenCalledWith(query);
  });

  it('passes ID to findOne', async () => {
    const tag = { id: 'tag-id' };

    tagsService.findOne.mockResolvedValue(tag);

    await expect(controller.findOne('tag-id')).resolves.toEqual(tag);

    expect(tagsService.findOne).toHaveBeenCalledWith('tag-id');
  });

  it('passes DTO and user ID to create', async () => {
    const dto = { name: 'Nuxt', slug: 'nuxt' };
    const tag = { id: 'tag-id' };

    tagsService.create.mockResolvedValue(tag);

    await expect(controller.create(dto, user)).resolves.toEqual(tag);

    expect(tagsService.create).toHaveBeenCalledWith(dto, user.id);
  });

  it('passes ID, DTO and user ID to update', async () => {
    const dto = { name: 'Updated Nuxt' };
    const tag = { id: 'tag-id', name: 'Updated Nuxt' };

    tagsService.update.mockResolvedValue(tag);

    await expect(controller.update('tag-id', dto, user)).resolves.toEqual(tag);

    expect(tagsService.update).toHaveBeenCalledWith('tag-id', dto, user.id);
  });

  it('passes ID and user ID to remove', async () => {
    const response = { success: true };

    tagsService.remove.mockResolvedValue(response);

    await expect(controller.remove('tag-id', user)).resolves.toEqual(response);

    expect(tagsService.remove).toHaveBeenCalledWith('tag-id', user.id);
  });

  it('passes tag ID and query to findContentByTag', async () => {
    const query = { page: 1, limit: 20 };
    const response = { items: [], pagination: {} };

    tagsService.findContentByTag.mockResolvedValue(response);

    await expect(controller.findContentByTag('tag-id', query)).resolves.toEqual(
      response,
    );

    expect(tagsService.findContentByTag).toHaveBeenCalledWith('tag-id', query);
  });

  it('passes content ID, DTO and user ID to setContentTags', async () => {
    const dto = { tagIds: ['tag-id'] };
    const response = {
      contentId: 'content-id',
      tags: [{ id: 'tag-id' }],
    };

    tagsService.setContentTags.mockResolvedValue(response);

    await expect(
      controller.setContentTags('content-id', dto, user),
    ).resolves.toEqual(response);

    expect(tagsService.setContentTags).toHaveBeenCalledWith(
      'content-id',
      dto,
      user.id,
    );
  });
});
