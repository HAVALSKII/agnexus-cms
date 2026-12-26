import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';

import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { LocalStorageService } from './storage/local-storage.service';

@Module({
  imports: [PrismaModule, AuthModule, SettingsModule],
  controllers: [MediaController],
  providers: [MediaService, LocalStorageService],
  exports: [MediaService],
})
export class MediaModule {}
