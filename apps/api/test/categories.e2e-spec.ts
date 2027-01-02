import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { CategoriesService } from '../src/categories/categories.service';
import { SessionAuthGuard } from '../src/auth/guards/session-auth.guard';
import { CSRF_COOKIE_NAME } from '../src/auth/auth.constants';
import { generateCsrfToken } from '../src/auth/auth.utils';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Categories API (e2e)', () => {
  let app: INestApplication;

  const sessionId = 'test-session-id';
  const csrfSecret = 'test-csrf-secret-with-at-least-32-bytes';

  const categoriesService = {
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
      .overrideProvider(CategoriesService)
      .useValue(categoriesService)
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

  describe('GET /api/v1/categories', () => {
    it('returns 401 without a session', async () => {
      await request(app.getHttpServer()).get('/api/v1/categories').expect(401);
    });

    it('returns 403 without categories.read permission', async () => {
      await authenticatedRequest('get', '/api/v1/categories').expect(403);

      expect(categoriesService.findAll).not.toHaveBeenCalled();
    });

    it('allows reading categories with categories.read only', async () => {
      const categories = [
        {
          id: 'category-id',
          name: 'Technology',
          slug: 'technology',
          contentType: 'ARTICLE',
        },
      ];

      categoriesService.findAll.mockResolvedValue(categories);

      await authenticatedRequest('get', '/api/v1/categories', [
        'categories.read',
      ])
        .expect(200)
        .expect(categories);

      expect(categoriesService.findAll).toHaveBeenCalledWith(undefined);
    });

    it('returns categories with required permission', async () => {
      const categories = [
        {
          id: 'category-id',
          name: 'Technology',
          slug: 'technology',
          contentType: 'ARTICLE',
        },
      ];

      categoriesService.findAll.mockResolvedValue(categories);

      await authenticatedRequest('get', '/api/v1/categories', [
        'categories.read',
      ])
        .expect(200)
        .expect(categories);

      expect(categoriesService.findAll).toHaveBeenCalledWith(undefined);
    });

    it('passes contentType query parameter to service', async () => {
      categoriesService.findAll.mockResolvedValue([]);

      await authenticatedRequest(
        'get',
        '/api/v1/categories?contentType=ARTICLE',
        ['categories.read'],
      ).expect(200);

      expect(categoriesService.findAll).toHaveBeenCalledWith('ARTICLE');
    });

    it('returns 400 for an invalid contentType', async () => {
      await authenticatedRequest(
        'get',
        '/api/v1/categories?contentType=INVALID',
        ['categories.read'],
      ).expect(400);

      expect(categoriesService.findAll).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/categories/:id', () => {
    it('returns a category by ID', async () => {
      const category = {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Technology',
      };

      categoriesService.findOne.mockResolvedValue(category);

      await authenticatedRequest('get', `/api/v1/categories/${category.id}`, [
        'categories.read',
      ])
        .expect(200)
        .expect(category);

      expect(categoriesService.findOne).toHaveBeenCalledWith(category.id);
    });

    it('returns 400 for an invalid category ID', async () => {
      await authenticatedRequest('get', '/api/v1/categories/invalid-id', [
        'categories.read',
      ]).expect(400);

      expect(categoriesService.findOne).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/categories', () => {
    const validDto = {
      name: 'Technology',
      slug: 'technology',
      contentType: 'ARTICLE',
      description: 'Technology articles',
    };

    it('returns 403 without a CSRF token', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/categories')
        .set('x-test-session', 'active')
        .set('x-test-permissions', 'categories.manage')
        .send(validDto)
        .expect(403);

      expect(categoriesService.create).not.toHaveBeenCalled();
    });

    it('returns 403 without required permission', async () => {
      await authenticatedRequest('post', '/api/v1/categories')
        .send(validDto)
        .expect(403);

      expect(categoriesService.create).not.toHaveBeenCalled();
    });

    it('returns 400 for an invalid DTO', async () => {
      await authenticatedRequest('post', '/api/v1/categories', [
        'categories.manage',
      ])
        .send({
          ...validDto,
          unexpectedField: true,
        })
        .expect(400);

      expect(categoriesService.create).not.toHaveBeenCalled();
    });

    it('creates a category with valid permission and CSRF token', async () => {
      const createdCategory = {
        id: 'category-id',
        ...validDto,
      };

      categoriesService.create.mockResolvedValue(createdCategory);

      await authenticatedRequest('post', '/api/v1/categories', [
        'categories.manage',
      ])
        .send(validDto)
        .expect(201)
        .expect(createdCategory);

      expect(categoriesService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Technology',
          slug: 'technology',
        }),
        'test-user-id',
      );
    });
  });

  describe('PATCH /api/v1/categories/:id', () => {
    it('updates a category with required permission', async () => {
      const id = '11111111-1111-4111-8111-111111111111';

      const updatedCategory = {
        id,
        name: 'Updated category',
      };

      categoriesService.update.mockResolvedValue(updatedCategory);

      await authenticatedRequest('patch', `/api/v1/categories/${id}`, [
        'categories.manage',
      ])
        .send({ name: 'Updated category' })
        .expect(200)
        .expect(updatedCategory);

      expect(categoriesService.update).toHaveBeenCalledWith(
        id,
        expect.objectContaining({
          name: 'Updated category',
        }),
        'test-user-id',
      );
    });

    it('returns 400 for an invalid DTO', async () => {
      const id = '11111111-1111-4111-8111-111111111111';

      await authenticatedRequest('patch', `/api/v1/categories/${id}`, [
        'categories.manage',
      ])
        .send({ unexpectedField: true })
        .expect(400);

      expect(categoriesService.update).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/v1/categories/:id', () => {
    it('deletes a category with required permission', async () => {
      const id = '11111111-1111-4111-8111-111111111111';

      categoriesService.remove.mockResolvedValue({
        success: true,
      });

      await authenticatedRequest('delete', `/api/v1/categories/${id}`, [
        'categories.manage',
      ])
        .expect(200)
        .expect({ success: true });

      expect(categoriesService.remove).toHaveBeenCalledWith(id, 'test-user-id');
    });

    it('returns 403 without required permission', async () => {
      const id = '11111111-1111-4111-8111-111111111111';

      await authenticatedRequest('delete', `/api/v1/categories/${id}`).expect(
        403,
      );

      expect(categoriesService.remove).not.toHaveBeenCalled();
    });
  });
});
