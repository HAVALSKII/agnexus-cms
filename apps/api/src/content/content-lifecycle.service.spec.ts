import { ConflictException, NotFoundException } from '@nestjs/common';

import { ContentStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { ContentLifecycleService } from './content-lifecycle.service';

describe('ContentLifecycleService', () => {
  let service: ContentLifecycleService;

  const tx = {
    content: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(),
  };

  const contentId = '11111111-1111-4111-8111-111111111111';
  const actorId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(
      (operation: (transaction: typeof tx) => Promise<unknown>) =>
        operation(tx),
    );

    tx.content.updateMany.mockResolvedValue({ count: 1 });
    tx.content.findFirst
      .mockResolvedValueOnce({
        id: contentId,
        status: ContentStatus.DRAFT,
      })
      .mockResolvedValueOnce({
        id: contentId,
        status: ContentStatus.REVIEW,
      });

    tx.auditLog.create.mockResolvedValue({});

    service = new ContentLifecycleService(prisma as unknown as PrismaService);
  });

  describe('submitReview', () => {
    it('moves DRAFT content to REVIEW and writes an audit log', async () => {
      const result = await service.submitReview(contentId, actorId);

      expect(result.status).toBe(ContentStatus.REVIEW);

      expect(tx.content.updateMany).toHaveBeenCalledWith({
        where: {
          id: contentId,
          deletedAt: null,
          status: ContentStatus.DRAFT,
        },
        data: {
          status: ContentStatus.REVIEW,
        },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith({
        data: {
          actorId,
          action: 'content.review_submitted',
          entityType: 'CONTENT',
          entityId: contentId,
          changes: {
            from: ContentStatus.DRAFT,
            to: ContentStatus.REVIEW,
          },
        },
      });
    });
  });

  describe('publish', () => {
    it('publishes DRAFT content and sets publishedAt', async () => {
      tx.content.findFirst
        .mockReset()
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.DRAFT,
        })
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.PUBLISHED,
        });

      const result = await service.publish(contentId, actorId);

      expect(result.status).toBe(ContentStatus.PUBLISHED);

      expect(tx.content.updateMany).toHaveBeenCalledWith({
        where: {
          id: contentId,
          deletedAt: null,
          status: ContentStatus.DRAFT,
        },
        data: {
          status: ContentStatus.PUBLISHED,
          publishedAt: expect.any(Date),
        },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'content.published',
          }),
        }),
      );
    });
  });

  describe('unpublish', () => {
    it('returns PUBLISHED content to DRAFT and clears publishedAt', async () => {
      tx.content.findFirst
        .mockReset()
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.PUBLISHED,
        })
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.DRAFT,
        });

      const result = await service.unpublish(contentId, actorId);

      expect(result.status).toBe(ContentStatus.DRAFT);

      expect(tx.content.updateMany).toHaveBeenCalledWith({
        where: {
          id: contentId,
          deletedAt: null,
          status: ContentStatus.PUBLISHED,
        },
        data: {
          status: ContentStatus.DRAFT,
          publishedAt: null,
        },
      });
    });
  });

  describe('returnToDraft', () => {
    it('moves REVIEW content back to DRAFT', async () => {
      tx.content.findFirst
        .mockReset()
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.REVIEW,
        })
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.DRAFT,
        });

      const result = await service.returnToDraft(contentId, actorId);

      expect(result.status).toBe(ContentStatus.DRAFT);

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'content.review_cancelled',
          }),
        }),
      );
    });
  });

  describe('archive', () => {
    it('archives content and clears publishedAt', async () => {
      tx.content.findFirst
        .mockReset()
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.PUBLISHED,
        })
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.ARCHIVED,
        });

      const result = await service.archive(contentId, actorId);

      expect(result.status).toBe(ContentStatus.ARCHIVED);

      expect(tx.content.updateMany).toHaveBeenCalledWith({
        where: {
          id: contentId,
          deletedAt: null,
          status: ContentStatus.PUBLISHED,
        },
        data: {
          status: ContentStatus.ARCHIVED,
          publishedAt: null,
        },
      });
    });
  });

  describe('restore', () => {
    it('restores ARCHIVED content to DRAFT and clears publishedAt', async () => {
      tx.content.findFirst
        .mockReset()
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.ARCHIVED,
        })
        .mockResolvedValueOnce({
          id: contentId,
          status: ContentStatus.DRAFT,
        });

      const result = await service.restore(contentId, actorId);

      expect(result.status).toBe(ContentStatus.DRAFT);

      expect(tx.content.updateMany).toHaveBeenCalledWith({
        where: {
          id: contentId,
          deletedAt: null,
          status: ContentStatus.ARCHIVED,
        },
        data: {
          status: ContentStatus.DRAFT,
          publishedAt: null,
        },
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith({
        data: {
          actorId,
          action: 'content.restored',
          entityType: 'CONTENT',
          entityId: contentId,
          changes: {
            from: ContentStatus.ARCHIVED,
            to: ContentStatus.DRAFT,
          },
        },
      });
    });

    it('does not restore content that is not archived', async () => {
      tx.content.findFirst.mockReset().mockResolvedValueOnce({
        id: contentId,
        status: ContentStatus.PUBLISHED,
      });

      await expect(service.restore(contentId, actorId)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.content.updateMany).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
    });
  });

  describe('transition errors', () => {
    it('throws NotFoundException when content does not exist', async () => {
      tx.content.findFirst.mockReset().mockResolvedValueOnce(null);

      await expect(service.publish(contentId, actorId)).rejects.toThrow(
        NotFoundException,
      );

      expect(tx.content.updateMany).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException for an invalid transition', async () => {
      tx.content.findFirst.mockReset().mockResolvedValueOnce({
        id: contentId,
        status: ContentStatus.ARCHIVED,
      });

      await expect(service.publish(contentId, actorId)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.content.updateMany).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException when another operation changes the status', async () => {
      tx.content.findFirst.mockReset().mockResolvedValueOnce({
        id: contentId,
        status: ContentStatus.DRAFT,
      });

      tx.content.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(service.publish(contentId, actorId)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.auditLog.create).not.toHaveBeenCalled();
    });
  });
});
