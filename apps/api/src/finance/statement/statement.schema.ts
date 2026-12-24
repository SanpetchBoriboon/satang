import { StatementSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

export const StatementMongoSchema = financeSchema({
  id: domainId,
  debtId: { type: String, required: true },
  cycleMonth: { type: String, required: true },
  closingDate: { type: String, required: true },
  dueDate: { type: String, required: true },
  balanceSatang: { type: Number, required: true },
  minimumPaymentSatang: { type: Number, required: true },
  paidSatang: { type: Number, default: 0 },
}, StatementSchema);
StatementMongoSchema.index({ userId: 1, debtId: 1, cycleMonth: 1 }, { unique: true });
