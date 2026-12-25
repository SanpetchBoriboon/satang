import { RecurringItemSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

export const RecurringItemMongoSchema = financeSchema({
  id: domainId,
  name: { type: String, required: true, trim: true },
  amountSatang: { type: Number, required: true },
  cycle: { type: String, required: true },
  category: { type: String, trim: true },
  subcategory: { type: String, trim: true },
  nextDueDate: { type: String, required: true },
  lastPaidDate: String,
  paymentMethodId: String,
  autoPay: { type: Boolean, required: true },
}, RecurringItemSchema);
RecurringItemMongoSchema.index({ userId: 1, nextDueDate: 1 });
