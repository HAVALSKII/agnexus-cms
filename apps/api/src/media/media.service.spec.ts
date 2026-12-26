import { BadRequestException, NotFoundException } from '@nestjs/common';

import { MediaService } from './media.service';
import { MEDIA_MAX_FILE_SIZE } from './media.constants';

describe('MediaService', () => {
  let service: MediaService;

  let prisma: any;
  let storage: any;
  let settings: {
    getValue: jest.Mock;
  };

  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);

  const createFile = () => ({
    fieldname: 'file',
    originalname: 'test.png',
    encoding: '7bit',
    mimetype: 'image/png',
    buffer: validPng,
    size: validPng.length,
  });

  beforeEach(() => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'media-id' }]),

      media: {
        create: jest.fn(),
        update: jest.fn(),
        findFirst: jest.fn(),
      },

      contentMedia: {
        findFirst: jest.fn(),
      },

      content: {
        findFirst: jest.fn(),
      },

      auditLog: {
        create: jest.fn(),
      },
    };

    prisma = {
      $transaction: jest.fn(async (callback: any) => {
        if (typeof callback === 'function') {
          return callback(tx);
        }

        return Promise.all(callback);
      }),

      media: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
      },

      contentMedia: {
        findFirst: jest.fn(),
      },

      content: {
        findFirst: jest.fn(),
      },

      __tx: tx,
    };

    storage = {
      save: jest.fn().mockResolvedValue(undefined),
      read: jest.fn().mockResolvedValue(validPng),
      delete: jest.fn().mockResolvedValue(undefined),
    };

    settings = {
      getValue: jest.fn().mockResolvedValue(10),
    };

    service = new MediaService(prisma, storage, settings as any);
  });

  describe('upload', () => {
    it('uploads a valid PNG and writes an audit log', async () => {
      const file = createFile();

      const createdMedia = {
        id: 'media-id',
        originalName: 'test.png',
        storageProvider: 'local',
        storageKey: expect.any(String),
        mimeType: 'image/png',
        sizeBytes: BigInt(file.size),
        uploadedBy: 'user-id',
      };

      prisma.__tx.media.create.mockResolvedValue(createdMedia);
      prisma.__tx.auditLog.create.mockResolvedValue({});

      await expect(service.upload(file as any, 'user-id')).resolves.toEqual({
        ...createdMedia,
        sizeBytes: file.size,
      });

      expect(storage.save).toHaveBeenCalledWith(expect.any(String), validPng);
      expect(prisma.__tx.media.create).toHaveBeenCalled();
      expect(prisma.__tx.auditLog.create).toHaveBeenCalled();
    });

    it('throws when file is missing', async () => {
      await expect(service.upload(undefined as any, 'user-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws when file is too large', async () => {
      const file = {
        ...createFile(),
        size: MEDIA_MAX_FILE_SIZE + 1,
      };

      await expect(service.upload(file as any, 'user-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(storage.save).not.toHaveBeenCalled();
    });

    it('throws when MIME type does not match file signature', async () => {
      const file = {
        ...createFile(),
        mimetype: 'image/jpeg',
      };

      await expect(service.upload(file as any, 'user-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(storage.save).not.toHaveBeenCalled();
    });

    it('removes stored file when database transaction fails', async () => {
      const file = createFile();

      prisma.$transaction.mockRejectedValueOnce(new Error('Database error'));

      await expect(service.upload(file as any, 'user-id')).rejects.toThrow(
        'Database error',
      );

      expect(storage.save).toHaveBeenCalled();
      expect(storage.delete).toHaveBeenCalledWith(expect.any(String));
    });

    it('rejects a file that exceeds the configured upload size', async () => {
      settings.getValue.mockResolvedValue(5);

      const file = {
        ...createFile(),
        size: 5 * 1024 * 1024 + 1,
      };

      await expect(service.upload(file as any, 'user-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(settings.getValue).toHaveBeenCalledWith(
        'media.max_upload_size_mb',
      );
      expect(storage.save).not.toHaveBeenCalled();
      expect(prisma.__tx.media.create).not.toHaveBeenCalled();
    });

    it('allows a file within the configured upload size', async () => {
      settings.getValue.mockResolvedValue(1);

      const file = createFile();

      const createdMedia = {
        id: 'media-id',
        originalName: 'test.png',
        storageProvider: 'local',
        storageKey: expect.any(String),
        mimeType: 'image/png',
        sizeBytes: BigInt(file.size),
        uploadedBy: 'user-id',
      };

      prisma.__tx.media.create.mockResolvedValue(createdMedia);
      prisma.__tx.auditLog.create.mockResolvedValue({});

      await expect(service.upload(file as any, 'user-id')).resolves.toEqual({
        ...createdMedia,
        sizeBytes: file.size,
      });

      expect(storage.save).toHaveBeenCalled();
    });

    it.each([0, -1, 1.5, 11, '5', null, {}, true])(
      'uses the default limit for invalid configured values: %s',
      async (configuredValue) => {
        settings.getValue.mockResolvedValue(configuredValue);

        const file = {
          ...createFile(),
          size: 10 * 1024 * 1024 + 1,
        };

        await expect(service.upload(file as any, 'user-id')).rejects.toThrow(
          BadRequestException,
        );

        expect(storage.save).not.toHaveBeenCalled();
      },
    );

    it('stops upload when reading the setting fails', async () => {
      settings.getValue.mockRejectedValue(new Error('Database unavailable'));

      await expect(
        service.upload(createFile() as any, 'user-id'),
      ).rejects.toThrow('Database unavailable');

      expect(storage.save).not.toHaveBeenCalled();
      expect(prisma.__tx.media.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns paginated media records', async () => {
      const media = [
        {
          id: 'media-id',
          originalName: 'test.png',
          sizeBytes: BigInt(1024),
        },
      ];

      prisma.media.findMany.mockResolvedValue(media);
      prisma.media.count.mockResolvedValue(1);

      await expect(
        service.findAll({
          page: 1,
          limit: 20,
        }),
      ).resolves.toEqual({
        items: [
          {
            ...media[0],
            sizeBytes: 1024,
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
    });
  });

  describe('findOne', () => {
    it('returns an active media record', async () => {
      const media = {
        id: 'media-id',
        originalName: 'test.png',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      };

      prisma.media.findFirst.mockResolvedValue(media);

      await expect(service.findOne('media-id')).resolves.toEqual({
        ...media,
        sizeBytes: 1024,
      });
    });

    it('throws when media does not exist', async () => {
      prisma.media.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getFile', () => {
    it('returns media metadata and file buffer', async () => {
      const media = {
        id: 'media-id',
        originalName: 'test.png',
        storageKey: 'test.png',
        mimeType: 'image/png',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      };

      prisma.media.findFirst.mockResolvedValue(media);
      storage.read.mockResolvedValue(validPng);

      await expect(service.getFile('media-id')).resolves.toEqual({
        media: {
          ...media,
          sizeBytes: 1024,
        },
        buffer: validPng,
      });
    });
  });

  describe('update', () => {
    it('throws when update payload is empty', async () => {
      prisma.media.findFirst.mockResolvedValue({
        id: 'media-id',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      });

      await expect(service.update('media-id', {}, 'user-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('updates alt text and writes audit log', async () => {
      prisma.media.findFirst.mockResolvedValue({
        id: 'media-id',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      });

      const updatedMedia = {
        id: 'media-id',
        originalName: 'test.png',
        altText: 'Test image',
        sizeBytes: BigInt(1024),
      };

      prisma.__tx.media.update.mockResolvedValue(updatedMedia);
      prisma.__tx.auditLog.create.mockResolvedValue({});

      await expect(
        service.update('media-id', { altText: 'Test image' }, 'user-id'),
      ).resolves.toEqual({
        ...updatedMedia,
        sizeBytes: 1024,
      });

      expect(prisma.__tx.auditLog.create).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws when media does not exist', async () => {
      prisma.__tx.$queryRaw.mockResolvedValue([]);

      await expect(service.remove('missing-id', 'user-id')).rejects.toThrow(
        NotFoundException,
      );

      expect(prisma.__tx.media.findFirst).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('throws when media is referenced by content', async () => {
      prisma.__tx.$queryRaw.mockResolvedValue([{ id: 'media-id' }]);

      prisma.__tx.media.findFirst.mockResolvedValue({
        id: 'media-id',
        originalName: 'test.png',
        storageKey: 'test.png',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      });

      prisma.__tx.contentMedia.findFirst.mockResolvedValue({
        mediaId: 'media-id',
      });

      prisma.__tx.content.findFirst.mockResolvedValue(null);

      await expect(service.remove('media-id', 'user-id')).rejects.toThrow(
        BadRequestException,
      );

      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('soft deletes media and removes physical file', async () => {
      prisma.__tx.$queryRaw.mockResolvedValue([{ id: 'media-id' }]);

      prisma.__tx.media.findFirst.mockResolvedValue({
        id: 'media-id',
        originalName: 'test.png',
        storageKey: 'test.png',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      });

      prisma.__tx.contentMedia.findFirst.mockResolvedValue(null);
      prisma.__tx.content.findFirst.mockResolvedValue(null);

      prisma.__tx.media.update.mockResolvedValue({});
      prisma.__tx.auditLog.create.mockResolvedValue({});

      await expect(service.remove('media-id', 'user-id')).resolves.toEqual({
        success: true,
      });

      expect(prisma.__tx.$queryRaw).toHaveBeenCalled();
      expect(prisma.__tx.contentMedia.findFirst).toHaveBeenCalled();
      expect(prisma.__tx.content.findFirst).toHaveBeenCalled();
      expect(prisma.__tx.media.update).toHaveBeenCalled();
      expect(prisma.__tx.auditLog.create).toHaveBeenCalled();
      expect(storage.delete).toHaveBeenCalledWith('test.png');
    });

    it('returns success when physical file deletion fails', async () => {
      prisma.__tx.$queryRaw.mockResolvedValue([{ id: 'media-id' }]);

      prisma.__tx.media.findFirst.mockResolvedValue({
        id: 'media-id',
        originalName: 'test.png',
        storageKey: 'test.png',
        sizeBytes: BigInt(1024),
        deletedAt: null,
      });

      prisma.__tx.contentMedia.findFirst.mockResolvedValue(null);
      prisma.__tx.content.findFirst.mockResolvedValue(null);

      prisma.__tx.media.update.mockResolvedValue({});
      prisma.__tx.auditLog.create.mockResolvedValue({});

      storage.delete.mockRejectedValue(new Error('Storage unavailable'));

      await expect(service.remove('media-id', 'user-id')).resolves.toEqual({
        success: true,
      });

      expect(prisma.__tx.media.update).toHaveBeenCalled();
      expect(storage.delete).toHaveBeenCalledWith('test.png');
    });
  });
});
