import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ContentStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type TransitionOptions = {
  allowedStatuses: ContentStatus[];
  newStatus: ContentStatus;
  action: string;
  publishedAt?: Date | null;
};

@Injectable()
export class ContentLifecycleService {
  constructor(private readonly prisma: PrismaService) {}

  async submitReview(id: string, actorId: string) {
    return this.transition(id, actorId, {
      allowedStatuses: [ContentStatus.DRAFT],
      newStatus: ContentStatus.REVIEW,
      action: 'content.review_submitted',
    });
  }

  async returnToDraft(id: string, actorId: string) {
    return this.transition(id, actorId, {
      allowedStatuses: [ContentStatus.REVIEW],
      newStatus: ContentStatus.DRAFT,
      action: 'content.review_cancelled',
    });
  }

  async publish(id: string, actorId: string) {
    return this.transition(id, actorId, {
      allowedStatuses: [ContentStatus.DRAFT, ContentStatus.REVIEW],
      newStatus: ContentStatus.PUBLISHED,
      action: 'content.published',
      publishedAt: new Date(),
    });
  }

  async unpublish(id: string, actorId: string) {
    return this.transition(id, actorId, {
      allowedStatuses: [ContentStatus.PUBLISHED],
      newStatus: ContentStatus.DRAFT,
      action: 'content.unpublished',
      publishedAt: null,
    });
  }

  async archive(id: string, actorId: string) {
    return this.transition(id, actorId, {
      allowedStatuses: [
        ContentStatus.DRAFT,
        ContentStatus.REVIEW,
        ContentStatus.PUBLISHED,
      ],
      newStatus: ContentStatus.ARCHIVED,
      action: 'content.archived',
      publishedAt: null,
    });
  }

  async restore(id: string, actorId: string) {
    return this.transition(id, actorId, {
      allowedStatuses: [ContentStatus.ARCHIVED],
      newStatus: ContentStatus.DRAFT,
      action: 'content.restored',
      publishedAt: null,
    });
  }

  private async transition(
    id: string,
    actorId: string,
    options: TransitionOptions,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.content.findFirst({
        where: {
          id,
          deletedAt: null,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!current) {
        throw new NotFoundException('Content not found');
      }

      if (!options.allowedStatuses.includes(current.status)) {
        throw new ConflictException(
          `Cannot change content status from ${current.status} to ${options.newStatus}`,
        );
      }

      const data = {
        status: options.newStatus,
        ...(options.publishedAt !== undefined
          ? { publishedAt: options.publishedAt }
          : {}),
      };

      const result = await tx.content.updateMany({
        where: {
          id,
          deletedAt: null,
          status: current.status,
        },
        data,
      });

      if (result.count !== 1) {
        throw new ConflictException(
          'Content status was changed by another operation',
        );
      }

      const content = await tx.content.findFirst({
        where: {
          id,
          deletedAt: null,
        },
      });

      if (!content) {
        throw new NotFoundException('Content not found');
      }

      await tx.auditLog.create({
        data: {
          actorId,
          action: options.action,
          entityType: 'CONTENT',
          entityId: id,
          changes: {
            from: current.status,
            to: options.newStatus,
          },
        },
      });

      return content;
    });
  }
}
