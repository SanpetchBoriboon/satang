import { BudgetSchema } from '@expense-planner/shared';
import { financeSchema } from '../common/finance-schema';

export const BudgetMongoSchema = financeSchema({
  category: { type: String, required: true, trim: true },
  limitSatang: { type: Number, required: true },
  periodStart: { type: String, immutable: true },
}, BudgetSchema, false);
BudgetMongoSchema.index({ userId: 1, periodStart: 1, category: 1 }, { unique: true });
