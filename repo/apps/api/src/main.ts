import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { Request, Response } from 'express';
import { AppModule } from './app.module';

async function createApp() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const config = app.get(ConfigService);

  // Raise limit to accommodate base64-encoded logo + signature images
  app.use(require('express').json({ limit: '5mb' }));
  app.use(require('express').urlencoded({ extended: true, limit: '5mb' }));
  app.use(cookieParser());
  app.enableCors({ origin: config.get<string>('webOrigin'), credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api');
  await app.init();

  return app;
}

const appPromise = createApp();

export default async function handler(req: Request, res: Response) {
  const app = await appPromise;
  return app.getHttpAdapter().getInstance()(req, res);
}

if (require.main === module) {
  void appPromise.then((app) =>
    app.listen(app.get(ConfigService).get<number>('port') ?? 3001),
  );
}
