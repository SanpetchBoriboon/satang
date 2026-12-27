import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { TransactionService } from './transaction.service';

@Controller('finance/card-payments')
@UseGuards(AuthGuard)
export class CardPaymentController {
  constructor(private readonly transactions: TransactionService) {}

  @Post()
  pay(@Req() req: Request, @Body() body: unknown) {
    return this.transactions.payCardCharges(req.session.userId!, body);
  }

  @Delete(':id')
  cancel(@Req() req: Request, @Param('id') id: string) {
    return this.transactions.cancelCardPayment(req.session.userId!, id);
  }
}

@Controller('finance/transactions')
@UseGuards(AuthGuard)
export class TransactionController {
  constructor(private readonly transactions: TransactionService) {}

  @Get()
  list(@Req() req: Request, @Query('limit') limit: unknown, @Query('cursor') cursor: unknown, @Query('withVersion') withVersion: unknown) {
    return this.transactions.transactions(req.session.userId!, limit, cursor, withVersion);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.transactions.createTransaction(req.session.userId!, body);
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id') id: string) {
    return this.transactions.transaction(req.session.userId!, id);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.transactions.updateTransaction(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.transactions.deleteTransaction(req.session.userId!, id, version);
  }
}
