import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import type { DbState, HealthStatus } from '@expense-planner/shared';

// mongoose connection.readyState: 0..3
const DB_STATES: DbState[] = ['disconnected', 'connected', 'connecting', 'disconnecting'];

@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get()
  check(): HealthStatus {
    return {
      status: 'ok',
      service: 'api',
      db: DB_STATES[this.connection.readyState] ?? 'unknown',
      time: new Date().toISOString(),
    };
  }
}
