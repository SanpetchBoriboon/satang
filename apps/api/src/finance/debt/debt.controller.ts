import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { DebtService } from './debt.service';

@Controller('finance/debts')
@UseGuards(AuthGuard)
export class DebtController {
  constructor(private readonly debts: DebtService) {}

  @Get()
  list(@Req() req: Request) {
    return this.debts.debts(req.session.userId!);
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id') id: string) {
    return this.debts.debt(req.session.userId!, id);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.debts.create(req.session.userId!, body);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.debts.update(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.debts.delete(req.session.userId!, id, version);
  }

  @Post(':id/payments')
  pay(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.debts.pay(req.session.userId!, id, version, body);
  }
}
