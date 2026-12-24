import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { FinanceModule } from './finance/finance.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // production ต้องระบุ Atlas เอง ไม่ fallback ไปฐานในเครื่อง
        uri: config.get('NODE_ENV') === 'production'
          ? config.getOrThrow<string>('MONGODB_URI')
          : config.get<string>('MONGODB_URI', 'mongodb://localhost:27017/expense_planner'),
      }),
    }),
    HealthModule,
    AuthModule,
    FinanceModule,
  ],
})
export class AppModule {}
