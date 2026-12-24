import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { PaymentMethodService } from './payment-method.service';

@Controller('finance/payment-methods')
@UseGuards(AuthGuard)
export class PaymentMethodController {
  constructor(private readonly methods: PaymentMethodService) {}

  @Get()
  list(@Req() req: Request) {
    return this.methods.paymentMethods(req.session.userId!);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.methods.createPaymentMethod(req.session.userId!, body);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.methods.updatePaymentMethod(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.methods.deletePaymentMethod(req.session.userId!, id, version);
  }
}
