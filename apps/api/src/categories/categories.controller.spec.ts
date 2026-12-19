import { AuthenticatedUser } from '../auth/auth.types';
import { ContentType } from '../generated/prisma/client';

import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';

describe('CategoriesController', () => {
  let controller: CategoriesController;

  const categoriesService = {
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
    permissions: ['categories.manage'],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new CategoriesController(
      categoriesService as unknown as CategoriesService,
    );
  });

  describe('findAll', () => {
    it('passes content type to the service', async () => {
      const categories = [{ id: 'category-id' }];

      categoriesService.findAll.mockResolvedValue(categories);

      await expect(controller.findAll(ContentType.ARTICLE)).resolves.toEqual(
        categories,
      );

      expect(categoriesService.findAll).toHaveBeenCalledWith(
        ContentType.ARTICLE,
      );
    });
  });

  describe('findOne', () => {
    it('passes category ID to the service', async () => {
      const category = { id: 'category-id' };

      categoriesService.findOne.mockResolvedValue(category);

      await expect(controller.findOne('category-id')).resolves.toEqual(
        category,
      );

      expect(categoriesService.findOne).toHaveBeenCalledWith('category-id');
    });
  });

  describe('create', () => {
    it('passes DTO and current user ID to the service', async () => {
      const dto = {
        name: 'Technology',
        slug: 'technology',
        contentType: ContentType.ARTICLE,
      };

      const category = { id: 'category-id' };

      categoriesService.create.mockResolvedValue(category);

      await expect(controller.create(dto, user)).resolves.toEqual(category);

      expect(categoriesService.create).toHaveBeenCalledWith(dto, user.id);
    });
  });

  describe('update', () => {
    it('passes ID, DTO and current user ID to the service', async () => {
      const dto = {
        name: 'Updated category',
      };

      const category = { id: 'category-id' };

      categoriesService.update.mockResolvedValue(category);

      await expect(
        controller.update('category-id', dto, user),
      ).resolves.toEqual(category);

      expect(categoriesService.update).toHaveBeenCalledWith(
        'category-id',
        dto,
        user.id,
      );
    });
  });

  describe('remove', () => {
    it('passes ID and current user ID to the service', async () => {
      const response = { success: true };

      categoriesService.remove.mockResolvedValue(response);

      await expect(controller.remove('category-id', user)).resolves.toEqual(
        response,
      );

      expect(categoriesService.remove).toHaveBeenCalledWith(
        'category-id',
        user.id,
      );
    });
  });
});
