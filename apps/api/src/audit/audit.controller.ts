import { Controller, Get, Query, UseGuards } from '@nestjs/common';

import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';

import { AuditService } from './audit.service';
import { FindAuditLogsDto } from './dto/find-audit-logs.dto';

@Controller('audit')
@UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermissions('audit.read')
  findAll(@Query() dto: FindAuditLogsDto) {
    return this.auditService.findAll(dto);
  }
}
