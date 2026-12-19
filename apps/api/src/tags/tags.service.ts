import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { CreateTagDto } from './dto/create-tag.dto';
import { QueryTagDto } from './dto/query-tag.dto';
import { SetContentTagsDto } from './dto/set-content-tags.dto';
import { UpdateTagDto } from './dto/update-tag.dto';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTagDto, actorId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const tag = await tx.tag.create({
          data: {
            name: dto.name.trim(),
            slug: dto.slug,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'tag.created',
            entityType: 'TAG',
            entityId: tag.id,
            changes: {
              name: tag.name,
              slug: tag.slug,
            },
          },
        });

        return tag;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findAll(query: QueryTagDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;

    const where: Prisma.TagWhereInput = {
      ...(query.search?.trim() && {
        OR: [
          {
            name: {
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
      this.prisma.tag.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          _count: {
            select: {
              content: true,
            },
          },
        },
      }),
      this.prisma.tag.count({ where }),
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
    const tag = await this.prisma.tag.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            content: true,
          },
        },
      },
    });

    if (!tag) {
      throw new NotFoundException('Tag not found');
    }

    return tag;
  }

  async update(id: string, dto: UpdateTagDto, actorId: string) {
    await this.findOne(id);

    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Update payload cannot be empty');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const tag = await tx.tag.update({
          where: { id },
          data: {
            ...(dto.name !== undefined && {
              name: dto.name.trim(),
            }),
            ...(dto.slug !== undefined && {
              slug: dto.slug,
            }),
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'tag.updated',
            entityType: 'TAG',
            entityId: id,
            changes: {
              fields: Object.keys(dto),
            },
          },
        });

        return tag;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(id: string, actorId: string) {
    await this.findOne(id);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.tag.delete({
          where: { id },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'tag.deleted',
            entityType: 'TAG',
            entityId: id,
          },
        });
      });

      return { success: true };
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findContentByTag(tagId: string, query: QueryTagDto) {
    await this.findOne(tagId);

    const page = query.page || 1;
    const limit = query.limit || 20;

    const where: Prisma.ContentWhereInput = {
      deletedAt: null,
      tags: {
        some: {
          tagId,
        },
      },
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
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          author: {
            select: {
              id: true,
              displayName: true,
            },
          },
          category: true,
          articleDetails: true,
          newsDetails: true,
        },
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

  async setContentTags(
    contentId: string,
    dto: SetContentTagsDto,
    actorId: string,
  ) {
    const content = await this.prisma.content.findFirst({
      where: {
        id: contentId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    if (!content) {
      throw new NotFoundException('Content not found');
    }

    const uniqueTagIds = [...new Set(dto.tagIds)];

    try {
      return await this.prisma.$transaction(async (tx) => {
        if (uniqueTagIds.length > 0) {
          const existingTags = await tx.tag.findMany({
            where: {
              id: {
                in: uniqueTagIds,
              },
            },
            select: {
              id: true,
            },
          });

          if (existingTags.length !== uniqueTagIds.length) {
            throw new BadRequestException('One or more tags do not exist');
          }
        }

        await tx.contentTag.deleteMany({
          where: {
            contentId,
          },
        });

        if (uniqueTagIds.length > 0) {
          await tx.contentTag.createMany({
            data: uniqueTagIds.map((tagId) => ({
              contentId,
              tagId,
            })),
          });
        }

        const tags = await tx.tag.findMany({
          where: {
            id: {
              in: uniqueTagIds,
            },
          },
          orderBy: {
            name: 'asc',
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'content.tags.updated',
            entityType: 'CONTENT',
            entityId: contentId,
            changes: {
              tagIds: uniqueTagIds,
            },
          },
        });

        return {
          contentId,
          tags,
        };
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  private handlePrismaError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string'
    ) {
      switch (error.code) {
        case 'P2002':
          throw new ConflictException('Tag with this slug already exists');

        case 'P2025':
          throw new NotFoundException('Tag or content not found');

        case 'P2003':
          throw new ConflictException(
            'Tag is still referenced by another record',
          );
      }
    }

    throw error;
  }
}
