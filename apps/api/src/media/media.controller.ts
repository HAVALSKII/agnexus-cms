import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';

import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';

import {
  MEDIA_ALLOWED_MIME_TYPES,
  MEDIA_MAX_FILE_SIZE,
} from './media.constants';

import { MediaService } from './media.service';
import { QueryMediaDto } from './dto/query-media.dto';
import { UpdateMediaDto } from './dto/update-media.dto';

@Controller('media')
@UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Get()
  @RequirePermissions('media.read')
  findAll(@Query() query: QueryMediaDto) {
    return this.mediaService.findAll(query);
  }

  @Get(':id/file')
  @RequirePermissions('media.read')
  async getFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ) {
    const { media, buffer } = await this.mediaService.getFile(id);

    response.set({
      'Content-Type': media.mimeType,
      'Content-Length': buffer.length,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
    });

    response.send(buffer);
  }

  @Get(':id')
  @RequirePermissions('media.read')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.mediaService.findOne(id);
  }

  @Post()
  @RequirePermissions('media.upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: MEDIA_MAX_FILE_SIZE,
        files: 1,
      },
      fileFilter: (_request, file, callback) => {
        if (
          !MEDIA_ALLOWED_MIME_TYPES.includes(
            file.mimetype as (typeof MEDIA_ALLOWED_MIME_TYPES)[number],
          )
        ) {
          callback(new BadRequestException('Unsupported image format'), false);
          return;
        }

        callback(null, true);
      },
    }),
  )
  upload(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({
            maxSize: MEDIA_MAX_FILE_SIZE,
          }),
        ],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mediaService.upload(file, user.id);
  }

  @Patch(':id')
  @RequirePermissions('media.upload')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMediaDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mediaService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('media.delete')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mediaService.remove(id, user.id);
  }
}
