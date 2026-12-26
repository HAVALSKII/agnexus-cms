import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { UpdateSettingDto } from './dto/update-setting.dto';

const SETTING_SELECT = {
  id: true,
  key: true,
  value: true,
  isPublic: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.systemSetting.findMany({
      select: SETTING_SELECT,
      orderBy: [{ key: 'asc' }, { id: 'asc' }],
    });
  }

  async findOne(key: string) {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key },
      select: SETTING_SELECT,
    });

    if (!setting) {
      throw new NotFoundException('Setting not found');
    }

    return setting;
  }

  async update(key: string, dto: UpdateSettingDto, actorId: string) {
    const hasValue = Object.prototype.hasOwnProperty.call(dto, 'value');
    const hasIsPublic = Object.prototype.hasOwnProperty.call(dto, 'isPublic');

    if (!hasValue && !hasIsPublic) {
      throw new BadRequestException('Update payload cannot be empty');
    }

    if (hasValue) {
      this.validateJsonValue(dto.value);
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.systemSetting.findUnique({
        where: { key },
        select: SETTING_SELECT,
      });

      if (!existing) {
        throw new NotFoundException('Setting not found');
      }

      const data: Prisma.SystemSettingUpdateInput = {
        ...(hasValue && {
          value:
            dto.value === null
              ? Prisma.JsonNull
              : (dto.value as Prisma.InputJsonValue),
        }),
        ...(hasIsPublic && {
          isPublic: dto.isPublic,
        }),
      };

      const setting = await tx.systemSetting.update({
        where: { key },
        data,
        select: SETTING_SELECT,
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'settings.updated',
          entityType: 'SYSTEM_SETTING',
          entityId: key,
          changes: {
            fields: [
              ...(hasValue ? ['value'] : []),
              ...(hasIsPublic ? ['isPublic'] : []),
            ],
            ...(hasIsPublic && {
              isPublic: {
                from: existing.isPublic,
                to: setting.isPublic,
              },
            }),
          },
        },
      });

      return setting;
    });
  }

  private validateJsonValue(value: unknown): void {
    if (!this.isJsonValue(value)) {
      throw new BadRequestException('Setting value must be a valid JSON value');
    }
  }

  private isJsonValue(value: unknown): boolean {
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean'
    ) {
      return true;
    }

    if (typeof value === 'number') {
      return Number.isFinite(value);
    }

    if (Array.isArray(value)) {
      return value.every((item) => this.isJsonValue(item));
    }

    if (typeof value === 'object') {
      const prototype = Object.getPrototypeOf(value);

      if (prototype !== Object.prototype && prototype !== null) {
        return false;
      }

      return Object.values(value).every((item) => this.isJsonValue(item));
    }

    return false;
  }
}
