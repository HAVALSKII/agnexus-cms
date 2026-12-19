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
    key: 'content.default_reading_speed',
    value: 200,
    isPublic: false,
  },
  {
    key: 'media.max_upload_size_mb',
    value: 10,
    isPublic: false,
  },
];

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

    for (const permissionKey of roleDefinition.permissions) {
      const permissionId = permissionRecords.get(permissionKey);

      if (!permissionId) {
        throw new Error(`Permission not found: ${permissionKey}`);
      }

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
  }

  // 3. Создаём системные настройки.
  for (const setting of systemSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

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
