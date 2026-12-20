import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { ContentType } from '../generated/prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { ContentLifecycleService } from './content-lifecycle.service';

describe('ContentController', () => {
  let controller: ContentController;

  const contentService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'user-id',
    email: 'admin@example.com',
    displayName: 'Test Admin',
    roles: ['ADMIN'],
    permissions: [
      'content.read',
      'content.create',
      'content.update',
      'content.delete',
    ],
  };

  const contentLifecycleService = {
    submitReview: jest.fn(),
    returnToDraft: jest.fn(),
    publish: jest.fn(),
    unpublish: jest.fn(),
    archive: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new ContentController(
      contentService as unknown as ContentService,
      contentLifecycleService as unknown as ContentLifecycleService,
    );
  });

  describe('findAll', () => {
    it('passes query parameters to the service', async () => {
      const query = {
        page: 1,
        limit: 20,
        type: ContentType.ARTICLE,
      };

      const response = {
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      };

      contentService.findAll.mockResolvedValue(response);

      await expect(controller.findAll(query)).resolves.toEqual(response);

      expect(contentService.findAll).toHaveBeenCalledWith(query);
    });
  });

  describe('findOne', () => {
    it('passes content ID to the service', async () => {
      const content = { id: 'content-id' };

      contentService.findOne.mockResolvedValue(content);

      await expect(controller.findOne('content-id')).resolves.toEqual(content);

      expect(contentService.findOne).toHaveBeenCalledWith('content-id');
    });
  });

  describe('create', () => {
    it('passes DTO and current user ID to the service', async () => {
      const dto = {
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
        body: {
          type: 'doc',
          content: [],
        },
      };

      const content = { id: 'content-id' };

      contentService.create.mockResolvedValue(content);

      await expect(controller.create(dto, user)).resolves.toEqual(content);

      expect(contentService.create).toHaveBeenCalledWith(dto, user.id);
    });
  });

  describe('update', () => {
    it('passes ID, DTO and current user ID to the service', async () => {
      const dto = {
        title: 'Updated article',
      };

      const content = { id: 'content-id' };

      contentService.update.mockResolvedValue(content);

      await expect(controller.update('content-id', dto, user)).resolves.toEqual(
        content,
      );

      expect(contentService.update).toHaveBeenCalledWith(
        'content-id',
        dto,
        user.id,
      );
    });
  });

  describe('remove', () => {
    it('passes ID and current user ID to the service', async () => {
      const response = { success: true };

      contentService.remove.mockResolvedValue(response);

      await expect(controller.remove('content-id', user)).resolves.toEqual(
        response,
      );

      expect(contentService.remove).toHaveBeenCalledWith('content-id', user.id);
    });
  });
});
