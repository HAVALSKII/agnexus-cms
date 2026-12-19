import { BadRequestException, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { TagsService } from './tags.service';

describe('TagsService', () => {
  let service: TagsService;

  const tx = {
    tag: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
    contentTag: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const prisma = {
    tag: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    content: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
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

    service = new TagsService(prisma as unknown as PrismaService);
  });

  describe('create', () => {
    it('creates a tag and writes an audit log', async () => {
      const tag = {
        id: 'tag-id',
        name: 'Nuxt',
        slug: 'nuxt',
      };

      tx.tag.create.mockResolvedValue(tag);
      tx.auditLog.create.mockResolvedValue({});

      await expect(
        service.create({ name: ' Nuxt ', slug: 'nuxt' }, 'admin-id'),
      ).resolves.toEqual(tag);

      expect(tx.tag.create).toHaveBeenCalledWith({
        data: { name: 'Nuxt', slug: 'nuxt' },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-id',
            action: 'tag.created',
            entityType: 'TAG',
            entityId: 'tag-id',
          }),
        }),
      );
    });

    it('maps duplicate slug errors to ConflictException', async () => {
      tx.tag.create.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.create({ name: 'Nuxt', slug: 'nuxt' }, 'admin-id'),
      ).rejects.toThrow('Tag with this slug already exists');
    });
  });

  describe('findAll', () => {
    it('returns paginated tags with search filter', async () => {
      const items = [{ id: 'tag-id', name: 'Nuxt' }];

      prisma.tag.findMany.mockResolvedValue(items);
      prisma.tag.count.mockResolvedValue(1);

      const result = await service.findAll({
        page: 2,
        limit: 10,
        search: ' Nuxt ',
      });

      expect(result).toEqual({
        items,
        pagination: {
          page: 2,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
      });

      expect(prisma.tag.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: {
            OR: [
              {
                name: {
                  contains: 'Nuxt',
                  mode: 'insensitive',
                },
              },
              {
                slug: {
                  contains: 'Nuxt',
                  mode: 'insensitive',
                },
              },
            ],
          },
        }),
      );
    });

    it('uses default pagination values', async () => {
      prisma.tag.findMany.mockResolvedValue([]);
      prisma.tag.count.mockResolvedValue(0);

      const result = await service.findAll({
        page: 1,
        limit: 20,
      });

      expect(result.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    });
  });

  describe('findOne', () => {
    it('returns a tag', async () => {
      const tag = { id: 'tag-id', name: 'Nuxt' };

      prisma.tag.findUnique.mockResolvedValue(tag);

      await expect(service.findOne('tag-id')).resolves.toEqual(tag);
    });

    it('throws NotFoundException for a missing tag', async () => {
      prisma.tag.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates a tag and writes an audit log', async () => {
      prisma.tag.findUnique.mockResolvedValue({ id: 'tag-id' });

      const updatedTag = {
        id: 'tag-id',
        name: 'Updated Nuxt',
        slug: 'updated-nuxt',
      };

      tx.tag.update.mockResolvedValue(updatedTag);
      tx.auditLog.create.mockResolvedValue({});

      await expect(
        service.update('tag-id', { name: ' Updated Nuxt ' }, 'admin-id'),
      ).resolves.toEqual(updatedTag);

      expect(tx.tag.update).toHaveBeenCalledWith({
        where: { id: 'tag-id' },
        data: { name: 'Updated Nuxt' },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'tag.updated',
            entityId: 'tag-id',
            actorId: 'admin-id',
          }),
        }),
      );
    });

    it('rejects an empty update payload', async () => {
      prisma.tag.findUnique.mockResolvedValue({ id: 'tag-id' });

      await expect(service.update('tag-id', {}, 'admin-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.tag.update).not.toHaveBeenCalled();
    });

    it('maps duplicate slug errors to ConflictException', async () => {
      prisma.tag.findUnique.mockResolvedValue({ id: 'tag-id' });
      tx.tag.update.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.update('tag-id', { slug: 'existing' }, 'admin-id'),
      ).rejects.toThrow('Tag with this slug already exists');
    });
  });

  describe('remove', () => {
    it('deletes a tag and writes an audit log', async () => {
      prisma.tag.findUnique.mockResolvedValue({ id: 'tag-id' });
      tx.tag.delete.mockResolvedValue({});
      tx.auditLog.create.mockResolvedValue({});

      await expect(service.remove('tag-id', 'admin-id')).resolves.toEqual({
        success: true,
      });

      expect(tx.tag.delete).toHaveBeenCalledWith({
        where: { id: 'tag-id' },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'tag.deleted',
            entityId: 'tag-id',
            actorId: 'admin-id',
          }),
        }),
      );
    });
  });

  describe('findContentByTag', () => {
    it('returns paginated content associated with a tag', async () => {
      prisma.tag.findUnique.mockResolvedValue({ id: 'tag-id' });

      const items = [{ id: 'content-id', title: 'Nuxt article' }];

      prisma.content.findMany.mockResolvedValue(items);
      prisma.content.count.mockResolvedValue(1);

      const result = await service.findContentByTag('tag-id', {
        page: 1,
        limit: 20,
        search: 'Nuxt',
      });

      expect(result.items).toEqual(items);

      expect(prisma.content.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            tags: {
              some: { tagId: 'tag-id' },
            },
          }),
        }),
      );
    });

    it('throws when the tag does not exist', async () => {
      prisma.tag.findUnique.mockResolvedValue(null);

      await expect(
        service.findContentByTag('missing-id', {
          page: 1,
          limit: 20,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('setContentTags', () => {
    it('replaces content tags and writes an audit log', async () => {
      prisma.content.findFirst.mockResolvedValue({ id: 'content-id' });

      tx.tag.findMany
        .mockResolvedValueOnce([{ id: 'tag-1' }, { id: 'tag-2' }])
        .mockResolvedValueOnce([
          { id: 'tag-1', name: 'Nuxt' },
          { id: 'tag-2', name: 'Vue' },
        ]);

      tx.contentTag.deleteMany.mockResolvedValue({ count: 1 });
      tx.contentTag.createMany.mockResolvedValue({ count: 2 });
      tx.auditLog.create.mockResolvedValue({});

      const result = await service.setContentTags(
        'content-id',
        { tagIds: ['tag-1', 'tag-2'] },
        'admin-id',
      );

      expect(result).toEqual({
        contentId: 'content-id',
        tags: [
          { id: 'tag-1', name: 'Nuxt' },
          { id: 'tag-2', name: 'Vue' },
        ],
      });

      expect(tx.contentTag.deleteMany).toHaveBeenCalledWith({
        where: { contentId: 'content-id' },
      });

      expect(tx.contentTag.createMany).toHaveBeenCalledWith({
        data: [
          { contentId: 'content-id', tagId: 'tag-1' },
          { contentId: 'content-id', tagId: 'tag-2' },
        ],
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'content.tags.updated',
            entityId: 'content-id',
            actorId: 'admin-id',
          }),
        }),
      );
    });

    it('removes all tags when an empty array is provided', async () => {
      prisma.content.findFirst.mockResolvedValue({ id: 'content-id' });
      tx.tag.findMany.mockResolvedValue([]);
      tx.contentTag.deleteMany.mockResolvedValue({ count: 2 });
      tx.auditLog.create.mockResolvedValue({});

      await expect(
        service.setContentTags('content-id', { tagIds: [] }, 'admin-id'),
      ).resolves.toEqual({
        contentId: 'content-id',
        tags: [],
      });

      expect(tx.contentTag.deleteMany).toHaveBeenCalled();
      expect(tx.contentTag.createMany).not.toHaveBeenCalled();
    });

    it('rejects missing content', async () => {
      prisma.content.findFirst.mockResolvedValue(null);

      await expect(
        service.setContentTags('missing-id', { tagIds: ['tag-1'] }, 'admin-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects tag IDs that do not exist', async () => {
      prisma.content.findFirst.mockResolvedValue({ id: 'content-id' });
      tx.tag.findMany.mockResolvedValue([]);

      await expect(
        service.setContentTags(
          'content-id',
          { tagIds: ['missing-tag'] },
          'admin-id',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(tx.contentTag.deleteMany).not.toHaveBeenCalled();
    });

    it('removes duplicate IDs before updating relations', async () => {
      prisma.content.findFirst.mockResolvedValue({ id: 'content-id' });

      tx.tag.findMany
        .mockResolvedValueOnce([{ id: 'tag-1' }])
        .mockResolvedValueOnce([{ id: 'tag-1', name: 'Nuxt' }]);

      tx.contentTag.deleteMany.mockResolvedValue({ count: 0 });
      tx.contentTag.createMany.mockResolvedValue({ count: 1 });
      tx.auditLog.create.mockResolvedValue({});

      await service.setContentTags(
        'content-id',
        { tagIds: ['tag-1', 'tag-1'] },
        'admin-id',
      );

      expect(tx.contentTag.createMany).toHaveBeenCalledWith({
        data: [{ contentId: 'content-id', tagId: 'tag-1' }],
      });
    });
  });
});
