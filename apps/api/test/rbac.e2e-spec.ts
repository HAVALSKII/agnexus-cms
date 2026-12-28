import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { AuthService } from '../src/auth/auth.service';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from '../src/auth/auth.constants';
import { generateCsrfToken } from '../src/auth/auth.utils';
import { PrismaService } from '../src/prisma/prisma.service';
import { RolesService } from '../src/roles/roles.service';
import { UsersService } from '../src/users/users.service';

type TestRole = 'EDITOR' | 'ADMIN' | 'SUPER_ADMIN';

const ROLE_PERMISSIONS: Record<TestRole, string[]> = {
  EDITOR: [
    'content.read',
    'content.create',
    'content.update',
    'media.read',
    'media.upload',
  ],
  ADMIN: [
    'content.read',
    'content.create',
    'content.update',
    'content.delete',
    'content.publish',
    'content.restore',
    'categories.manage',
    'tags.manage',
    'media.read',
    'media.upload',
    'media.delete',
    'users.read',
    'users.manage',
    'settings.read',
    'audit.read',
  ],
  SUPER_ADMIN: [
    'content.read',
    'content.create',
    'content.update',
    'content.delete',
    'content.publish',
    'content.restore',
    'categories.manage',
    'tags.manage',
    'media.read',
    'media.upload',
    'media.delete',
    'users.read',
    'users.manage',
    'roles.manage',
    'settings.read',
    'settings.manage',
    'audit.read',
  ],
};

const SESSION_ID = 'rbac-test-session';
const SESSION_TOKEN = 'rbac-test-token';
const CSRF_SECRET = 'rbac-e2e-test-secret-at-least-32-bytes';

const TEST_USER_ID = '00000000-0000-4000-8000-000000000001';
const TEST_ROLE_ID = '00000000-0000-4000-8000-000000000002';

describe('RBAC (e2e)', () => {
  let app: INestApplication;
  let currentRole: TestRole;
  let previousCsrfSecret: string | undefined;

  const usersServiceMock = {
    findAll: jest.fn().mockResolvedValue({
      items: [],
      pagination: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      },
    }),
    findOne: jest.fn(),
    create: jest.fn().mockResolvedValue({
      id: TEST_USER_ID,
      email: 'new-user@example.com',
      displayName: 'New User',
      isActive: true,
      roles: [],
    }),
    update: jest.fn(),
    updateRoles: jest.fn(),
    updateStatus: jest.fn(),
  };

  const rolesServiceMock = {
    findAll: jest.fn().mockResolvedValue([]),
    findPermissions: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    create: jest.fn().mockResolvedValue({
      id: TEST_ROLE_ID,
      name: 'Test Role',
      slug: 'TEST_ROLE',
    }),
    update: jest.fn(),
    updatePermissions: jest.fn(),
    remove: jest.fn(),
  };

  const authServiceMock = {
    validateSession: jest.fn(async (token: string) => {
      if (token !== SESSION_TOKEN) {
        return null;
      }

      return {
        session: {
          id: SESSION_ID,
          userId: TEST_USER_ID,
          expiresAt: new Date(Date.now() + 60_000),
        },
        user: {
          id: TEST_USER_ID,
          email: 'rbac-test@example.com',
          displayName: 'RBAC Test User',
          roles: [currentRole],
          permissions: ROLE_PERMISSIONS[currentRole],
        },
      };
    }),
  };

  beforeAll(async () => {
    previousCsrfSecret = process.env.CSRF_SECRET;
    process.env.CSRF_SECRET = CSRF_SECRET;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AuthService)
      .useValue(authServiceMock)
      .overrideProvider(UsersService)
      .useValue(usersServiceMock)
      .overrideProvider(RolesService)
      .useValue(rolesServiceMock)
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

    if (previousCsrfSecret === undefined) {
      delete process.env.CSRF_SECRET;
    } else {
      process.env.CSRF_SECRET = previousCsrfSecret;
    }
  });

  beforeEach(() => {
    currentRole = 'EDITOR';
    jest.clearAllMocks();
  });

  function authenticatedRequest() {
    const csrfToken = generateCsrfToken(SESSION_ID, CSRF_SECRET);

    return {
      cookie: [
        `${SESSION_COOKIE_NAME}=${SESSION_TOKEN}`,
        `${CSRF_COOKIE_NAME}=${csrfToken}`,
      ].join('; '),
      csrfToken,
    };
  }

  function get(path: string) {
    const auth = authenticatedRequest();

    return request(app.getHttpServer()).get(path).set('Cookie', auth.cookie);
  }

  function post(path: string, body: Record<string, unknown>) {
    const auth = authenticatedRequest();

    return request(app.getHttpServer())
      .post(path)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);
  }

  function patch(path: string, body: Record<string, unknown>) {
    const auth = authenticatedRequest();

    return request(app.getHttpServer())
      .patch(path)
      .set('Cookie', auth.cookie)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);
  }

  describe('EDITOR', () => {
    beforeEach(() => {
      currentRole = 'EDITOR';
    });

    it('denies access to the users list', async () => {
      await get('/api/v1/users').expect(403);

      expect(usersServiceMock.findAll).not.toHaveBeenCalled();
    });

    it('denies user creation', async () => {
      await post('/api/v1/users', {
        email: 'new-user@example.com',
        displayName: 'New User',
        password: 'StrongPassword123!',
      }).expect(403);

      expect(usersServiceMock.create).not.toHaveBeenCalled();
    });

    it('denies user role modification', async () => {
      await patch(`/api/v1/users/${TEST_USER_ID}/roles`, {
        roleIds: [TEST_ROLE_ID],
      }).expect(403);

      expect(usersServiceMock.updateRoles).not.toHaveBeenCalled();
    });

    it('denies access to the roles list', async () => {
      await get('/api/v1/roles').expect(403);

      expect(rolesServiceMock.findAll).not.toHaveBeenCalled();
    });

    it('denies role creation', async () => {
      await post('/api/v1/roles', {
        name: 'Test Role',
        slug: 'TEST_ROLE',
      }).expect(403);

      expect(rolesServiceMock.create).not.toHaveBeenCalled();
    });
  });

  describe('ADMIN', () => {
    beforeEach(() => {
      currentRole = 'ADMIN';
    });

    it('allows access to the users list', async () => {
      await get('/api/v1/users').expect(200);

      expect(usersServiceMock.findAll).toHaveBeenCalledTimes(1);
    });

    it('allows user creation', async () => {
      await post('/api/v1/users', {
        email: 'new-user@example.com',
        displayName: 'New User',
        password: 'StrongPassword123!',
      }).expect(201);

      expect(usersServiceMock.create).toHaveBeenCalledTimes(1);
    });

    it('denies access to the roles list', async () => {
      await get('/api/v1/roles').expect(403);

      expect(rolesServiceMock.findAll).not.toHaveBeenCalled();
    });

    it('denies role creation', async () => {
      await post('/api/v1/roles', {
        name: 'Test Role',
        slug: 'TEST_ROLE',
      }).expect(403);

      expect(rolesServiceMock.create).not.toHaveBeenCalled();
    });
  });

  describe('SUPER_ADMIN', () => {
    beforeEach(() => {
      currentRole = 'SUPER_ADMIN';
    });

    it('allows access to the roles list', async () => {
      await get('/api/v1/roles').expect(200);

      expect(rolesServiceMock.findAll).toHaveBeenCalledTimes(1);
    });

    it('allows role creation', async () => {
      await post('/api/v1/roles', {
        name: 'Test Role',
        slug: 'TEST_ROLE',
      }).expect(201);

      expect(rolesServiceMock.create).toHaveBeenCalledTimes(1);
    });

    it('allows access to the users list', async () => {
      await get('/api/v1/users').expect(200);

      expect(usersServiceMock.findAll).toHaveBeenCalledTimes(1);
    });
  });

  describe('Authentication and CSRF', () => {
    it('rejects requests without a session', async () => {
      await request(app.getHttpServer()).get('/api/v1/users').expect(401);
    });

    it('rejects requests with an invalid session', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Cookie', `${SESSION_COOKIE_NAME}=invalid-token`)
        .expect(401);
    });

    it('rejects write requests without a CSRF token', async () => {
      const auth = authenticatedRequest();

      await request(app.getHttpServer())
        .post('/api/v1/users')
        .set('Cookie', auth.cookie)
        .send({
          email: 'new-user@example.com',
          displayName: 'New User',
          password: 'StrongPassword123!',
        })
        .expect(403);
    });
  });
});
