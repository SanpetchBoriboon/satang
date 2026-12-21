import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { APP_NAME } from '@expense-planner/shared';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:3000').split(','),
    credentials: true,
  });

  const port = config.get<number>('API_PORT', 3001);
  await app.listen(port);
  console.log(`${APP_NAME} API listening on http://localhost:${port}`);
}

void bootstrap();
