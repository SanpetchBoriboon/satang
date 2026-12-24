import { PaymentRecordSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

export const PaymentRecordMongoSchema = financeSchema({
  id: domainId,
  transactionId: String,
  sourceId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  kind: { type: String, required: true },
  amountSatang: { type: Number, required: true },
  paidAt: { type: String, required: true },
  dueDate: String,
  balanceBeforeSatang: Number,
  interestSatang: Number,
  principalSatang: Number,
  balanceAfterSatang: Number,
  manuallyAdjusted: Boolean,
}, PaymentRecordSchema);
PaymentRecordMongoSchema.index({ userId: 1, paidAt: -1 });
