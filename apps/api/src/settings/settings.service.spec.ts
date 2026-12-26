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

  afterEach(() => {
    jest.restoreAllMocks();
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

  describe('getValue', () => {
    it('returns a setting value from the database', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        value: 'AG NEXUS',
      });

      await expect(service.getValue('site.name')).resolves.toBe('AG NEXUS');

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledWith({
        where: { key: 'site.name' },
        select: { value: true },
      });
    });

    it('uses the cached value on subsequent calls', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        value: 'AG NEXUS',
      });

      await service.getValue('site.name');
      await service.getValue('site.name');

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
    });

    it('refreshes the value after the cache TTL expires', async () => {
      const now = 1_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      prisma.systemSetting.findUnique
        .mockResolvedValueOnce({ value: 'Old value' })
        .mockResolvedValueOnce({ value: 'New value' });

      await expect(service.getValue('site.name')).resolves.toBe('Old value');

      jest.spyOn(Date, 'now').mockReturnValue(now + 5_001);

      await expect(service.getValue('site.name')).resolves.toBe('New value');

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(2);
    });

    it('returns undefined when the setting does not exist', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);

      await expect(service.getValue('missing.key')).resolves.toBeUndefined();

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
    });

    it('does not cache database errors', async () => {
      prisma.systemSetting.findUnique
        .mockRejectedValueOnce(new Error('Database unavailable'))
        .mockResolvedValueOnce({ value: 'Recovered value' });

      await expect(service.getValue('site.name')).rejects.toThrow(
        'Database unavailable',
      );

      await expect(service.getValue('site.name')).resolves.toBe(
        'Recovered value',
      );

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(2);
    });

    it('caches null as a valid JSON value', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({ value: null });

      await expect(service.getValue('site.name')).resolves.toBeNull();
      await expect(service.getValue('site.name')).resolves.toBeNull();

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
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

    it('invalidates the cached value after a successful update', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        value: 'Old value',
      });

      await service.getValue('site.name');

      tx.systemSetting.update.mockResolvedValue({
        ...existingSetting,
        value: 'New value',
      });

      await service.update('site.name', { value: 'New value' }, 'admin-id');

      prisma.systemSetting.findUnique.mockResolvedValue({
        value: 'New value',
      });

      await expect(service.getValue('site.name')).resolves.toBe('New value');

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(2);
    });

    it('does not invalidate the cache when the update transaction fails', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        value: 'Cached value',
      });

      await service.getValue('site.name');

      prisma.$transaction.mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

      await expect(
        service.update('site.name', { value: 'New value' }, 'admin-id'),
      ).rejects.toThrow('Database unavailable');

      await expect(service.getValue('site.name')).resolves.toBe('Cached value');

      expect(prisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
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
