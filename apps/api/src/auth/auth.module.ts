import { Module } from '@nestjs/common';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Connection } from 'mongoose';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { MongoThrottlerStorage } from './mongo-throttler.storage';
import { User, UserSchema } from './user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    ThrottlerModule.forRootAsync({
      inject: [getConnectionToken()],
      useFactory: async (connection: Connection) => ({
        throttlers: [{ ttl: 60_000, limit: 120 }],
        storage: await new MongoThrottlerStorage(connection).init(),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard],
  exports: [AuthGuard, MongooseModule],
})
export class AuthModule {}
