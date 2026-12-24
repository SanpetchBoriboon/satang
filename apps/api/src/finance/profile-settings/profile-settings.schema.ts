import { ProfileSettingsSchema } from '@expense-planner/shared';
import { financeSchema } from '../common/finance-schema';

export const ProfileSettingsMongoSchema = financeSchema({
  monthlyIncomeSatang: { type: Number, required: true },
}, ProfileSettingsSchema, false);
ProfileSettingsMongoSchema.index({ userId: 1 }, { unique: true });
