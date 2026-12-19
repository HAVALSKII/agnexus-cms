import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';

import { AuthService } from '../auth.service';
import { SESSION_COOKIE_NAME } from '../auth.constants';
import { parseCookies } from '../auth.utils';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    const result = await this.authService.validateSession(token);

    if (!result) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    Object.assign(request, {
      user: result.user,
      session: result.session,
    });

    return true;
  }
}
