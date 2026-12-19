import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';

import { TagsService } from './tags.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { QueryTagDto } from './dto/query-tag.dto';
import { SetContentTagsDto } from './dto/set-content-tags.dto';
import { UpdateTagDto } from './dto/update-tag.dto';

@Controller()
@UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard)
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get('tags')
  @RequirePermissions('tags.manage')
  findAll(@Query() query: QueryTagDto) {
    return this.tagsService.findAll(query);
  }

  @Get('tags/:id')
  @RequirePermissions('tags.manage')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tagsService.findOne(id);
  }

  @Post('tags')
  @RequirePermissions('tags.manage')
  create(@Body() dto: CreateTagDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tagsService.create(dto, user.id);
  }

  @Patch('tags/:id')
  @RequirePermissions('tags.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTagDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tagsService.update(id, dto, user.id);
  }

  @Delete('tags/:id')
  @RequirePermissions('tags.manage')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tagsService.remove(id, user.id);
  }

  @Get('tags/:id/content')
  @RequirePermissions('content.read')
  findContentByTag(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryTagDto,
  ) {
    return this.tagsService.findContentByTag(id, query);
  }

  @Put('content/:id/tags')
  @RequirePermissions('content.update')
  setContentTags(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetContentTagsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tagsService.setContentTags(id, dto, user.id);
  }
}
