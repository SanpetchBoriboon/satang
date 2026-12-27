import { TransactionSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

export const TransactionMongoSchema = financeSchema({
  id: domainId,
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  subcategory: { type: String, trim: true },
  date: { type: String, required: true },
  amountSatang: { type: Number, required: true },
  investmentPlanId: String,
  paymentKind: { type: String, enum: ['cash', 'transfer', 'card', 'paylater'] },
  bankCode: String,
  paymentMethodId: String,
  cardPaidDate: String,
  cardPaymentId: String,
  sourceKind: { type: String, enum: ['manual', 'payment', 'investment'] },
}, TransactionSchema);
TransactionMongoSchema.index({ userId: 1, date: -1, _id: -1 });
TransactionMongoSchema.index({ userId: 1, investmentPlanId: 1, date: 1 });
TransactionMongoSchema.index({ userId: 1, cardPaymentId: 1 });
