import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { ContentService } from '../src/content/content.service';
import { SessionAuthGuard } from '../src/auth/guards/session-auth.guard';
import { PrismaService } from '../src/prisma/prisma.service';
import { CSRF_COOKIE_NAME } from '../src/auth/auth.constants';
import { generateCsrfToken } from '../src/auth/auth.utils';

describe('Content API (e2e)', () => {
  let app: INestApplication;

  const sessionId = 'test-session-id';
  const csrfSecret = 'test-csrf-secret-with-at-least-32-bytes';

  const contentService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    process.env.CSRF_SECRET = csrfSecret;

    const sessionGuard = {
      canActivate: (context: {
        switchToHttp: () => {
          getRequest: () => {
            headers: Record<string, string | undefined>;
            user?: unknown;
            session?: unknown;
          };
        };
      }) => {
        const req = context.switchToHttp().getRequest();

        if (req.headers['x-test-session'] !== 'active') {
          throw new UnauthorizedException();
        }

        const permissions = req.headers['x-test-permissions']?.split(',') ?? [];

        req.user = {
          id: 'test-user-id',
          email: 'test@example.com',
          displayName: 'Test User',
          roles: ['ADMIN'],
          permissions,
        };

        req.session = {
          id: sessionId,
          userId: 'test-user-id',
          expiresAt: new Date(Date.now() + 60_000),
        };

        return true;
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ContentService)
      .useValue(contentService)
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideGuard(SessionAuthGuard)
      .useValue(sessionGuard)
      .compile();

    app = moduleFixture.createNestApplication();

    app.setGlobalPrefix('api/v1');

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: false,
        },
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

  describe('GET /api/v1/content', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer()).get('/api/v1/content').expect(401);
    });

    it('returns 403 without content.read permission', async () => {
      await authenticatedRequest('get', '/api/v1/content').expect(403);

      expect(contentService.findAll).not.toHaveBeenCalled();
    });

    it('returns content list with content.read permission', async () => {
      const response = {
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      };

      contentService.findAll.mockResolvedValue(response);

      await authenticatedRequest('get', '/api/v1/content', ['content.read'])
        .expect(200)
        .expect(response);

      expect(contentService.findAll).toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/content', () => {
    const validDto = {
      type: 'ARTICLE',
      title: 'Test article',
      slug: 'test-article',
      body: {
        type: 'doc',
        content: [],
      },
    };

    it('returns 403 without a CSRF token', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/content')
        .set('x-test-session', 'active')
        .set('x-test-permissions', 'content.create')
        .send(validDto)
        .expect(403);

      expect(contentService.create).not.toHaveBeenCalled();
    });

    it('returns 400 for an invalid DTO', async () => {
      await authenticatedRequest('post', '/api/v1/content', ['content.create'])
        .send({
          ...validDto,
          unexpectedField: true,
        })
        .expect(400);

      expect(contentService.create).not.toHaveBeenCalled();
    });

    it('creates content with valid permission and CSRF token', async () => {
      const createdContent = {
        id: 'content-id',
        ...validDto,
      };

      contentService.create.mockResolvedValue(createdContent);

      await authenticatedRequest('post', '/api/v1/content', ['content.create'])
        .send(validDto)
        .expect(201)
        .expect(createdContent);

      expect(contentService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Test article',
          slug: 'test-article',
        }),
        'test-user-id',
      );
    });
  });

  describe('PATCH /api/v1/content/:id', () => {
    it('updates content with the required permission', async () => {
      const updatedContent = {
        id: 'content-id',
        title: 'Updated title',
      };

      contentService.update.mockResolvedValue(updatedContent);

      await authenticatedRequest(
        'patch',
        '/api/v1/content/11111111-1111-4111-8111-111111111111',
        ['content.update'],
      )
        .send({ title: 'Updated title' })
        .expect(200)
        .expect(updatedContent);

      expect(contentService.update).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        expect.objectContaining({
          title: 'Updated title',
        }),
        'test-user-id',
      );
    });
  });

  describe('DELETE /api/v1/content/:id', () => {
    it('deletes content with the required permission', async () => {
      contentService.remove.mockResolvedValue({
        success: true,
      });

      await authenticatedRequest(
        'delete',
        '/api/v1/content/11111111-1111-4111-8111-111111111111',
        ['content.delete'],
      )
        .expect(200)
        .expect({ success: true });

      expect(contentService.remove).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        'test-user-id',
      );
    });
  });
});
