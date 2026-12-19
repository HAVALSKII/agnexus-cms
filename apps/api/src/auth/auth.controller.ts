import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';

import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
} from './auth.constants';
import { generateCsrfToken } from './auth.utils';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { AuthenticatedRequest } from './auth.types';
import { Throttle } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({
    default: {
      limit: 5,
      ttl: 60_000,
    },
  })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    this.validateOrigin(request);

    const result = await this.authService.login(dto, request);

    const secure = process.env.NODE_ENV === 'production';

    response.cookie(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api/v1',
      maxAge: SESSION_TTL_MS,
      expires: result.expiresAt,
    });

    const csrfSecret = this.getCsrfSecret();

    const csrfToken = generateCsrfToken(result.sessionId, csrfSecret);

    response.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure,
      sameSite: 'strict',
      path: '/api/v1',
      maxAge: SESSION_TTL_MS,
      expires: result.expiresAt,
    });

    return response.status(200).json({
      user: result.user,
      expiresAt: result.expiresAt,
    });
  }

  @UseGuards(SessionAuthGuard, CsrfGuard)
  @Post('logout')
  async logout(
    @Req() request: Request & AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const user = request.user;
    const session = request.session;

    if (!user || !session) {
      throw new UnauthorizedException();
    }

    this.validateOrigin(request);

    await this.authService.logout(session.id, user.id, request);

    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/v1',
    });

    response.clearCookie(CSRF_COOKIE_NAME, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/v1',
    });

    return response.status(200).json({
      message: 'Logged out successfully',
    });
  }

  @UseGuards(SessionAuthGuard)
  @Get('me')
  getCurrentUser(@Req() request: Request & AuthenticatedRequest) {
    return {
      user: request.user,
      expiresAt: request.session?.expiresAt,
    };
  }

  @UseGuards(SessionAuthGuard)
  @Get('csrf')
  getCsrfToken(
    @Req() request: Request & AuthenticatedRequest,
    @Res() response: Response,
  ) {
    if (!request.session) {
      throw new UnauthorizedException();
    }

    const token = generateCsrfToken(request.session.id, this.getCsrfSecret());

    response.cookie(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/v1',
      maxAge: SESSION_TTL_MS,
      expires: request.session.expiresAt,
    });

    return response.status(200).json({
      csrfToken: token,
    });
  }

  private validateOrigin(request: Request): void {
    const expectedOrigin = process.env.ADMIN_ORIGIN;
    const origin = request.headers.origin;

    if (!expectedOrigin || !origin || origin !== expectedOrigin) {
      throw new UnauthorizedException('Invalid request origin');
    }
  }

  private getCsrfSecret(): string {
    const secret = process.env.CSRF_SECRET;

    if (!secret || Buffer.from(secret).length < 32) {
      throw new Error('CSRF_SECRET must contain at least 32 bytes');
    }

    return secret;
  }
}
