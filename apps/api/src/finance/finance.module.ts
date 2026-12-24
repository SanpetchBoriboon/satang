import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import {
  BudgetMongoSchema,
  CategoryMongoSchema,
  DebtMongoSchema,
  InvestmentPlanMongoSchema,
  PaymentMethodMongoSchema,
  PaymentRecordMongoSchema,
  ProfileSettingsMongoSchema,
  RecurringItemMongoSchema,
  StatementMongoSchema,
  TransactionMongoSchema,
} from './finance.schemas';

@Module({
  imports: [AuthModule, MongooseModule.forFeature([
    { name: 'Category', schema: CategoryMongoSchema },
    { name: 'PaymentMethod', schema: PaymentMethodMongoSchema },
    { name: 'Transaction', schema: TransactionMongoSchema },
    { name: 'Budget', schema: BudgetMongoSchema },
    { name: 'ProfileSettings', schema: ProfileSettingsMongoSchema },
    { name: 'RecurringItem', schema: RecurringItemMongoSchema },
    { name: 'Debt', schema: DebtMongoSchema },
    { name: 'Statement', schema: StatementMongoSchema },
    { name: 'InvestmentPlan', schema: InvestmentPlanMongoSchema },
    { name: 'PaymentRecord', schema: PaymentRecordMongoSchema },
  ])],
  controllers: [FinanceController],
  providers: [FinanceService],
  exports: [MongooseModule],
})
export class FinanceModule {}
