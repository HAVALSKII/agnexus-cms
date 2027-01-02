import { BadRequestException, NotFoundException } from '@nestjs/common';

import { ContentType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { ContentService } from './content.service';
import { CONTENT_AUDIT_ACTIONS } from './content.constants';
import { CreateContentDto } from './dto/create-content.dto';
import { QueryContentDto } from './dto/query-content.dto';

describe('ContentService', () => {
  let service: ContentService;

  const tx = {
    $queryRaw: jest.fn(),

    content: {
      create: jest.fn(),
      update: jest.fn(),
    },

    auditLog: {
      create: jest.fn(),
    },
  };

  const prisma = {
    content: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },

    category: {
      findUnique: jest.fn(),
    },

    media: {
      findFirst: jest.fn(),
    },

    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    tx.$queryRaw.mockResolvedValue([{ id: 'media-id' }]);

    prisma.$transaction.mockImplementation((operation: unknown) => {
      if (Array.isArray(operation)) {
        return Promise.all(operation);
      }

      if (typeof operation === 'function') {
        return operation(tx);
      }

      throw new Error('Unsupported transaction operation');
    });

    service = new ContentService(prisma as unknown as PrismaService);
  });

  describe('create', () => {
    it('creates an article and writes an audit log', async () => {
      const dto: CreateContentDto = {
        type: ContentType.ARTICLE,
        title: '  Test article  ',
        slug: 'test-article',
        body: {
          type: 'doc',
          content: [],
        },
      };

      const createdContent = {
        id: 'content-id',
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
      };

      tx.content.create.mockResolvedValue(createdContent);
      tx.auditLog.create.mockResolvedValue({});

      const result = await service.create(dto, 'author-id');

      expect(result).toEqual(createdContent);

      expect(tx.content.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: ContentType.ARTICLE,
            title: 'Test article',
            slug: 'test-article',
            authorId: 'author-id',
            readingTime: null,
          }),
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'author-id',
            action: CONTENT_AUDIT_ACTIONS.CREATED,
            entityId: 'content-id',
          }),
        }),
      );

      expect(tx.$queryRaw).not.toHaveBeenCalled();
    });

    it('calculates reading time when creating content', async () => {
      const dto: CreateContentDto = {
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
        body: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: 'This article contains five words.',
                },
              ],
            },
          ],
        },
      };

      tx.content.create.mockResolvedValue({ id: 'content-id' });
      tx.auditLog.create.mockResolvedValue({});

      await service.create(dto, 'author-id');

      expect(tx.content.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            readingTime: 1,
          }),
        }),
      );
    });

    it('rejects news details for an article', async () => {
      const dto = {
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
        body: { type: 'doc', content: [] },
        newsDetails: {
          sourceSummary: 'Source',
        },
      } as CreateContentDto;

      await expect(service.create(dto, 'author-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.content.create).not.toHaveBeenCalled();
    });

    it('rejects an invalid category type', async () => {
      prisma.category.findUnique.mockResolvedValue({
        contentType: ContentType.NEWS,
      });

      const dto: CreateContentDto = {
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
        body: { type: 'doc', content: [] },
        categoryId: 'category-id',
      };

      await expect(service.create(dto, 'author-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.content.create).not.toHaveBeenCalled();
    });

    it('locks media before creating content with a cover image', async () => {
      const dto: CreateContentDto = {
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
        body: { type: 'doc', content: [] },
        coverImageId: 'media-id',
      };

      tx.$queryRaw.mockResolvedValue([{ id: 'media-id' }]);
      tx.content.create.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });
      tx.auditLog.create.mockResolvedValue({});

      await service.create(dto, 'author-id');

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.content.create).toHaveBeenCalled();
    });

    it('rejects creation when referenced media is unavailable', async () => {
      const dto: CreateContentDto = {
        type: ContentType.ARTICLE,
        title: 'Test article',
        slug: 'test-article',
        body: { type: 'doc', content: [] },
        coverImageId: 'missing-media-id',
      };

      tx.$queryRaw.mockResolvedValue([]);

      await expect(service.create(dto, 'author-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.content.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns paginated content with filters', async () => {
      const items = [{ id: 'content-id' }];

      prisma.content.findMany.mockResolvedValue(items);
      prisma.content.count.mockResolvedValue(1);

      const query: QueryContentDto = {
        page: 2,
        limit: 10,
        type: ContentType.ARTICLE,
        search: '  Nuxt  ',
      };

      const result = await service.findAll(query);

      expect(result).toEqual({
        items,
        pagination: {
          page: 2,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
      });

      expect(prisma.content.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: expect.objectContaining({
            deletedAt: null,
            type: ContentType.ARTICLE,
            OR: [
              {
                title: {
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
          }),
        }),
      );
    });
    it('filters content by categoryId', async () => {
      const categoryId = '11111111-1111-4111-8111-111111111111';

      prisma.content.findMany.mockResolvedValue([]);
      prisma.content.count.mockResolvedValue(0);

      await service.findAll({
        page: 1,
        limit: 20,
        categoryId,
      });

      expect(prisma.content.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            categoryId,
          }),
        }),
      );

      expect(prisma.content.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            categoryId,
          }),
        }),
      );
    });
  });

  describe('findOne', () => {
    it('returns content when it exists', async () => {
      const content = { id: 'content-id' };

      prisma.content.findFirst.mockResolvedValue(content);

      await expect(service.findOne('content-id')).resolves.toEqual(content);

      expect(prisma.content.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'content-id',
            deletedAt: null,
          },
        }),
      );
    });

    it('throws NotFoundException when content does not exist', async () => {
      prisma.content.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates content and writes an audit log', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      const updatedContent = {
        id: 'content-id',
        title: 'Updated title',
      };

      tx.content.update.mockResolvedValue(updatedContent);
      tx.auditLog.create.mockResolvedValue({});

      const result = await service.update(
        'content-id',
        { title: 'Updated title' },
        'editor-id',
      );

      expect(result).toEqual(updatedContent);

      expect(tx.content.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'content-id' },
          data: expect.objectContaining({
            title: 'Updated title',
          }),
        }),
      );

      expect(tx.content.update.mock.calls[0][0].data).not.toHaveProperty(
        'readingTime',
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'editor-id',
            action: CONTENT_AUDIT_ACTIONS.UPDATED,
            entityId: 'content-id',
          }),
        }),
      );

      expect(tx.$queryRaw).not.toHaveBeenCalled();
    });

    it('recalculates reading time when body is updated', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      const body = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: Array(201).fill('word').join(' '),
              },
            ],
          },
        ],
      };

      tx.content.update.mockResolvedValue({
        id: 'content-id',
        readingTime: 2,
      });
      tx.auditLog.create.mockResolvedValue({});

      await service.update('content-id', { body }, 'editor-id');

      expect(tx.content.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'content-id' },
          data: expect.objectContaining({
            body,
            readingTime: 2,
          }),
        }),
      );
    });

    it('sets reading time to null when updated body contains no text', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      const body = {
        type: 'doc',
        content: [],
      };

      tx.content.update.mockResolvedValue({
        id: 'content-id',
        readingTime: null,
      });
      tx.auditLog.create.mockResolvedValue({});

      await service.update('content-id', { body }, 'editor-id');

      expect(tx.content.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            body,
            readingTime: null,
          }),
        }),
      );
    });

    it('locks media when updating the cover image', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      tx.$queryRaw.mockResolvedValue([{ id: 'media-id' }]);
      tx.content.update.mockResolvedValue({
        id: 'content-id',
        coverImageId: 'media-id',
      });
      tx.auditLog.create.mockResolvedValue({});

      await service.update(
        'content-id',
        { coverImageId: 'media-id' },
        'editor-id',
      );

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.content.update).toHaveBeenCalled();
    });

    it('rejects update when referenced media is unavailable', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      tx.$queryRaw.mockResolvedValue([]);

      await expect(
        service.update(
          'content-id',
          { coverImageId: 'missing-media-id' },
          'editor-id',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(tx.content.update).not.toHaveBeenCalled();
    });

    it('rejects an empty update payload', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      await expect(
        service.update('content-id', {}, 'editor-id'),
      ).rejects.toThrow(BadRequestException);

      expect(tx.content.update).not.toHaveBeenCalled();
    });

    it('rejects article details for news content', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.NEWS,
      });

      await expect(
        service.update(
          'content-id',
          {
            articleDetails: {
              contentGoal: 'Test',
            },
          },
          'editor-id',
        ),
      ).rejects.toThrow(BadRequestException);
    });
    it('clears category when categoryId is null', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
        categoryId: 'old-category-id',
      });

      tx.content.update.mockResolvedValue({
        id: 'content-id',
        categoryId: null,
      });

      tx.auditLog.create.mockResolvedValue({});

      await service.update('content-id', { categoryId: null }, 'editor-id');

      expect(tx.content.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'content-id' },
          data: expect.objectContaining({
            categoryId: null,
          }),
        }),
      );

      expect(prisma.category.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('soft-deletes content and writes an audit log', async () => {
      prisma.content.findFirst.mockResolvedValue({
        id: 'content-id',
        type: ContentType.ARTICLE,
      });

      tx.content.update.mockResolvedValue({});
      tx.auditLog.create.mockResolvedValue({});

      await expect(service.remove('content-id', 'admin-id')).resolves.toEqual({
        success: true,
      });

      expect(tx.content.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'content-id' },
          data: {
            deletedAt: expect.any(Date),
          },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-id',
            action: CONTENT_AUDIT_ACTIONS.DELETED,
            entityId: 'content-id',
          }),
        }),
      );
    });
  });
});
