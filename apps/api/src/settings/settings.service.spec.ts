import { BadRequestException, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  let service: SettingsService;

  const tx = {
    systemSetting: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const prisma = {
    systemSetting: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const existingSetting = {
    id: 'setting-id',
    key: 'site.name',
    value: 'AG NEXUS',
    isPublic: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(async (operation: unknown) => {
      if (typeof operation === 'function') {
        return operation(tx);
      }

      throw new Error('Unsupported transaction operation');
    });

    tx.systemSetting.findUnique.mockResolvedValue(existingSetting);
    tx.systemSetting.update.mockResolvedValue({
      ...existingSetting,
      value: 'New name',
    });
    tx.auditLog.create.mockResolvedValue({});

    service = new SettingsService(prisma as unknown as PrismaService);
  });

  describe('findAll', () => {
    it('returns settings sorted by key', async () => {
      const settings = [existingSetting];

      prisma.systemSetting.findMany.mockResolvedValue(settings);

      await expect(service.findAll()).resolves.toEqual(settings);

      expect(prisma.systemSetting.findMany).toHaveBeenCalledWith({
        select: {
          id: true,
          key: true,
          value: true,
          isPublic: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ key: 'asc' }, { id: 'asc' }],
      });
    });
  });

  describe('findOne', () => {
    it('returns a setting when it exists', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(existingSetting);

      await expect(service.findOne('site.name')).resolves.toEqual(
        existingSetting,
      );
    });

    it('throws NotFoundException when setting does not exist', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing.key')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates a setting value and writes an audit log', async () => {
      const updatedSetting = {
        ...existingSetting,
        value: 'New name',
      };

      tx.systemSetting.update.mockResolvedValue(updatedSetting);

      await expect(
        service.update('site.name', { value: 'New name' }, 'admin-id'),
      ).resolves.toEqual(updatedSetting);

      expect(tx.systemSetting.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'site.name' },
          data: {
            value: 'New name',
          },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith({
        data: {
          actorId: 'admin-id',
          action: 'settings.updated',
          entityType: 'SYSTEM_SETTING',
          entityId: 'site.name',
          changes: {
            fields: ['value'],
          },
        },
      });
    });

    it('updates the public flag and records its previous and new values', async () => {
      const updatedSetting = {
        ...existingSetting,
        isPublic: false,
      };

      tx.systemSetting.update.mockResolvedValue(updatedSetting);

      await expect(
        service.update('site.name', { isPublic: false }, 'admin-id'),
      ).resolves.toEqual(updatedSetting);

      expect(tx.systemSetting.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'site.name' },
          data: {
            isPublic: false,
          },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            changes: {
              fields: ['isPublic'],
              isPublic: {
                from: true,
                to: false,
              },
            },
          }),
        }),
      );
    });

    it('updates value and public flag together', async () => {
      const updatedSetting = {
        ...existingSetting,
        value: 'Updated',
        isPublic: false,
      };

      tx.systemSetting.update.mockResolvedValue(updatedSetting);

      await service.update(
        'site.name',
        {
          value: 'Updated',
          isPublic: false,
        },
        'admin-id',
      );

      expect(tx.systemSetting.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            value: 'Updated',
            isPublic: false,
          },
        }),
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            changes: {
              fields: ['value', 'isPublic'],
              isPublic: {
                from: true,
                to: false,
              },
            },
          }),
        }),
      );
    });

    it('rejects an empty update payload', async () => {
      await expect(service.update('site.name', {}, 'admin-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when setting does not exist', async () => {
      tx.systemSetting.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing.key', { value: 'value' }, 'admin-id'),
      ).rejects.toThrow(NotFoundException);

      expect(tx.systemSetting.update).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
    });

    it('rejects unsupported JSON values', async () => {
      await expect(
        service.update(
          'site.name',
          { value: Number.POSITIVE_INFINITY },
          'admin-id',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('accepts nested JSON objects and arrays', async () => {
      const value = {
        theme: {
          colors: ['#ffffff', '#000000'],
          enabled: true,
        },
        version: 2,
      };

      tx.systemSetting.update.mockResolvedValue({
        ...existingSetting,
        value,
      });

      await expect(
        service.update('site.name', { value }, 'admin-id'),
      ).resolves.toEqual({
        ...existingSetting,
        value,
      });
    });

    it('does not store setting values in audit changes', async () => {
      await service.update(
        'site.name',
        { value: 'Sensitive configuration value' },
        'admin-id',
      );

      const auditCall = tx.auditLog.create.mock.calls[0][0];

      expect(JSON.stringify(auditCall.data.changes)).not.toContain(
        'Sensitive configuration value',
      );
    });
  });
});
