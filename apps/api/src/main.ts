import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { config } from 'dotenv';
import { resolve } from 'node:path';

import { AppModule } from './app.module';

const envPath = resolve(process.cwd(), '../../.env');

const envResult = config({
  path: envPath,
});
console.log('ENV DEBUG:', {
  cwd: process.cwd(),
  dirname: __dirname,
  envPath: resolve(process.cwd(), '../../.env'),
  adminOrigin: process.env.ADMIN_ORIGIN,
});

async function bootstrap(): Promise<void> {
  const adminOrigin = process.env.ADMIN_ORIGIN;

  if (!adminOrigin) {
    throw new Error('ADMIN_ORIGIN is not configured');
  }

  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  app.enableCors({
    origin: adminOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  });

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

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
