import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { ContentService } from '../src/content/content.service';
import { ContentLifecycleService } from '../src/content/content-lifecycle.service';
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

  const contentLifecycleService = {
    submitReview: jest.fn(),
    returnToDraft: jest.fn(),
    publish: jest.fn(),
    unpublish: jest.fn(),
    archive: jest.fn(),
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
      .overrideProvider(ContentLifecycleService)
      .useValue(contentLifecycleService)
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
    it('passes categoryId filter to the service', async () => {
      const categoryId = '11111111-1111-4111-8111-111111111111';

      contentService.findAll.mockResolvedValue({
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      });

      await authenticatedRequest(
        'get',
        `/api/v1/content?categoryId=${categoryId}`,
        ['content.read'],
      ).expect(200);

      expect(contentService.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          categoryId,
        }),
      );
    });

    it('returns 400 for an invalid categoryId filter', async () => {
      await authenticatedRequest(
        'get',
        '/api/v1/content?categoryId=invalid-id',
        ['content.read'],
      ).expect(400);

      expect(contentService.findAll).not.toHaveBeenCalled();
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
    it('passes null categoryId when clearing content category', async () => {
      const contentId = '11111111-1111-4111-8111-111111111111';

      contentService.update.mockResolvedValue({
        id: contentId,
        categoryId: null,
      });

      await authenticatedRequest('patch', `/api/v1/content/${contentId}`, [
        'content.update',
      ])
        .send({ categoryId: null })
        .expect(200);

      expect(contentService.update).toHaveBeenCalledWith(
        contentId,
        expect.objectContaining({
          categoryId: null,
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
    it('denies content deletion without content.delete permission', async () => {
      const contentId = '11111111-1111-4111-8111-111111111111';

      await authenticatedRequest('delete', `/api/v1/content/${contentId}`, [
        'content.read',
      ]).expect(403);

      expect(contentService.remove).not.toHaveBeenCalled();
    });

    it('requires CSRF token for content deletion', async () => {
      const contentId = '11111111-1111-4111-8111-111111111111';

      await request(app.getHttpServer())
        .delete(`/api/v1/content/${contentId}`)
        .set('x-test-session', 'active')
        .set('x-test-permissions', 'content.delete')
        .expect(403);

      expect(contentService.remove).not.toHaveBeenCalled();
    });
  });
  describe('Content lifecycle endpoints', () => {
    const contentId = '11111111-1111-4111-8111-111111111111';
    const basePath = `/api/v1/content/${contentId}`;

    it('allows editor to submit content for review', async () => {
      const result = {
        id: contentId,
        status: 'REVIEW',
      };

      contentLifecycleService.submitReview.mockResolvedValue(result);

      await authenticatedRequest('post', `${basePath}/submit-review`, [
        'content.update',
      ])
        .expect(201)
        .expect(result);

      expect(contentLifecycleService.submitReview).toHaveBeenCalledWith(
        contentId,
        'test-user-id',
      );
    });

    it('denies review submission without content.update permission', async () => {
      await authenticatedRequest('post', `${basePath}/submit-review`).expect(
        403,
      );

      expect(contentLifecycleService.submitReview).not.toHaveBeenCalled();
    });

    it('allows editor to return content to draft', async () => {
      const result = {
        id: contentId,
        status: 'DRAFT',
      };

      contentLifecycleService.returnToDraft.mockResolvedValue(result);

      await authenticatedRequest('post', `${basePath}/return-to-draft`, [
        'content.update',
      ])
        .expect(201)
        .expect(result);

      expect(contentLifecycleService.returnToDraft).toHaveBeenCalledWith(
        contentId,
        'test-user-id',
      );
    });

    it('denies editor from publishing content', async () => {
      await authenticatedRequest('post', `${basePath}/publish`, [
        'content.update',
      ]).expect(403);

      expect(contentLifecycleService.publish).not.toHaveBeenCalled();
    });

    it('allows administrator to publish content', async () => {
      const result = {
        id: contentId,
        status: 'PUBLISHED',
      };

      contentLifecycleService.publish.mockResolvedValue(result);

      await authenticatedRequest('post', `${basePath}/publish`, [
        'content.publish',
      ])
        .expect(201)
        .expect(result);

      expect(contentLifecycleService.publish).toHaveBeenCalledWith(
        contentId,
        'test-user-id',
      );
    });

    it('allows administrator to unpublish content', async () => {
      const result = {
        id: contentId,
        status: 'DRAFT',
      };

      contentLifecycleService.unpublish.mockResolvedValue(result);

      await authenticatedRequest('post', `${basePath}/unpublish`, [
        'content.publish',
      ])
        .expect(201)
        .expect(result);

      expect(contentLifecycleService.unpublish).toHaveBeenCalledWith(
        contentId,
        'test-user-id',
      );
    });

    it('allows administrator to archive content', async () => {
      const result = {
        id: contentId,
        status: 'ARCHIVED',
      };

      contentLifecycleService.archive.mockResolvedValue(result);

      await authenticatedRequest('post', `${basePath}/archive`, [
        'content.publish',
      ])
        .expect(201)
        .expect(result);

      expect(contentLifecycleService.archive).toHaveBeenCalledWith(
        contentId,
        'test-user-id',
      );
    });

    it('requires CSRF token for lifecycle mutations', async () => {
      await request(app.getHttpServer())
        .post(`${basePath}/publish`)
        .set('x-test-session', 'active')
        .set('x-test-permissions', 'content.publish')
        .expect(403);

      expect(contentLifecycleService.publish).not.toHaveBeenCalled();
    });
  });
});
