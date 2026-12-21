// ponytail: ประวัติการชำระค่างวด mock -> back this with the Phase 3 recurring API later.
// เก็บแยกจาก transactions เพื่อรู้ว่าจ่ายจากรายการประจำตัวไหน (โชว์ kind ได้)
import type { RecurringKind } from './recurring';

export interface PaymentRecord {
  id: string;
  /** id ของรายการประจำที่ถูกชำระ (อ้าง RecurringItem.id) */
  recurringId: string;
  name: string;
  kind: RecurringKind;
  /** ยอดที่จ่ายจริงรอบนั้น (satang, บวก) */
  amountSatang: number;
  /** วันที่ชำระ ISO (Asia/Bangkok) */
  paidAt: string;
}

const STORAGE_KEY = 'expense-planner:payments';

export function loadPayments(): PaymentRecord[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PaymentRecord[]) : null;
  } catch {
    return null;
  }
}

export function savePayments(items: PaymentRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only
  }
}
