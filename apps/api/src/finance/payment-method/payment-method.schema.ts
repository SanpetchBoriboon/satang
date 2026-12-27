import { PaymentMethodSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

export const PaymentMethodMongoSchema = financeSchema({
  id: domainId,
  name: { type: String, required: true, trim: true },
  detail: {
    type: String,
    trim: true,
    validate: {
      validator: (value: string) => (value.match(/\p{Decimal_Number}/gu) ?? []).length <= 4,
      message: 'รายละเอียดวิธีจ่ายต้องมีเลขไม่เกิน 4 หลัก',
    },
  },
  kind: { type: String, required: true },
  bankCode: String,
  statementDay: Number,
  dueDay: Number,
  paymentDeadlineDay: Number,
}, PaymentMethodSchema);
