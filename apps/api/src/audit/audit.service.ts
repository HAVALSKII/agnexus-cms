import { BadRequestException, Injectable } from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { FindAuditLogsDto } from './dto/find-audit-logs.dto';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(dto: FindAuditLogsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    if (
      dto.dateFrom &&
      dto.dateTo &&
      dto.dateFrom.getTime() > dto.dateTo.getTime()
    ) {
      throw new BadRequestException('dateFrom cannot be later than dateTo');
    }

    const where: Prisma.AuditLogWhereInput = {
      ...(dto.actorId && {
        actorId: dto.actorId,
      }),
      ...(dto.action?.trim() && {
        action: {
          contains: dto.action.trim(),
          mode: 'insensitive',
        },
      }),
      ...(dto.entityType?.trim() && {
        entityType: {
          equals: dto.entityType.trim(),
          mode: 'insensitive',
        },
      }),
      ...(dto.entityId?.trim() && {
        entityId: {
          contains: dto.entityId.trim(),
          mode: 'insensitive',
        },
      }),
      ...(dto.dateFrom || dto.dateTo
        ? {
            createdAt: {
              ...(dto.dateFrom && { gte: dto.dateFrom }),
              ...(dto.dateTo && { lte: dto.dateTo }),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          actorId: true,
          action: true,
          entityType: true,
          entityId: true,
          changes: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          actor: {
            select: {
              id: true,
              email: true,
              displayName: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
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
}
