import { Body, Controller, Get, Headers, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { BudgetCycleService } from './budget-cycle.service';

@Controller('finance/budget-cycle')
@UseGuards(AuthGuard)
export class BudgetCycleController {
  constructor(private readonly cycles: BudgetCycleService) {}

  @Get()
  get(@Req() req: Request) {
    return this.cycles.get(req.session.userId!);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.cycles.create(req.session.userId!, body);
  }

  @Put()
  update(@Req() req: Request, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.cycles.update(req.session.userId!, version, body);
  }
}
