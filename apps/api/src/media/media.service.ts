import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

import {
  MEDIA_ALLOWED_MIME_TYPES,
  MEDIA_AUDIT_ACTIONS,
  MEDIA_AUDIT_ENTITY,
  MEDIA_MIME_EXTENSIONS,
  MEDIA_MAX_FILE_SIZE,
} from './media.constants';

import { QueryMediaDto } from './dto/query-media.dto';
import { UpdateMediaDto } from './dto/update-media.dto';
import { LocalStorageService } from './storage/local-storage.service';

const MAX_UPLOAD_SIZE_SETTING_KEY = 'media.max_upload_size_mb';
const DEFAULT_MAX_UPLOAD_SIZE_MB = 10;
const BYTES_IN_MEGABYTE = 1024 * 1024;

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly localStorageService: LocalStorageService,
    private readonly settingsService: SettingsService,
  ) {}

  private serializeMedia<T extends { sizeBytes: bigint }>(media: T) {
    return {
      ...media,
      sizeBytes: Number(media.sizeBytes),
    };
  }

  private async getMaxUploadSizeBytes(): Promise<number> {
    const configuredValue = await this.settingsService.getValue(
      MAX_UPLOAD_SIZE_SETTING_KEY,
    );

    const isValid =
      typeof configuredValue === 'number' &&
      Number.isInteger(configuredValue) &&
      configuredValue >= 1 &&
      configuredValue <= DEFAULT_MAX_UPLOAD_SIZE_MB;

    const maxSizeMb = isValid ? configuredValue : DEFAULT_MAX_UPLOAD_SIZE_MB;

    return Math.min(maxSizeMb * BYTES_IN_MEGABYTE, MEDIA_MAX_FILE_SIZE);
  }

  async upload(file: Express.Multer.File, actorId: string) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const maxUploadSizeBytes = await this.getMaxUploadSizeBytes();

    if (file.size > maxUploadSizeBytes) {
      throw new BadRequestException('File is too large');
    }

    const detectedMimeType = this.detectMimeType(file.buffer);

    if (
      !detectedMimeType ||
      !MEDIA_ALLOWED_MIME_TYPES.includes(
        detectedMimeType as (typeof MEDIA_ALLOWED_MIME_TYPES)[number],
      ) ||
      detectedMimeType !== file.mimetype
    ) {
      throw new BadRequestException('Unsupported or invalid image format');
    }

    const mimeType = detectedMimeType;
    const extension = MEDIA_MIME_EXTENSIONS[mimeType];

    if (!extension) {
      throw new BadRequestException('Unsupported image format');
    }

    const storageKey = `${randomUUID()}${extension}`;
    const originalName = this.sanitizeOriginalName(file.originalname);

    await this.localStorageService.save(storageKey, file.buffer);

    try {
      const media = await this.prisma.$transaction(async (tx) => {
        const created = await tx.media.create({
          data: {
            originalName,
            storageProvider: 'local',
            storageKey,
            mimeType,
            sizeBytes: BigInt(file.size),
            uploadedBy: actorId,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: MEDIA_AUDIT_ACTIONS.UPLOADED,
            entityType: MEDIA_AUDIT_ENTITY,
            entityId: created.id,
            changes: {
              originalName,
              mimeType,
              sizeBytes: file.size,
            },
          },
        });

        return created;
      });

      return this.serializeMedia(media);
    } catch (error) {
      try {
        await this.localStorageService.delete(storageKey);
      } catch (cleanupError) {
        this.logger.error(
          `Failed to cleanup uploaded file: ${storageKey}`,
          cleanupError instanceof Error
            ? cleanupError.stack
            : String(cleanupError),
        );
      }

      throw error;
    }
  }

  async findAll(query: QueryMediaDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where = {
      deletedAt: null,
      ...(query.search
        ? {
            originalName: {
              contains: query.search,
              mode: 'insensitive' as const,
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.media.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.media.count({ where }),
    ]);

    return {
      items: items.map((item) => this.serializeMedia(item)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const media = await this.prisma.media.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });

    if (!media) {
      throw new NotFoundException('Media not found');
    }

    return this.serializeMedia(media);
  }

  async getFile(id: string) {
    const media = await this.findOne(id);
    const buffer = await this.localStorageService.read(media.storageKey);

    return {
      media,
      buffer,
    };
  }

  async update(id: string, dto: UpdateMediaDto, actorId: string) {
    await this.findOne(id);

    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('No fields provided for update');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const media = await tx.media.update({
        where: { id },
        data: {
          altText:
            dto.altText === undefined
              ? undefined
              : dto.altText === null
                ? null
                : dto.altText.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: MEDIA_AUDIT_ACTIONS.UPDATED,
          entityType: MEDIA_AUDIT_ENTITY,
          entityId: id,
          changes: {
            altText: dto.altText,
          },
        },
      });

      return media;
    });

    return this.serializeMedia(updated);
  }

  async remove(id: string, actorId: string) {
    const storageKey = await this.prisma.$transaction(async (tx) => {
      // Блокируем строку медиа до завершения транзакции.
      // Все операции прикрепления медиа должны использовать
      // такую же блокировку в ContentService.
      const lockedMedia = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM media
        WHERE id = ${id}::uuid
          AND deleted_at IS NULL
        FOR UPDATE
      `;

      if (lockedMedia.length === 0) {
        throw new NotFoundException('Media not found');
      }

      const media = await tx.media.findFirst({
        where: {
          id,
          deletedAt: null,
        },
      });

      if (!media) {
        throw new NotFoundException('Media not found');
      }

      const contentMedia = await tx.contentMedia.findFirst({
        where: {
          mediaId: id,
        },
      });

      const contentReference = await tx.content.findFirst({
        where: {
          deletedAt: null,
          OR: [{ coverImageId: id }, { ogImageId: id }],
        },
      });

      if (contentMedia || contentReference) {
        throw new BadRequestException(
          'Media is being used by content and cannot be deleted',
        );
      }

      await tx.media.update({
        where: { id },
        data: {
          deletedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: MEDIA_AUDIT_ACTIONS.DELETED,
          entityType: MEDIA_AUDIT_ENTITY,
          entityId: id,
          changes: {
            originalName: media.originalName,
            storageKey: media.storageKey,
          },
        },
      });

      return media.storageKey;
    });

    // Физическое удаление выполняется только после успешного commit.
    try {
      await this.localStorageService.delete(storageKey);
    } catch (error) {
      this.logger.error(
        `Failed to delete media file: ${storageKey}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    return {
      success: true,
    };
  }

  private detectMimeType(buffer: Buffer): string | null {
    if (!buffer || buffer.length < 12) {
      return null;
    }

    // JPEG
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }

    // PNG
    if (
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
      return 'image/png';
    }

    // GIF
    const gifSignature = buffer.subarray(0, 6).toString('ascii');

    if (gifSignature === 'GIF87a' || gifSignature === 'GIF89a') {
      return 'image/gif';
    }

    // WebP
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }

    return null;
  }

  private sanitizeOriginalName(originalName: string): string {
  // Multer/Busboy декодирует параметр filename как latin1.
  // Восстанавливаем исходную UTF-8 строку.
  const decoded = Buffer.from(originalName, 'latin1').toString('utf8');

  const normalized = decoded.replace(/\\/g, '/');
  const basename = normalized.split('/').pop() ?? 'unnamed-file';

  const sanitized = basename.replace(/[\x00-\x1f\x7f]/g, '').trim();

  return (sanitized || 'unnamed-file').slice(0, 500);
}
}
