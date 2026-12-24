import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { RecurringItemService } from './recurring-item.service';

@Controller('finance/recurring-items')
@UseGuards(AuthGuard)
export class RecurringItemController {
  constructor(private readonly recurring: RecurringItemService) {}

  @Get()
  list(@Req() req: Request) {
    return this.recurring.list(req.session.userId!);
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id') id: string) {
    return this.recurring.get(req.session.userId!, id);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.recurring.create(req.session.userId!, body);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.recurring.update(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.recurring.delete(req.session.userId!, id, version);
  }

  @Post(':id/payments')
  pay(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.recurring.pay(req.session.userId!, id, version, body);
  }
}
