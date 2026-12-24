import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { BankController } from './bank/bank.controller';
import { BudgetController } from './budget/budget.controller';
import { BudgetService } from './budget/budget.service';
import { CategoryController } from './category/category.controller';
import { CategoryService } from './category/category.service';
import { FinanceWriteService } from './common/finance-write.service';
import { PaymentMethodController } from './payment-method/payment-method.controller';
import { PaymentMethodService } from './payment-method/payment-method.service';
import { ProfileSettingsController } from './profile-settings/profile-settings.controller';
import { ProfileSettingsService } from './profile-settings/profile-settings.service';
import { TransactionController } from './transaction/transaction.controller';
import { TransactionService } from './transaction/transaction.service';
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
  controllers: [BankController, BudgetController, CategoryController, PaymentMethodController, ProfileSettingsController, TransactionController],
  providers: [FinanceWriteService, BudgetService, CategoryService, PaymentMethodService, ProfileSettingsService, TransactionService],
  exports: [MongooseModule],
})
export class FinanceModule {}
