export const APP_NAME = 'Expense Planner';

export type DbState = 'disconnected' | 'connected' | 'connecting' | 'disconnecting' | 'unknown';

/** Shape returned by the API `GET /health` endpoint and consumed by the web home page. */
export interface HealthStatus {
  status: 'ok' | 'error';
  service: 'api';
  db: DbState;
  time: string;
}

/**
 * Formats integer satang as Thai baht. Split into integer/fraction parts on purpose:
 * never route money through floating point, even for display.
 */
export function formatTHB(satang: number): string {
  const sign = satang < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(satang));
  const baht = new Intl.NumberFormat('th-TH').format(Math.trunc(abs / 100));
  const cents = String(abs % 100).padStart(2, '0');
  return `${sign}฿${baht}.${cents}`;
}

/**
 * Parses a user-typed baht amount ("1,200.5") into integer satang.
 * Digit-by-digit on purpose: no parseFloat, so 0.1 + 0.2 style drift cannot happen.
 * Returns null when the input is not a plain non-negative amount with at most 2 decimals.
 */
export function parseTHB(text: string): number | null {
  const cleaned = text.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [baht, cents = ''] = cleaned.split('.');
  return Number(baht) * 100 + Number(cents.padEnd(2, '0'));
}

/**
 * ตรงข้ามกับ `parseTHB` — ใช้ prefill ช่องกรอกจำนวนเงิน: satang -> ข้อความบาทที่แก้ต่อได้
 * ("124300" -> "1243", "41900" -> "419", "12345" -> "123.45") แยกจำนวนเต็ม/ทศนิยม ไม่ผ่านทศนิยมลอยตัว
 */
export function bahtText(satang: number): string {
  const abs = Math.abs(Math.trunc(satang));
  const baht = Math.trunc(abs / 100);
  const cents = abs % 100;
  return cents === 0 ? String(baht) : `${baht}.${String(cents).padStart(2, '0')}`;
}

/**
 * ยอดคงเหลือหลังจ่ายค่างวดหนึ่งงวด. ตัดไม่เกินยอดคงเหลือ (ไม่ติดลบ) — integer satang ล้วน
 * 0 หมายถึงชำระครบแล้ว
 */
export function remainingAfterPayment(outstandingSatang: number, paymentSatang: number): number {
  return Math.max(0, outstandingSatang - paymentSatang);
}

/**
 * แยกยอด "ชำระโป๊ะ" เป็นค่างวด + ชำระเพิ่มเติม (integer satang ล้วน)
 * งวดสุดท้ายที่ยอดคงเหลือน้อยกว่าค่างวด: ค่างวด = ยอดคงเหลือ
 * คืน null เมื่อจ่ายน้อยกว่าค่างวด หรือเกินยอดคงเหลือ
 */
export function splitExtraPayment(
  outstandingSatang: number,
  installmentSatang: number,
  paidSatang: number,
): { installmentSatang: number; extraSatang: number } | null {
  const due = Math.min(installmentSatang, outstandingSatang);
  if (!Number.isInteger(paidSatang) || paidSatang < due || paidSatang > outstandingSatang) return null;
  return { installmentSatang: due, extraSatang: paidSatang - due };
}

/**
 * งบ "หลัก" ที่ใช้จริงของหมวดหนึ่ง (integer satang)
 * - ตั้งงบหลักไว้เอง -> ใช้ค่านั้น (และเป็นเพดานที่งบย่อยห้ามเกิน)
 * - ยังไม่ตั้ง แต่มีหมวดย่อยที่ตั้งงบแล้ว -> ใช้ผลรวมงบย่อย
 * - ไม่มีเลย -> null (ยังไม่ตั้งงบ)
 */
export function parentBudgetLimit(
  explicitSatang: number | null | undefined,
  subBudgetSatang: (number | null | undefined)[],
): number | null {
  if (explicitSatang != null) return explicitSatang;
  const set = subBudgetSatang.filter((value): value is number => value != null);
  return set.length === 0 ? null : set.reduce((sum, value) => sum + value, 0);
}

/**
 * เพดานที่ "งบย่อย" หนึ่งรายการตั้งได้ = งบหลักที่เหลือหลังหักงบย่อยรายการอื่น
 * คืน null เมื่อยังไม่ตั้งงบหลัก (งบย่อยไม่ถูกจำกัด) หรือเพดานหมดแล้ว -> 0
 */
export function subBudgetCap(
  parentBudgetSatang: number | null | undefined,
  siblingBudgetsSatang: (number | null | undefined)[],
): number | null {
  if (parentBudgetSatang == null) return null;
  const used = siblingBudgetsSatang.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  return Math.max(0, parentBudgetSatang - used);
}
