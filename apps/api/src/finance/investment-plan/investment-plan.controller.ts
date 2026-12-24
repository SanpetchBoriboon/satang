import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { InvestmentPlanService } from './investment-plan.service';

@Controller('finance/investment-plans')
@UseGuards(AuthGuard)
export class InvestmentPlanController {
  constructor(private readonly investments: InvestmentPlanService) {}

  @Get()
  list(@Req() req: Request) {
    return this.investments.plans(req.session.userId!);
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id') id: string) {
    return this.investments.plan(req.session.userId!, id);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.investments.create(req.session.userId!, body);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.investments.update(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.investments.delete(req.session.userId!, id, version);
  }

  @Post(':id/contributions')
  contribute(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.investments.contribute(req.session.userId!, id, version, body);
  }
}
