import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { ContentType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';

describe('CategoriesService', () => {
  let service: CategoriesService;

  const tx = {
    category: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const prisma = {
    category: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    content: {
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(async (operation: unknown) => {
      if (typeof operation === 'function') {
        return operation(tx);
      }

      throw new Error('Unsupported transaction operation');
    });

    service = new CategoriesService(prisma as unknown as PrismaService);
  });

  describe('create', () => {
    it('creates a category and writes an audit log', async () => {
      const dto: CreateCategoryDto = {
        name: '  Technology  ',
        slug: 'technology',
        contentType: ContentType.ARTICLE,
      };

      const category = {
        id: 'category-id',
        name: 'Technology',
        slug: 'technology',
        contentType: ContentType.ARTICLE,
      };

      tx.category.create.mockResolvedValue(category);
      tx.auditLog.create.mockResolvedValue({});

      await expect(service.create(dto, 'admin-id')).resolves.toEqual(category);

      expect(tx.category.create).toHaveBeenCalledWith({
        data: {
          name: 'Technology',
          slug: 'technology',
          contentType: ContentType.ARTICLE,
          description: undefined,
          parentId: undefined,
        },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-id',
            action: 'category.created',
            entityType: 'CATEGORY',
            entityId: 'category-id',
          }),
        }),
      );
    });

    it('rejects a parent with a different content type', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'parent-id',
        contentType: ContentType.NEWS,
        parentId: null,
      });

      const dto: CreateCategoryDto = {
        name: 'Technology',
        slug: 'technology',
        contentType: ContentType.ARTICLE,
        parentId: 'parent-id',
      };

      await expect(service.create(dto, 'admin-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.category.create).not.toHaveBeenCalled();
    });

    it('rejects a non-existent parent', async () => {
      prisma.category.findUnique.mockResolvedValue(null);

      const dto: CreateCategoryDto = {
        name: 'Technology',
        slug: 'technology',
        contentType: ContentType.ARTICLE,
        parentId: 'missing-parent',
      };

      await expect(service.create(dto, 'admin-id')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('findAll', () => {
    it('returns categories filtered by content type', async () => {
      const categories = [{ id: 'category-1', name: 'Technology' }];

      prisma.category.findMany.mockResolvedValue(categories);

      await expect(service.findAll(ContentType.ARTICLE)).resolves.toEqual(
        categories,
      );

      expect(prisma.category.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            contentType: ContentType.ARTICLE,
          },
        }),
      );
    });

    it('returns all categories without a content type filter', async () => {
      prisma.category.findMany.mockResolvedValue([]);

      await expect(service.findAll()).resolves.toEqual([]);

      expect(prisma.category.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: undefined,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('returns a category when it exists', async () => {
      const category = {
        id: 'category-id',
        name: 'Technology',
      };

      prisma.category.findUnique.mockResolvedValue(category);

      await expect(service.findOne('category-id')).resolves.toEqual(category);
    });

    it('throws NotFoundException when category does not exist', async () => {
      prisma.category.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates a category and writes an audit log', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'category-id',
        name: 'Old name',
        slug: 'old-name',
        contentType: ContentType.ARTICLE,
        parentId: null,
        parent: null,
        children: [],
        _count: { content: 0 },
      });

      const updatedCategory = {
        id: 'category-id',
        name: 'New name',
      };

      tx.category.update.mockResolvedValue(updatedCategory);
      tx.auditLog.create.mockResolvedValue({});

      await expect(
        service.update('category-id', { name: 'New name' }, 'admin-id'),
      ).resolves.toEqual(updatedCategory);

      expect(tx.category.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'category-id' },
          data: {
            name: 'New name',
          },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-id',
            action: 'category.updated',
            entityId: 'category-id',
          }),
        }),
      );
    });

    it('rejects an empty update payload', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'category-id',
        name: 'Technology',
        contentType: ContentType.ARTICLE,
        parentId: null,
        parent: null,
        children: [],
        _count: { content: 0 },
      });

      await expect(
        service.update('category-id', {}, 'admin-id'),
      ).rejects.toThrow(BadRequestException);

      expect(tx.category.update).not.toHaveBeenCalled();
    });

    it('rejects changing content type when category has children', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'category-id',
        name: 'Technology',
        contentType: ContentType.ARTICLE,
        parentId: null,
        parent: null,
        children: [],
        _count: { content: 0 },
      });

      prisma.category.count.mockResolvedValue(1);

      await expect(
        service.update(
          'category-id',
          { contentType: ContentType.NEWS },
          'admin-id',
        ),
      ).rejects.toThrow(ConflictException);

      expect(tx.category.update).not.toHaveBeenCalled();
    });

    it('rejects circular category hierarchy', async () => {
      prisma.category.findUnique.mockImplementation(
        async (args: { where: { id: string } }) => {
          if (args.where.id === 'category-id') {
            return {
              id: 'category-id',
              name: 'Technology',
              contentType: ContentType.ARTICLE,
              parentId: null,
              parent: null,
              children: [],
              _count: { content: 0 },
            };
          }

          if (args.where.id === 'parent-id') {
            return {
              id: 'parent-id',
              contentType: ContentType.ARTICLE,
              parentId: 'category-id',
            };
          }

          return null;
        },
      );

      await expect(
        service.update('category-id', { parentId: 'parent-id' }, 'admin-id'),
      ).rejects.toThrow(BadRequestException);

      expect(tx.category.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes a category and writes an audit log', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'category-id',
        name: 'Technology',
        parent: null,
        children: [],
        _count: { content: 0 },
      });

      prisma.category.count.mockResolvedValue(0);
      tx.category.delete.mockResolvedValue({});
      tx.auditLog.create.mockResolvedValue({});

      await expect(service.remove('category-id', 'admin-id')).resolves.toEqual({
        success: true,
      });

      expect(tx.category.delete).toHaveBeenCalledWith({
        where: { id: 'category-id' },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-id',
            action: 'category.deleted',
            entityId: 'category-id',
          }),
        }),
      );
    });

    it('rejects deleting a category with child categories', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'category-id',
        name: 'Technology',
        parent: null,
        children: [],
        _count: { content: 0 },
      });

      prisma.category.count.mockResolvedValue(2);

      await expect(service.remove('category-id', 'admin-id')).rejects.toThrow(
        ConflictException,
      );

      expect(tx.category.delete).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when category does not exist', async () => {
      prisma.category.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing-id', 'admin-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
