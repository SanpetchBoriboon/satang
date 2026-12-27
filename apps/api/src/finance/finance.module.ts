import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { BankController } from './bank/bank.controller';
import { BudgetController } from './budget/budget.controller';
import { BudgetService } from './budget/budget.service';
import { BudgetCycleController } from './budget-cycle/budget-cycle.controller';
import { BudgetCycleService } from './budget-cycle/budget-cycle.service';
import { CategoryController } from './category/category.controller';
import { CategoryService } from './category/category.service';
import { FinanceWriteService } from './common/finance-write.service';
import { DebtController } from './debt/debt.controller';
import { DebtService } from './debt/debt.service';
import { FinanceImportController } from './import/finance-import.controller';
import { FinanceImportService } from './import/finance-import.service';
import { InvestmentPlanController } from './investment-plan/investment-plan.controller';
import { InvestmentPlanService } from './investment-plan/investment-plan.service';
import { PaymentMethodController } from './payment-method/payment-method.controller';
import { PaymentMethodService } from './payment-method/payment-method.service';
import { PaymentRecordController } from './payment-record/payment-record.controller';
import { ProfileSettingsController } from './profile-settings/profile-settings.controller';
import { ProfileSettingsService } from './profile-settings/profile-settings.service';
import { RecurringItemController } from './recurring-item/recurring-item.controller';
import { RecurringItemService } from './recurring-item/recurring-item.service';
import { StatementController } from './statement/statement.controller';
import { StatementService } from './statement/statement.service';
import { CardPaymentController, TransactionController } from './transaction/transaction.controller';
import { TransactionService } from './transaction/transaction.service';
import {
  BudgetMongoSchema,
  BudgetCycleMongoSchema,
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
    { name: 'BudgetCycle', schema: BudgetCycleMongoSchema },
    { name: 'ProfileSettings', schema: ProfileSettingsMongoSchema },
    { name: 'RecurringItem', schema: RecurringItemMongoSchema },
    { name: 'Debt', schema: DebtMongoSchema },
    { name: 'Statement', schema: StatementMongoSchema },
    { name: 'InvestmentPlan', schema: InvestmentPlanMongoSchema },
    { name: 'PaymentRecord', schema: PaymentRecordMongoSchema },
  ])],
  controllers: [BankController, CardPaymentController, BudgetController, BudgetCycleController, CategoryController, DebtController, FinanceImportController, InvestmentPlanController, PaymentMethodController, PaymentRecordController, ProfileSettingsController, RecurringItemController, StatementController, TransactionController],
  providers: [FinanceWriteService, FinanceImportService, BudgetService, BudgetCycleService, CategoryService, DebtService, InvestmentPlanService, PaymentMethodService, ProfileSettingsService, RecurringItemService, StatementService, TransactionService],
  exports: [MongooseModule],
})
export class FinanceModule {}
