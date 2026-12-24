import { CategorySchema } from '@expense-planner/shared';
import { domainId, financeSchema } from '../common/finance-schema';

export const CategoryMongoSchema = financeSchema({
  id: domainId,
  name: { type: String, required: true, trim: true },
  nameKey: { type: String, required: true, select: false },
  kind: { type: String, required: true },
  parent: { type: String, trim: true },
}, CategorySchema);
CategoryMongoSchema.pre('validate', function () {
  if (typeof this.name === 'string') this.set('nameKey', this.name.trim().normalize('NFC').toLowerCase());
});
CategoryMongoSchema.index({ userId: 1, nameKey: 1 }, { unique: true });
