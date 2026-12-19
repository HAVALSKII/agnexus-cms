import 'dotenv/config';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import argon2 from 'argon2';
import { confirm, input, password } from '@inquirer/prompts';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';

// Загружаем .env из корня проекта.
config({
  path: resolve(process.cwd(), '.env'),
});

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  console.log('\nAG NEXUS CMS — создание первого администратора\n');

  // 1. Email.
  const email = (
    await input({
      message: 'Email администратора:',
      validate(value) {
        const normalized = value.trim().toLowerCase();

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
          ? true
          : 'Введите корректный email';
      },
    })
  )
    .trim()
    .toLowerCase();

  // 2. Имя.
  const displayName = await input({
    message: 'Имя администратора:',
    validate(value) {
      return value.trim().length >= 2
        ? true
        : 'Имя должно содержать минимум 2 символа';
    },
  });

  // 3. Проверяем существование пользователя.
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new Error('Пользователь с таким email уже существует');
  }

  // 4. Вводим пароль.
  const adminPassword = await password({
    message: 'Пароль (минимум 12 символов):',
    mask: '*',
    validate(value) {
      return value.length >= 12
        ? true
        : 'Пароль должен содержать минимум 12 символов';
    },
  });

  // 5. Подтверждаем пароль.
  const passwordConfirmation = await password({
    message: 'Повторите пароль:',
    mask: '*',
  });

  if (adminPassword !== passwordConfirmation) {
    throw new Error('Пароли не совпадают');
  }

  // 6. Подтверждаем создание.
  const approved = await confirm({
    message: `Создать SUPER_ADMIN для ${email}?`,
    default: false,
  });

  if (!approved) {
    console.log('Создание администратора отменено.');
    return;
  }

  // 7. Хешируем пароль через Argon2id.
  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  // 8. Создаём администратора транзакционно.
  await prisma.$transaction(
    async (tx) => {
      const superAdminRole = await tx.role.findUnique({
        where: { slug: 'SUPER_ADMIN' },
        select: { id: true },
      });

      if (!superAdminRole) {
        throw new Error(
          'Роль SUPER_ADMIN не найдена. Сначала выполни npm run db:seed',
        );
      }

      // Защита от повторного bootstrap.
      const existingSuperAdmins = await tx.userRole.count({
        where: {
          roleId: superAdminRole.id,
        },
      });

      if (existingSuperAdmins > 0) {
        throw new Error(
          'SUPER_ADMIN уже существует. Первичная инициализация завершена.',
        );
      }

      const user = await tx.user.create({
        data: {
          email,
          displayName: displayName.trim(),
          passwordHash,
          isActive: true,
        },
      });

      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: superAdminRole.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'admin.bootstrap.created',
          entityType: 'user',
          entityId: user.id,
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );

  console.log(`\nАдминистратор ${email} успешно создан.`);
  console.log('Пароль сохранён только в виде Argon2id-хеша.');
}

main()
  .catch((error: unknown) => {
    if (error instanceof Error) {
      console.error(`\nОшибка: ${error.message}`);
    } else {
      console.error('\nНеизвестная ошибка при создании администратора.');
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
