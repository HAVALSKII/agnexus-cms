import { BadRequestException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;

  const prisma = {
    auditLog: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    );

    prisma.auditLog.findMany.mockResolvedValue([]);
    prisma.auditLog.count.mockResolvedValue(0);

    service = new AuditService(prisma as unknown as PrismaService);
  });

  describe('findAll', () => {
    it('returns paginated audit logs', async () => {
      const logs = [{ id: 'log-id', action: 'user.created' }];

      prisma.auditLog.findMany.mockResolvedValue(logs);
      prisma.auditLog.count.mockResolvedValue(1);

      await expect(service.findAll({ page: 1, limit: 20 })).resolves.toEqual({
        items: logs,
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      });
    });

    it('uses default pagination', async () => {
      await service.findAll({});

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
        }),
      );
    });

    it('sorts records from newest to oldest', async () => {
      await service.findAll({});

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
      );
    });

    it('applies filters', async () => {
      const actorId = '00000000-0000-4000-8000-000000000001';
      const dateFrom = new Date('2026-01-01T00:00:00.000Z');
      const dateTo = new Date('2026-01-31T23:59:59.999Z');

      await service.findAll({
        page: 2,
        limit: 10,
        actorId,
        action: 'user.created',
        entityType: 'USER',
        entityId: 'user-id',
        dateFrom,
        dateTo,
      });

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            actorId,
            action: {
              contains: 'user.created',
              mode: 'insensitive',
            },
            entityType: {
              equals: 'USER',
              mode: 'insensitive',
            },
            entityId: {
              contains: 'user-id',
              mode: 'insensitive',
            },
            createdAt: {
              gte: dateFrom,
              lte: dateTo,
            },
          },
          skip: 10,
          take: 10,
        }),
      );
    });

    it('rejects an invalid date range', async () => {
      await expect(
        service.findAll({
          dateFrom: new Date('2026-02-01T00:00:00.000Z'),
          dateTo: new Date('2026-01-01T00:00:00.000Z'),
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
    });

    it('returns zero total pages when no records exist', async () => {
      await expect(service.findAll({})).resolves.toEqual({
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      });
    });

    it('selects only public actor fields', async () => {
      await service.findAll({});

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            actor: {
              select: {
                id: true,
                email: true,
                displayName: true,
              },
            },
          }),
        }),
      );
    });
  });
});
