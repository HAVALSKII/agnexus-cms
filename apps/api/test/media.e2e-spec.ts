import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { MediaService } from '../src/media/media.service';
import { SessionAuthGuard } from '../src/auth/guards/session-auth.guard';
import { CSRF_COOKIE_NAME } from '../src/auth/auth.constants';
import { generateCsrfToken } from '../src/auth/auth.utils';
import { PrismaService } from '../src/prisma/prisma.service';

describe('MediaController (e2e)', () => {
  let app: INestApplication;

  const sessionId = 'test-session-id';
  const csrfSecret = 'test-csrf-secret-with-at-least-32-bytes';

  const mediaService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    getFile: jest.fn(),
    upload: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    process.env.CSRF_SECRET = csrfSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MediaService)
      .useValue(mediaService)
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideGuard(SessionAuthGuard)
      .useValue({
        canActivate: (context) => {
          const request = context.switchToHttp().getRequest();

          if (request.headers['x-test-session'] !== 'active') {
            throw new UnauthorizedException();
          }

          const permissions = (request.headers['x-test-permissions'] ?? '')
            .split(',')
            .filter(Boolean);

          request.user = {
            id: 'test-user-id',
            email: 'admin@example.com',
            displayName: 'Test Admin',
            roles: ['ADMIN'],
            permissions,
          };

          request.session = {
            id: sessionId,
            userId: 'test-user-id',
            expiresAt: new Date(Date.now() + 60_000),
          };

          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();

    app.setGlobalPrefix('api/v1');

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function authenticatedRequest(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    permissions: string[] = [],
  ) {
    const csrfToken = generateCsrfToken(sessionId, csrfSecret);

    const httpRequest = request(app.getHttpServer())
      [method](path)
      .set('x-test-session', 'active')
      .set('x-test-permissions', permissions.join(','));

    if (method !== 'get') {
      httpRequest
        .set('Cookie', `${CSRF_COOKIE_NAME}=${csrfToken}`)
        .set('X-CSRF-Token', csrfToken);
    }

    return httpRequest;
  }

  describe('GET /api/v1/media', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer()).get('/api/v1/media').expect(401);
    });

    it('returns 403 without permission', async () => {
      await authenticatedRequest('get', '/api/v1/media', []).expect(403);
    });

    it('returns media list', async () => {
      mediaService.findAll.mockResolvedValue({
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      });

      await authenticatedRequest('get', '/api/v1/media', ['media.read'])
        .expect(200)
        .expect({
          items: [],
          pagination: {
            page: 1,
            limit: 20,
            total: 0,
            totalPages: 0,
          },
        });

      expect(mediaService.findAll).toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/media/:id', () => {
    it('returns media metadata', async () => {
      mediaService.findOne.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        originalName: 'test.png',
        mimeType: 'image/png',
      });

      await authenticatedRequest(
        'get',
        '/api/v1/media/11111111-1111-4111-8111-111111111111',
        ['media.read'],
      )
        .expect(200)
        .expect((response) => {
          expect(response.body.originalName).toBe('test.png');
        });
    });

    it('rejects invalid UUID', async () => {
      await authenticatedRequest('get', '/api/v1/media/invalid-id', [
        'media.read',
      ]).expect(400);
    });
  });

  describe('POST /api/v1/media', () => {
    it('returns 403 without upload permission', async () => {
      await authenticatedRequest('post', '/api/v1/media', []).expect(403);
    });

    it('returns 403 without CSRF token', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/media')
        .set('x-test-session', 'active')
        .set('x-test-permissions', 'media.upload')
        .expect(403);
    });

    it('rejects upload without a file', async () => {
      await authenticatedRequest('post', '/api/v1/media', [
        'media.upload',
      ]).expect(400);
    });

    it('uploads a valid PNG', async () => {
      mediaService.upload.mockResolvedValue({
        id: 'media-id',
        originalName: 'test.png',
        mimeType: 'image/png',
      });

      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

      await authenticatedRequest('post', '/api/v1/media', ['media.upload'])
        .attach('file', png, {
          filename: 'test.png',
          contentType: 'image/png',
        })
        .expect(201)
        .expect((response) => {
          expect(response.body.originalName).toBe('test.png');
        });

      expect(mediaService.upload).toHaveBeenCalled();
    });

    it('rejects unsupported file type', async () => {
      await authenticatedRequest('post', '/api/v1/media', ['media.upload'])
        .attach('file', Buffer.from('test'), {
          filename: 'test.txt',
          contentType: 'text/plain',
        })
        .expect(400);
    });
  });

  describe('PATCH /api/v1/media/:id', () => {
    it('updates media metadata', async () => {
      mediaService.update.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        altText: 'Test image',
      });

      await authenticatedRequest(
        'patch',
        '/api/v1/media/11111111-1111-4111-8111-111111111111',
        ['media.upload'],
      )
        .send({ altText: 'Test image' })
        .expect(200);

      expect(mediaService.update).toHaveBeenCalled();
    });

    it('rejects unknown DTO fields', async () => {
      await authenticatedRequest(
        'patch',
        '/api/v1/media/11111111-1111-4111-8111-111111111111',
        ['media.upload'],
      )
        .send({ unknownField: 'value' })
        .expect(400);
    });
  });

  describe('DELETE /api/v1/media/:id', () => {
    it('returns 403 without delete permission', async () => {
      await authenticatedRequest(
        'delete',
        '/api/v1/media/11111111-1111-4111-8111-111111111111',
        [],
      ).expect(403);
    });

    it('deletes media', async () => {
      mediaService.remove.mockResolvedValue({
        success: true,
      });

      await authenticatedRequest(
        'delete',
        '/api/v1/media/11111111-1111-4111-8111-111111111111',
        ['media.delete'],
      )
        .expect(200)
        .expect({ success: true });

      expect(mediaService.remove).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        'test-user-id',
      );
    });
  });
});
