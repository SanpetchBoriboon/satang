import { BankSchema } from '@expense-planner/shared';

export async function loadBanks(cookie: string) {
  const apiUrl = process.env.API_INTERNAL_URL || `http://localhost:${process.env.API_PORT || '3001'}`;
  const response = await fetch(`${apiUrl}/finance/banks`, {
    headers: { cookie },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`ไม่สามารถโหลดรายชื่อธนาคารได้ (HTTP ${response.status})`);
  return BankSchema.array().parse(await response.json());
}
