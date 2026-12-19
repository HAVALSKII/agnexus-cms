import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { PermissionsGuard } from './guards/permissions.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionAuthGuard, CsrfGuard, PermissionsGuard],
  exports: [AuthService, SessionAuthGuard, CsrfGuard, PermissionsGuard],
})
export class AuthModule {}
