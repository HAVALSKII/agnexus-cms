import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';

import { CSRF_COOKIE_NAME } from '../auth.constants';
import { AuthenticatedRequest } from '../auth.types';
import { parseCookies, verifyCsrfToken } from '../auth.utils';

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & AuthenticatedRequest>();

    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];

    if (safeMethods.includes(request.method.toUpperCase())) {
      return true;
    }

    const secret = process.env.CSRF_SECRET;

    if (!secret || Buffer.from(secret).length < 32) {
      throw new ForbiddenException('CSRF protection is not configured');
    }

    const session = request.session;

    if (!session) {
      throw new ForbiddenException('Session is required for CSRF validation');
    }

    const cookies = parseCookies(request.headers.cookie);
    const cookieToken = cookies[CSRF_COOKIE_NAME];
    const headerToken = request.headers['x-csrf-token'];

    if (
      !cookieToken ||
      !headerToken ||
      cookieToken !== headerToken ||
      !verifyCsrfToken(cookieToken, session.id, secret)
    ) {
      throw new ForbiddenException('Invalid CSRF token');
    }

    return true;
  }
}
