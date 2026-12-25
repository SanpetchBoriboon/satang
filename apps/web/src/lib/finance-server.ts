import { BankSchema } from '@expense-planner/shared';
import { t } from '../i18n';

export async function loadBanks(cookie: string) {
  const apiUrl = process.env.API_INTERNAL_URL || `http://localhost:${process.env.API_PORT || '3001'}`;
  const response = await fetch(`${apiUrl}/finance/banks`, {
    headers: { cookie },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(t(`ไม่สามารถโหลดรายชื่อธนาคารได้ (HTTP ${response.status})`, `Could not load banks (HTTP ${response.status})`));
  return BankSchema.array().parse(await response.json());
}
