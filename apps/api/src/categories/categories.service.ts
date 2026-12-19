import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ContentType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCategoryDto, actorId: string) {
    await this.validateParent(dto.parentId, dto.contentType);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = await tx.category.create({
          data: {
            name: dto.name.trim(),
            slug: dto.slug,
            contentType: dto.contentType,
            description: dto.description,
            parentId: dto.parentId,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'category.created',
            entityType: 'CATEGORY',
            entityId: category.id,
            changes: {
              name: category.name,
              slug: category.slug,
              contentType: category.contentType,
              parentId: category.parentId,
            },
          },
        });

        return category;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findAll(contentType?: ContentType) {
    return this.prisma.category.findMany({
      where: contentType ? { contentType } : undefined,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: {
        _count: {
          select: {
            children: true,
            content: true,
          },
        },
      },
    });
  }

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        parent: true,
        children: true,
        _count: {
          select: {
            content: true,
          },
        },
      },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }

  async update(id: string, dto: UpdateCategoryDto, actorId: string) {
    const existing = await this.findOne(id);

    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Update payload cannot be empty');
    }

    const nextContentType = dto.contentType ?? existing.contentType;

    const nextParentId =
      dto.parentId !== undefined ? dto.parentId : existing.parentId;

    if (nextParentId) {
      await this.validateParent(nextParentId, nextContentType, id);
    }

    if (
      dto.contentType !== undefined &&
      dto.contentType !== existing.contentType
    ) {
      const [childrenCount, contentCount] = await Promise.all([
        this.prisma.category.count({
          where: { parentId: id },
        }),
        this.prisma.content.count({
          where: {
            categoryId: id,
            deletedAt: null,
          },
        }),
      ]);

      if (childrenCount > 0 || contentCount > 0) {
        throw new ConflictException(
          'Cannot change content type of a category that has children or content',
        );
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = await tx.category.update({
          where: { id },
          data: {
            ...(dto.name !== undefined && {
              name: dto.name.trim(),
            }),
            ...(dto.slug !== undefined && {
              slug: dto.slug,
            }),
            ...(dto.contentType !== undefined && {
              contentType: dto.contentType,
            }),
            ...(dto.description !== undefined && {
              description: dto.description,
            }),
            ...(dto.parentId !== undefined && {
              parentId: dto.parentId,
            }),
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'category.updated',
            entityType: 'CATEGORY',
            entityId: id,
            changes: {
              fields: Object.keys(dto),
            },
          },
        });

        return category;
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(id: string, actorId: string) {
    await this.findOne(id);

    const childrenCount = await this.prisma.category.count({
      where: { parentId: id },
    });

    if (childrenCount > 0) {
      throw new ConflictException(
        'Cannot delete a category with child categories',
      );
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.category.delete({
          where: { id },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'category.deleted',
            entityType: 'CATEGORY',
            entityId: id,
          },
        });
      });

      return { success: true };
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  private async validateParent(
    parentId: string | null | undefined,
    contentType: ContentType,
    categoryId?: string,
  ): Promise<void> {
    if (!parentId) {
      return;
    }

    if (parentId === categoryId) {
      throw new BadRequestException('A category cannot be its own parent');
    }

    const parent = await this.prisma.category.findUnique({
      where: { id: parentId },
      select: {
        id: true,
        contentType: true,
        parentId: true,
      },
    });

    if (!parent) {
      throw new BadRequestException('Parent category does not exist');
    }

    if (parent.contentType !== contentType) {
      throw new BadRequestException(
        'Parent category must have the same content type',
      );
    }

    // Walk up the parent chain to prevent circular relationships.
    const visited = new Set<string>();
    let currentParentId: string | null = parent.id;

    while (currentParentId) {
      if (currentParentId === categoryId) {
        throw new BadRequestException(
          'Circular category hierarchy is not allowed',
        );
      }

      if (visited.has(currentParentId)) {
        throw new BadRequestException(
          'Invalid circular category hierarchy detected',
        );
      }

      visited.add(currentParentId);

      const current = await this.prisma.category.findUnique({
        where: { id: currentParentId },
        select: { parentId: true },
      });

      currentParentId = current?.parentId ?? null;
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
          throw new ConflictException(
            'Category with this slug already exists for the content type',
          );

        case 'P2025':
          throw new NotFoundException('Category not found');

        case 'P2003':
          throw new ConflictException(
            'Category is still referenced by another record',
          );
      }
    }

    throw error;
  }
}
