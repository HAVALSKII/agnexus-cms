import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, UnauthorizedException } from '@nestjs/common';
import request = require('supertest');

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { AuthenticatedRequest } from './auth.types';
import { generateCsrfToken } from './auth.utils';

describe('Auth HTTP integration', () => {
  let app: INestApplication;

  const authService = {
    login: jest.fn(),
    validateSession: jest.fn(),
    logout: jest.fn(),
  };

  const testUser = {
    id: 'user-test-id',
    email: 'admin@example.test',
    displayName: 'Test Admin',
    roles: ['SUPER_ADMIN'],
    permissions: ['content.read', 'content.publish'],
  };

  const sessionId = 'session-test-id';
  const sessionToken = 'test-session-token';

  beforeAll(async () => {
    process.env.ADMIN_ORIGIN = 'http://localhost:5173';
    process.env.CSRF_SECRET = 'test-secret-with-at-least-32-bytes-long';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
        SessionAuthGuard,
        CsrfGuard,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/auth/login', () => {
    it('should authenticate and set session and CSRF cookies', async () => {
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      authService.login.mockResolvedValue({
        token: sessionToken,
        sessionId,
        expiresAt,
        user: testUser,
      });

      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'http://localhost:5173')
        .send({
          email: 'admin@example.test',
          password: 'StrongPassword123!',
        })
        .expect(200);

      expect(response.body.user.email).toBe(testUser.email);
      expect(response.body.expiresAt).toBeDefined();

      const cookies = [response.headers['set-cookie']].flat();

      expect(
        cookies.some((cookie) => cookie.startsWith('agnexus_cms_session=')),
      ).toBe(true);

      expect(
        cookies.some((cookie) => cookie.startsWith('agnexus_cms_csrf=')),
      ).toBe(true);

      expect(
        cookies.find((cookie) => cookie.startsWith('agnexus_cms_session=')),
      ).toContain('HttpOnly');

      expect(authService.login).toHaveBeenCalledTimes(1);
    });

    it('should reject requests from an untrusted origin', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'http://evil.example')
        .send({
          email: 'admin@example.test',
          password: 'StrongPassword123!',
        })
        .expect(401);

      expect(authService.login).not.toHaveBeenCalled();
    });

    it('should reject requests without Origin', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'admin@example.test',
          password: 'StrongPassword123!',
        })
        .expect(401);

      expect(authService.login).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should reject unauthenticated requests', async () => {
      await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    });

    it('should return the authenticated user', async () => {
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      authService.validateSession.mockResolvedValue({
        session: {
          id: sessionId,
          userId: testUser.id,
          expiresAt,
        },
        user: testUser,
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', `agnexus_cms_session=${sessionToken}`)
        .expect(200);

      expect(response.body.user.email).toBe(testUser.email);
      expect(response.body.user.permissions).toContain('content.read');
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('should reject unauthenticated requests', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .expect(401);
    });

    it('should reject requests with an invalid CSRF token', async () => {
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      authService.validateSession.mockResolvedValue({
        session: {
          id: sessionId,
          userId: testUser.id,
          expiresAt,
        },
        user: testUser,
      });

      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set(
          'Cookie',
          `agnexus_cms_session=${sessionToken}; agnexus_cms_csrf=invalid`,
        )
        .set('X-CSRF-Token', 'invalid')
        .set('Origin', 'http://localhost:5173')
        .expect(403);

      expect(authService.logout).not.toHaveBeenCalled();
    });

    it('should revoke the session and clear cookies', async () => {
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      authService.validateSession.mockResolvedValue({
        session: {
          id: sessionId,
          userId: testUser.id,
          expiresAt,
        },
        user: testUser,
      });

      const csrfToken = generateCsrfToken(sessionId, process.env.CSRF_SECRET!);

      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set(
          'Cookie',
          `agnexus_cms_session=${sessionToken}; agnexus_cms_csrf=${csrfToken}`,
        )
        .set('X-CSRF-Token', csrfToken)
        .set('Origin', 'http://localhost:5173')
        .expect(200);

      expect(authService.logout).toHaveBeenCalledWith(
        sessionId,
        testUser.id,
        expect.any(Object),
      );

      const cookies = [response.headers['set-cookie']].flat();

      expect(
        cookies.some((cookie) => cookie.startsWith('agnexus_cms_session=;')),
      ).toBe(true);

      expect(
        cookies.some((cookie) => cookie.startsWith('agnexus_cms_csrf=;')),
      ).toBe(true);
    });
  });
});
