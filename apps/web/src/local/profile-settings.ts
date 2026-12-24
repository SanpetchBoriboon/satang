import { storageKey } from './mode';
import { ProfileSettingsSchema } from '@expense-planner/shared';

export const PROFILE_SETTINGS_STORAGE_KEY = 'expense-planner:profile-settings';

export async function loadMonthlyIncomeSatang(): Promise<number | null> {
  const raw = localStorage.getItem(storageKey(PROFILE_SETTINGS_STORAGE_KEY));
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('ข้อมูลรายรับในโปรไฟล์เสียหาย');
  }

  const parsed = ProfileSettingsSchema.safeParse({ monthlyIncomeSatang: value });
  if (!parsed.success) {
    throw new Error('ข้อมูลรายรับในโปรไฟล์ไม่ถูกต้อง');
  }
  return parsed.data.monthlyIncomeSatang;
}

export async function saveMonthlyIncomeSatang(value: number): Promise<boolean> {
  if (!ProfileSettingsSchema.safeParse({ monthlyIncomeSatang: value }).success) return false;
  try {
    localStorage.setItem(storageKey(PROFILE_SETTINGS_STORAGE_KEY), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
