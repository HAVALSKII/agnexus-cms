import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { TagsService } from '../src/tags/tags.service';
import { SessionAuthGuard } from '../src/auth/guards/session-auth.guard';
import { CSRF_COOKIE_NAME } from '../src/auth/auth.constants';
import { generateCsrfToken } from '../src/auth/auth.utils';
import { PrismaService } from '../src/prisma/prisma.service';

const sessionId = 'test-session-id';
const csrfSecret = 'test-csrf-secret-with-at-least-32-bytes';

const tagId = '11111111-1111-4111-8111-111111111111';
const contentId = '22222222-2222-4222-8222-222222222222';

describe('TagsController (e2e)', () => {
  let app: INestApplication;

  const tagsService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findContentByTag: jest.fn(),
    setContentTags: jest.fn(),
  };

  beforeAll(async () => {
    process.env.CSRF_SECRET = csrfSecret;

    const sessionGuard = {
      canActivate: (context) => {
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
      .overrideProvider(TagsService)
      .useValue(tagsService)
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
    method: 'get' | 'post' | 'patch' | 'delete' | 'put',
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

  describe('GET /api/v1/tags', () => {
    it('returns 401 without session', async () => {
      await request(app.getHttpServer()).get('/api/v1/tags').expect(401);
    });

    it('returns 403 without permission', async () => {
      await authenticatedRequest('get', '/api/v1/tags', []).expect(403);
    });

    it('returns tags list', async () => {
      const result = {
        data: [
          {
            id: tagId,
            name: 'JavaScript',
            slug: 'javascript',
            _count: {
              content: 2,
            },
          },
        ],
        meta: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };

      tagsService.findAll.mockResolvedValue(result);

      const response = await authenticatedRequest('get', '/api/v1/tags', [
        'tags.manage',
      ]).expect(200);

      expect(response.body).toEqual(result);
      expect(tagsService.findAll).toHaveBeenCalled();
    });

    it('returns 400 for invalid query', async () => {
      await authenticatedRequest('get', '/api/v1/tags', ['tags.manage'])
        .query({ unknown: 'value' })
        .expect(400);
    });
  });

  describe('GET /api/v1/tags/:id', () => {
    it('returns a tag', async () => {
      const tag = {
        id: tagId,
        name: 'JavaScript',
        slug: 'javascript',
        _count: {
          content: 2,
        },
      };

      tagsService.findOne.mockResolvedValue(tag);

      const response = await authenticatedRequest(
        'get',
        `/api/v1/tags/${tagId}`,
        ['tags.manage'],
      ).expect(200);

      expect(response.body).toEqual(tag);
      expect(tagsService.findOne).toHaveBeenCalledWith(tagId);
    });
  });

  describe('POST /api/v1/tags', () => {
    it('returns 403 without CSRF token', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/tags')
        .set('x-test-session', 'active')
        .set('x-test-permissions', 'tags.manage')
        .send({
          name: 'JavaScript',
          slug: 'javascript',
        })
        .expect(403);
    });

    it('returns 400 for invalid DTO', async () => {
      await authenticatedRequest('post', '/api/v1/tags', ['tags.manage'])
        .send({
          name: '',
          slug: 'javascript',
          unknown: true,
        })
        .expect(400);
    });

    it('creates a tag', async () => {
      const tag = {
        id: tagId,
        name: 'JavaScript',
        slug: 'javascript',
      };

      tagsService.create.mockResolvedValue(tag);

      const response = await authenticatedRequest('post', '/api/v1/tags', [
        'tags.manage',
      ])
        .send({
          name: 'JavaScript',
          slug: 'javascript',
        })
        .expect(201);

      expect(response.body).toEqual(tag);
      expect(tagsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'JavaScript',
          slug: 'javascript',
        }),
        'test-user-id',
      );
    });
  });

  describe('PATCH /api/v1/tags/:id', () => {
    it('updates a tag', async () => {
      const tag = {
        id: tagId,
        name: 'JS',
        slug: 'js',
      };

      tagsService.update.mockResolvedValue(tag);

      const response = await authenticatedRequest(
        'patch',
        `/api/v1/tags/${tagId}`,
        ['tags.manage'],
      )
        .send({
          name: 'JS',
        })
        .expect(200);

      expect(response.body).toEqual(tag);
      expect(tagsService.update).toHaveBeenCalledWith(
        tagId,
        expect.objectContaining({
          name: 'JS',
        }),
        'test-user-id',
      );
    });

    it('returns 400 for invalid DTO', async () => {
      await authenticatedRequest('patch', `/api/v1/tags/${tagId}`, [
        'tags.manage',
      ])
        .send({
          unknown: true,
        })
        .expect(400);
    });
  });

  describe('DELETE /api/v1/tags/:id', () => {
    it('deletes a tag', async () => {
      tagsService.remove.mockResolvedValue({
        success: true,
      });

      const response = await authenticatedRequest(
        'delete',
        `/api/v1/tags/${tagId}`,
        ['tags.manage'],
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
      });

      expect(tagsService.remove).toHaveBeenCalledWith(tagId, 'test-user-id');
    });
  });

  describe('GET /api/v1/tags/:id/content', () => {
    it('returns content associated with a tag', async () => {
      const result = {
        data: [
          {
            id: contentId,
            title: 'JavaScript basics',
            slug: 'javascript-basics',
          },
        ],
        meta: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };

      tagsService.findContentByTag.mockResolvedValue(result);

      const response = await authenticatedRequest(
        'get',
        `/api/v1/tags/${tagId}/content`,
        ['content.read'],
      ).expect(200);

      expect(response.body).toEqual(result);
      expect(tagsService.findContentByTag).toHaveBeenCalledWith(
        tagId,
        expect.any(Object),
      );
    });
  });

  describe('PUT /api/v1/content/:id/tags', () => {
    it('replaces content tags', async () => {
      const result = {
        contentId,
        tags: [
          {
            id: tagId,
            name: 'JavaScript',
            slug: 'javascript',
          },
        ],
      };

      tagsService.setContentTags.mockResolvedValue(result);

      const response = await authenticatedRequest(
        'put',
        `/api/v1/content/${contentId}/tags`,
        ['content.update'],
      )
        .send({
          tagIds: [tagId],
        })
        .expect(200);

      expect(response.body).toEqual(result);
      expect(tagsService.setContentTags).toHaveBeenCalledWith(
        contentId,
        expect.objectContaining({
          tagIds: [tagId],
        }),
        'test-user-id',
      );
    });

    it('returns 400 for invalid DTO', async () => {
      await authenticatedRequest('put', `/api/v1/content/${contentId}/tags`, [
        'content.update',
      ])
        .send({
          tagIds: 'invalid',
        })
        .expect(400);
    });
  });
});
