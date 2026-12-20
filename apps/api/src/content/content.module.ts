import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';

import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { ContentLifecycleService } from './content-lifecycle.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ContentController],
  providers: [ContentService, ContentLifecycleService],
  exports: [ContentService, ContentLifecycleService],
})
export class ContentModule {}
