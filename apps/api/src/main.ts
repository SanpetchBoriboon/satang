import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { APP_NAME } from '@expense-planner/shared';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import MongoStore = require('connect-mongo');
import session = require('express-session');
import type { Request, Response, NextFunction } from 'express';
import type { Connection } from 'mongoose';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const production = config.get('NODE_ENV') === 'production';
  const secret = config.get<string>('SESSION_SECRET');
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters');
  const origins = (production ? config.getOrThrow<string>('CORS_ORIGIN') : config.get<string>('CORS_ORIGIN', 'http://localhost:3000')).split(',').map((origin) => origin.trim());

  if (production) {
    // Only the web app can reach this private API, and visitors always reach the web app over HTTPS.
    // The proxies in between rewrite the forwarding headers, so restore what the web app reported.
    app.set('trust proxy', 1);
    app.use((req: Request, _res: Response, next: NextFunction) => {
      const client = req.headers['x-client-ip'];
      if (typeof client === 'string') req.headers['x-forwarded-for'] = client;
      else delete req.headers['x-forwarded-for'];
      req.headers['x-forwarded-proto'] = 'https';
      next();
    });
  }

  app.use(['/auth', '/finance'], (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && (!req.headers.origin || !origins.includes(req.headers.origin))) {
      res.status(403).json({ message: 'Invalid origin' });
      return;
    }
    next();
  });
  const connection = app.get<Connection>(getConnectionToken());
  app.use(session({
    name: 'satang.sid',
    secret,
    resave: false,
    saveUninitialized: false,
    // Every authenticated request restarts the 7-day lifetime (cookie and stored session).
    rolling: true,
    store: MongoStore.create({ client: connection.getClient(), ttl: 7 * 24 * 60 * 60 }),
    cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 7 * 24 * 60 * 60 * 1000 },
  }));
  app.use('/finance/import', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && !req.session.userId) {
      res.status(401).json({ message: 'Unauthorized', statusCode: 401 });
      return;
    }
    next();
  });
  app.useBodyParser('json', {
    limit: '5mb',
    type: (req) => req.method === 'POST' && /^\/finance\/import(?:\/|\?|$)/.test(req.url ?? '') &&
      /^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? ''),
  });
  // Registering a custom JSON parser suppresses Nest's automatic default parser.
  app.useBodyParser('json');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  app.enableCors({
    origin: origins,
    credentials: true,
  });

  const port = config.get<number>('API_PORT', 3001);
  await app.listen(port);
  console.log(`${APP_NAME} API listening on http://localhost:${port}`);
}

void bootstrap();
