import { Schema } from 'mongoose';
import { DebtSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

const interestCalibrationSchema = new Schema({
  balanceSatang: { type: Number, required: true },
  interestSatang: { type: Number, required: true },
}, { _id: false, id: false, strict: 'throw' });

export const DebtMongoSchema = financeSchema({
  id: domainId,
  name: { type: String, required: true, trim: true },
  kind: { type: String, required: true },
  outstandingSatang: { type: Number, required: true },
  totalSatang: { type: Number, required: true },
  minPaymentSatang: { type: Number, required: true },
  dueDate: { type: String, required: true },
  lastPaidDate: String,
  category: { type: String, trim: true },
  subcategory: { type: String, trim: true },
  bankCode: { type: String, required: true },
  annualInterestRateBps: { type: Number, default: 0 },
  interestMethod: { type: String, default: 'reducing' },
  interestCalibration: interestCalibrationSchema,
  installmentsTotal: Number,
  installmentsPaid: Number,
}, DebtSchema);
DebtMongoSchema.index({ userId: 1, dueDate: 1 });
