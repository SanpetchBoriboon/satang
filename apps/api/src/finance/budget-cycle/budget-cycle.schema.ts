import { BudgetCycleSchema } from '@expense-planner/shared';
import { financeSchema } from '../common/finance-schema';

export const BudgetCycleMongoSchema = financeSchema({
  changes: {
    type: [{ _id: false, effectiveDate: { type: String, required: true }, startDay: { type: Number, required: true }, previousPeriodStart: String }],
    required: true,
  },
}, BudgetCycleSchema, false);
BudgetCycleMongoSchema.index({ userId: 1 }, { unique: true });
