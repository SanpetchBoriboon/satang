import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { FinanceService } from './finance.service';

@Controller('finance')
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('banks')
  banks() {
    return this.finance.banks();
  }

  @Get('categories')
  categories(@Req() req: Request) {
    return this.finance.categories(req.session.userId!);
  }

  @Post('categories')
  createCategory(@Req() req: Request, @Body() body: unknown) {
    return this.finance.createCategory(req.session.userId!, body);
  }

  @Get('payment-methods')
  paymentMethods(@Req() req: Request) {
    return this.finance.paymentMethods(req.session.userId!);
  }

  @Post('payment-methods')
  createPaymentMethod(@Req() req: Request, @Body() body: unknown) {
    return this.finance.createPaymentMethod(req.session.userId!, body);
  }

  @Put('payment-methods/:id')
  updatePaymentMethod(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.finance.updatePaymentMethod(req.session.userId!, id, version, body);
  }

  @Delete('payment-methods/:id')
  deletePaymentMethod(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.finance.deletePaymentMethod(req.session.userId!, id, version);
  }

  @Get('transactions')
  transactions(@Req() req: Request) {
    return this.finance.transactions(req.session.userId!);
  }

  @Post('transactions')
  createTransaction(@Req() req: Request, @Body() body: unknown) {
    return this.finance.createTransaction(req.session.userId!, body);
  }

  @Get('budgets')
  budgets(@Req() req: Request) {
    return this.finance.budgets(req.session.userId!);
  }

  @Post('budgets')
  createBudget(@Req() req: Request, @Body() body: unknown) {
    return this.finance.createBudget(req.session.userId!, body);
  }

  @Put('budgets/:category')
  updateBudget(@Req() req: Request, @Param('category') category: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.finance.updateBudget(req.session.userId!, category, version, body);
  }

  @Delete('budgets/:category')
  deleteBudget(@Req() req: Request, @Param('category') category: string, @Headers('if-match') version: string | undefined) {
    return this.finance.deleteBudget(req.session.userId!, category, version);
  }

  @Get('profile-settings')
  profileSettings(@Req() req: Request) {
    return this.finance.profileSettings(req.session.userId!);
  }

  @Post('profile-settings')
  createProfileSettings(@Req() req: Request, @Body() body: unknown) {
    return this.finance.createProfileSettings(req.session.userId!, body);
  }

  @Put('profile-settings')
  updateProfileSettings(@Req() req: Request, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.finance.updateProfileSettings(req.session.userId!, version, body);
  }
}
