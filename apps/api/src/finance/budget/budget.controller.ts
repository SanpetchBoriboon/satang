import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { BudgetService } from './budget.service';

@Controller('finance/budgets')
@UseGuards(AuthGuard)
export class BudgetController {
  constructor(private readonly budgets: BudgetService) {}

  @Get()
  list(@Req() req: Request, @Query('periodStart') periodStart?: unknown) {
    return this.budgets.budgets(req.session.userId!, periodStart);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.budgets.createBudget(req.session.userId!, body);
  }

  @Put(':category')
  update(@Req() req: Request, @Param('category') category: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.budgets.updateBudget(req.session.userId!, category, version, body);
  }

  @Delete(':category')
  delete(@Req() req: Request, @Param('category') category: string, @Headers('if-match') version: string | undefined) {
    return this.budgets.deleteBudget(req.session.userId!, category, version);
  }
}
