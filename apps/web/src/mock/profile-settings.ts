const STORAGE_KEY = 'expense-planner:profile-settings';

export const DEFAULT_MONTHLY_INCOME_SATANG = 4_730_000;

export async function loadMonthlyIncomeSatang(): Promise<number> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return DEFAULT_MONTHLY_INCOME_SATANG;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('ข้อมูลรายรับในโปรไฟล์เสียหาย');
  }

  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('ข้อมูลรายรับในโปรไฟล์ไม่ถูกต้อง');
  }
  return value;
}

export async function saveMonthlyIncomeSatang(value: number): Promise<boolean> {
  if (!Number.isSafeInteger(value) || value < 0) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
