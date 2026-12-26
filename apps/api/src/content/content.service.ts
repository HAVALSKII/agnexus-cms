import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ContentType, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import {
  CONTENT_AUDIT_ACTIONS,
  CONTENT_AUDIT_ENTITY,
} from './content.constants';
import { calculateReadingTime } from './content-reading-time';

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateContentDto, authorId: string) {
    this.validateDetails(dto.type, dto.articleDetails, dto.newsDetails);

    if (dto.type === ContentType.ARTICLE && dto.newsDetails) {
      throw new BadRequestException(
        'News details cannot be used for an article',
      );
    }

    if (dto.type === ContentType.NEWS && dto.articleDetails) {
      throw new BadRequestException('Article details cannot be used for news');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.validateReferences(
          tx,
          dto.type,
          dto.categoryId,
          dto.coverImageId,
          dto.ogImageId,
        );

        const content = await tx.content.create({
          data: {
            type: dto.type,
            title: dto.title.trim(),
            slug: dto.slug,
            excerpt: dto.excerpt,
            body: dto.body as Prisma.InputJsonValue,
            authorId,
            categoryId: dto.categoryId,
            coverImageId: dto.coverImageId,
            ogImageId: dto.ogImageId,
            seoTitle: dto.seoTitle,
            seoDescription: dto.seoDescription,
            canonicalUrl: dto.canonicalUrl,
            ogTitle: dto.ogTitle,
            ogDescription: dto.ogDescription,
            robotsIndex: dto.robotsIndex ?? true,
            robotsFollow: dto.robotsFollow ?? true,
            readingTime: calculateReadingTime(dto.body),
            ...(dto.type === ContentType.ARTICLE && {
              articleDetails: {
                create: dto.articleDetails ?? {},
              },
            }),
            ...(dto.type === ContentType.NEWS && {
              newsDetails: {
                create: {
                  ...(dto.newsDetails?.sourceSummary !== undefined && {
                    sourceSummary: dto.newsDetails.sourceSummary,
                  }),
                  ...(dto.newsDetails?.practicalImpact !== undefined && {
                    practicalImpact: dto.newsDetails.practicalImpact,
                  }),
                  ...(dto.newsDetails?.eventDate !== undefined && {
                    eventDate: this.parseDate(dto.newsDetails.eventDate),
                  }),
                },
              },
            }),
          },
          include: this.contentInclude,
        });

        await tx.auditLog.create({
          data: {
            actorId: authorId,
            action: CONTENT_AUDIT_ACTIONS.CREATED,
            entityType: CONTENT_AUDIT_ENTITY,
            entityId: content.id,
            changes: {
              type: content.type,
              title: content.title,
              slug: content.slug,
            },
          },
        });

        return content;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findAll(query: QueryContentDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;

    const where: Prisma.ContentWhereInput = {
      deletedAt: null,
      ...(query.type && { type: query.type }),
      ...(query.status && { status: query.status }),
      ...(query.search?.trim() && {
        OR: [
          {
            title: {
              contains: query.search.trim(),
              mode: 'insensitive',
            },
          },
          {
            slug: {
              contains: query.search.trim(),
              mode: 'insensitive',
            },
          },
        ],
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.content.findMany({
        where,
        include: this.contentInclude,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.content.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const content = await this.prisma.content.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: this.contentInclude,
    });

    if (!content) {
      throw new NotFoundException('Content not found');
    }

    return content;
  }

  async update(id: string, dto: UpdateContentDto, actorId: string) {
    const existing = await this.findOne(id);

    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Update payload cannot be empty');
    }

    if (existing.type === ContentType.ARTICLE && dto.newsDetails) {
      throw new BadRequestException(
        'News details cannot be used for an article',
      );
    }

    if (existing.type === ContentType.NEWS && dto.articleDetails) {
      throw new BadRequestException('Article details cannot be used for news');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.validateReferences(
          tx,
          existing.type,
          undefined,
          dto.coverImageId,
          dto.ogImageId,
          dto.categoryId,
        );

        const { articleDetails, newsDetails, body, ...fields } = dto;

        const content = await tx.content.update({
          where: { id },
          data: {
            ...fields,
            ...(body !== undefined && {
              body: body as Prisma.InputJsonValue,
              readingTime: calculateReadingTime(body),
            }),
            ...(articleDetails && {
              articleDetails: {
                upsert: {
                  create: articleDetails,
                  update: articleDetails,
                },
              },
            }),
            ...(newsDetails && {
              newsDetails: {
                upsert: {
                  create: {
                    ...newsDetails,
                    ...(newsDetails.eventDate && {
                      eventDate: this.parseDate(newsDetails.eventDate),
                    }),
                  },
                  update: {
                    ...newsDetails,
                    ...(newsDetails.eventDate && {
                      eventDate: this.parseDate(newsDetails.eventDate),
                    }),
                  },
                },
              },
            }),
          },
          include: this.contentInclude,
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: CONTENT_AUDIT_ACTIONS.UPDATED,
            entityType: CONTENT_AUDIT_ENTITY,
            entityId: id,
            changes: {
              fields: Object.keys(dto),
            },
          },
        });

        return content;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(id: string, actorId: string) {
    await this.findOne(id);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.content.update({
          where: { id },
          data: {
            deletedAt: new Date(),
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: CONTENT_AUDIT_ACTIONS.DELETED,
            entityType: CONTENT_AUDIT_ENTITY,
            entityId: id,
          },
        });
      });

      return { success: true };
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  private readonly contentInclude = {
    author: {
      select: {
        id: true,
        displayName: true,
      },
    },
    category: true,
    articleDetails: true,
    newsDetails: true,
  } satisfies Prisma.ContentInclude;

  private validateDetails(
    type: ContentType,
    articleDetails?: CreateContentDto['articleDetails'],
    newsDetails?: CreateContentDto['newsDetails'],
  ) {
    if (type === ContentType.ARTICLE && newsDetails) {
      throw new BadRequestException('Invalid details for article');
    }

    if (type === ContentType.NEWS && articleDetails) {
      throw new BadRequestException('Invalid details for news');
    }
  }

  private parseDate(value: string): Date {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid event date');
    }

    return date;
  }

  private async validateReferences(
    tx: Prisma.TransactionClient,
    type: ContentType,
    categoryId?: string | null,
    coverImageId?: string | null,
    ogImageId?: string | null,
    existingCategoryId?: string | null,
  ) {
    const resolvedCategoryId = categoryId ?? existingCategoryId;

    if (resolvedCategoryId) {
      // Проверка категории через основной PrismaService.
      const category = await this.prisma.category.findUnique({
        where: { id: resolvedCategoryId },
        select: { contentType: true },
      });

      if (!category || category.contentType !== type) {
        throw new BadRequestException(
          'Category does not exist or has a different content type',
        );
      }
    }

    // Дедупликация и сортировка ID для последовательной блокировки.
    const mediaIds = [...new Set([coverImageId, ogImageId])]
      .filter((mediaId): mediaId is string => Boolean(mediaId))
      .sort();

    for (const mediaId of mediaIds) {
      const lockedMedia = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM media
        WHERE id = ${mediaId}::uuid
          AND deleted_at IS NULL
        FOR UPDATE
      `;

      if (lockedMedia.length === 0) {
        throw new BadRequestException('Media file not found');
      }
    }
  }

  private handlePrismaError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Content with this slug already exists');
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new NotFoundException('Content not found');
    }

    throw error;
  }
}
