import { Schema } from 'mongoose';
import { InvestmentPlanSchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

const valuationSchema = new Schema({
  date: { type: String, required: true },
  valueSatang: { type: Number, required: true },
}, { _id: false, id: false, strict: 'throw' });

export const InvestmentPlanMongoSchema = financeSchema({
  id: domainId,
  name: { type: String, required: true, trim: true },
  goalSatang: Number,
  monthlySatang: Number,
  monthlyDay: Number,
  initialSatang: Number,
  valuations: { type: [valuationSchema], required: true, default: undefined },
}, InvestmentPlanSchema);
