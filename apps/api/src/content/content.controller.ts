import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';

import { ContentLifecycleService } from './content-lifecycle.service';
import { ContentService } from './content.service';
import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';
import { QueryContentDto } from './dto/query-content.dto';

@Controller('content')
@UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard)
export class ContentController {
  constructor(
    private readonly contentService: ContentService,
    private readonly contentLifecycleService: ContentLifecycleService,
  ) {}

  @Get()
  @RequirePermissions('content.read')
  findAll(@Query() query: QueryContentDto) {
    return this.contentService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('content.read')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.contentService.findOne(id);
  }

  @Post()
  @RequirePermissions('content.create')
  create(
    @Body() dto: CreateContentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.create(dto, user.id);
  }

  @Patch(':id')
  @RequirePermissions('content.update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('content.delete')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.remove(id, user.id);
  }

  @Post(':id/submit-review')
  @RequirePermissions('content.update')
  submitReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentLifecycleService.submitReview(id, user.id);
  }

  @Post(':id/return-to-draft')
  @RequirePermissions('content.update')
  returnToDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentLifecycleService.returnToDraft(id, user.id);
  }

  @Post(':id/publish')
  @RequirePermissions('content.publish')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentLifecycleService.publish(id, user.id);
  }

  @Post(':id/unpublish')
  @RequirePermissions('content.publish')
  unpublish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentLifecycleService.unpublish(id, user.id);
  }

  @Post(':id/archive')
  @RequirePermissions('content.publish')
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentLifecycleService.archive(id, user.id);
  }

  @Post(':id/restore')
  @RequirePermissions('content.publish')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentLifecycleService.restore(id, user.id);
  }
}
