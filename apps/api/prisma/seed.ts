import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const permissions = [
  { key: 'content.read', description: 'Просмотр контента' },
  { key: 'content.create', description: 'Создание контента' },
  { key: 'content.update', description: 'Редактирование контента' },
  { key: 'content.delete', description: 'Удаление контента' },
  { key: 'content.publish', description: 'Публикация и снятие с публикации' },
  { key: 'content.restore', description: 'Восстановление версий контента' },

  { key: 'categories.read', description: 'Просмотр категорий' },
  { key: 'categories.manage', description: 'Управление категориями' },
  { key: 'tags.manage', description: 'Управление тегами' },
  { key: 'media.read', description: 'Просмотр медиафайлов' },
  { key: 'media.upload', description: 'Загрузка медиафайлов' },
  { key: 'media.delete', description: 'Удаление медиафайлов' },

  { key: 'users.read', description: 'Просмотр пользователей' },
  { key: 'users.manage', description: 'Управление пользователями' },
  { key: 'roles.manage', description: 'Управление ролями и разрешениями' },
  { key: 'settings.read', description: 'Просмотр системных настроек' },
  { key: 'settings.manage', description: 'Изменение системных настроек' },
  { key: 'audit.read', description: 'Просмотр журнала аудита' },
];

const roleDefinitions = [
  {
    name: 'Super Administrator',
    slug: 'SUPER_ADMIN',
    description: 'Полный доступ ко всем возможностям CMS',
    permissions: permissions.map((permission) => permission.key),
  },
  {
    name: 'Administrator',
    slug: 'ADMIN',
    description: 'Управление CMS без управления системными ролями',
    permissions: [
      'content.read',
      'content.create',
      'content.update',
      'content.delete',
      'content.publish',
      'content.restore',
      'categories.read',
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
  },
  {
    name: 'Editor',
    slug: 'EDITOR',
    description: 'Создание и редактирование материалов',
    permissions: [
      'content.read',
      'content.create',
      'content.update',
      'categories.read',
      'media.read',
      'media.upload',
    ],
  },
];

const systemSettings = [
  {
    key: 'site.name',
    value: 'AG NEXUS',
    isPublic: true,
  },
  {
    key: 'site.default_locale',
    value: 'ru',
    isPublic: true,
  },
  {
    key: 'media.max_upload_size_mb',
    value: 10,
    isPublic: false,
  },
];

const demoContent = [
  {
    type: 'ARTICLE',
    status: 'DRAFT',
    slug: 'demo-agnexus-nuxt-4-architecture',
    title: 'Архитектура проекта на Nuxt 4: практическое руководство',
    excerpt: 'Разбираем структуру современного проекта на Nuxt 4.',
    categorySlug: 'demo-agnexus-articles',
    readingTime: 8,
    articleDetails: {
      contentGoal: 'Обучение разработчиков',
      targetAudience: 'Frontend-разработчики',
      keyTakeaway: 'Продуманная архитектура упрощает развитие проекта',
    },
  },
  {
    type: 'ARTICLE',
    status: 'DRAFT',
    slug: 'demo-agnexus-typescript-basics',
    title: 'TypeScript в веб-разработке: с чего начать',
    excerpt: 'Основные возможности TypeScript и их применение.',
    categorySlug: 'demo-agnexus-articles',
    readingTime: 6,
    articleDetails: {
      contentGoal: 'Обучающий материал',
      targetAudience: 'Начинающие разработчики',
      keyTakeaway: 'Статическая типизация помогает находить ошибки раньше',
    },
  },
  {
    type: 'ARTICLE',
    status: 'REVIEW',
    slug: 'demo-agnexus-rest-api',
    title: 'Проектирование REST API для веб-приложения',
    excerpt: 'Основные принципы проектирования REST API.',
    categorySlug: 'demo-agnexus-articles',
    readingTime: 10,
    articleDetails: {
      contentGoal: 'Экспертная статья',
      targetAudience: 'Backend-разработчики',
      keyTakeaway: 'Контракт API должен быть понятным и стабильным',
    },
  },
  {
    type: 'ARTICLE',
    status: 'PUBLISHED',
    slug: 'demo-agnexus-docker-basics',
    title: 'Docker для веб-разработчика: основы контейнеризации',
    excerpt: 'Знакомство с контейнерами и Docker Compose.',
    categorySlug: 'demo-agnexus-articles',
    readingTime: 7,
    articleDetails: {
      contentGoal: 'Обучающий материал',
      targetAudience: 'Разработчики и DevOps-инженеры',
      keyTakeaway: 'Контейнеризация делает окружение воспроизводимым',
    },
  },
  {
    type: 'ARTICLE',
    status: 'PUBLISHED',
    slug: 'demo-agnexus-postgresql',
    title: 'PostgreSQL: организация данных веб-приложения',
    excerpt: 'Основы проектирования реляционной базы данных.',
    categorySlug: 'demo-agnexus-articles',
    readingTime: 9,
    articleDetails: {
      contentGoal: 'Экспертная статья',
      targetAudience: 'Backend-разработчики',
      keyTakeaway: 'Хорошая модель данных снижает сложность приложения',
    },
  },
  {
    type: 'NEWS',
    status: 'DRAFT',
    slug: 'demo-agnexus-news-ai-tools',
    title: 'Демонстрационная новость: инструменты разработки',
    excerpt: 'Пример новостного материала в статусе черновика.',
    categorySlug: 'demo-agnexus-news',
    newsDetails: {
      sourceSummary: 'Демонстрационный источник для проверки CMS.',
      practicalImpact: 'Позволяет проверить отображение новостей.',
    },
  },
  {
    type: 'NEWS',
    status: 'DRAFT',
    slug: 'demo-agnexus-news-web-platforms',
    title: 'Демонстрационная новость: развитие веб-платформ',
    excerpt: 'Пример новости, ожидающей редакционной обработки.',
    categorySlug: 'demo-agnexus-news',
    newsDetails: {
      sourceSummary: 'Тестовое описание источника.',
      practicalImpact: 'Проверка работы черновиков новостей.',
    },
  },
  {
    type: 'NEWS',
    status: 'REVIEW',
    slug: 'demo-agnexus-news-security',
    title: 'Демонстрационная новость: безопасность приложений',
    excerpt: 'Пример новости, отправленной на проверку.',
    categorySlug: 'demo-agnexus-news',
    newsDetails: {
      sourceSummary: 'Демонстрационная сводка события.',
      practicalImpact: 'Проверка статуса REVIEW для новостей.',
    },
  },
  {
    type: 'NEWS',
    status: 'PUBLISHED',
    slug: 'demo-agnexus-news-frameworks',
    title: 'Демонстрационная новость: обновления фреймворков',
    excerpt: 'Пример опубликованного новостного материала.',
    categorySlug: 'demo-agnexus-news',
    newsDetails: {
      sourceSummary: 'Тестовая сводка опубликованной новости.',
      practicalImpact: 'Проверка отображения опубликованных новостей.',
    },
  },
  {
    type: 'NEWS',
    status: 'ARCHIVED',
    slug: 'demo-agnexus-news-archive',
    title: 'Демонстрационная новость: архивный материал',
    excerpt: 'Пример новости в архиве.',
    categorySlug: 'demo-agnexus-news',
    newsDetails: {
      sourceSummary: 'Тестовый архивный материал.',
      practicalImpact: 'Проверка фильтрации архивных записей.',
    },
  },
] as const;

async function seedDemoContent(): Promise<void> {
  console.log('Creating demonstration content...');

  const author = await prisma.user.findUnique({
    where: { email: 'ag-studioweb@yandex.ru' },
    select: { id: true },
  });

  if (!author) {
    throw new Error('Demo content author ag-studioweb@yandex.ru was not found');
  }

  const articleCategory = await prisma.category.upsert({
    where: {
      contentType_slug: {
        contentType: 'ARTICLE',
        slug: 'demo-agnexus-articles',
      },
    },
    update: {},
    create: {
      name: 'Демонстрационные статьи',
      slug: 'demo-agnexus-articles',
      contentType: 'ARTICLE',
      description: 'Категория для демонстрационных материалов AG NEXUS',
    },
  });

  const newsCategory = await prisma.category.upsert({
    where: {
      contentType_slug: {
        contentType: 'NEWS',
        slug: 'demo-agnexus-news',
      },
    },
    update: {},
    create: {
      name: 'Демонстрационные новости',
      slug: 'demo-agnexus-news',
      contentType: 'NEWS',
      description: 'Категория для демонстрационных новостей AG NEXUS',
    },
  });

  const categories = {
    'demo-agnexus-articles': articleCategory.id,
    'demo-agnexus-news': newsCategory.id,
  };

  let created = 0;
  let skipped = 0;

  for (const item of demoContent) {
    const existing = await prisma.content.findFirst({
      where: { slug: item.slug },
      select: { id: true },
    });

    if (existing) {
      skipped++;
      continue;
    }

    const publishedAt =
      item.status === 'PUBLISHED' ? new Date('2026-12-10T10:00:00.000Z') : null;

    const content = await prisma.content.create({
      data: {
        type: item.type,
        status: item.status,
        slug: item.slug,
        title: item.title,
        excerpt: item.excerpt,
        body: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: item.excerpt,
                },
              ],
            },
          ],
        },
        authorId: author.id,
        categoryId: categories[item.categorySlug],
        readingTime: 'readingTime' in item ? item.readingTime : null,
        publishedAt,
        ...(item.type === 'ARTICLE' && {
          articleDetails: {
            create: item.articleDetails,
          },
        }),
        ...(item.type === 'NEWS' && {
          newsDetails: {
            create: item.newsDetails,
          },
        }),
      },
    });

    console.log(`Created: ${content.slug}`);
    created++;
  }

  console.log(
    `Demo content completed. Created: ${created}, skipped: ${skipped}.`,
  );
}

async function main(): Promise<void> {
  console.log('Starting AG NEXUS CMS seed...');

  // 1. Создаём разрешения.
  const permissionRecords = new Map<string, string>();

  for (const permission of permissions) {
    const record = await prisma.permission.upsert({
      where: { key: permission.key },
      update: {
        description: permission.description,
      },
      create: permission,
    });

    permissionRecords.set(record.key, record.id);
  }

  // 2. Создаём роли и назначаем разрешения.
  for (const roleDefinition of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { slug: roleDefinition.slug },
      update: {
        name: roleDefinition.name,
        description: roleDefinition.description,
      },
      create: {
        name: roleDefinition.name,
        slug: roleDefinition.slug,
        description: roleDefinition.description,
      },
    });

    const desiredPermissionIds: string[] = [];

    for (const permissionKey of roleDefinition.permissions) {
      const permissionId = permissionRecords.get(permissionKey);

      if (!permissionId) {
        throw new Error(`Permission not found: ${permissionKey}`);
      }

      desiredPermissionIds.push(permissionId);

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }

    // Синхронизируем только назначения текущей системной роли.
    // Пользовательские роли этим запросом не затрагиваются.
    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        permissionId: {
          notIn: desiredPermissionIds,
        },
      },
    });
  }

  // 3. Создаём системные настройки.
  for (const setting of systemSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  // 4. Создаём демонстрационные материалы.
  await seedDemoContent();

  console.log('AG NEXUS CMS seed completed successfully.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
