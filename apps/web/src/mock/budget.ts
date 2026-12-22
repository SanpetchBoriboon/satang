// ponytail: mock in web -> back this with the Phase 2 budget API later

/**
 * งบรายเดือนของหมวดหนึ่ง (satang) — `category` เป็นชื่อ "หมวดหลัก" หรือ "หมวดย่อย" ก็ได้
 * - หมวดที่ไม่มีหมวดย่อย (เช่น "อื่น ๆ") -> ตั้งงบที่ชื่อหมวดได้เลย
 * - หมวดหลักที่มีหมวดย่อย -> เก็บ "งบหลัก" ได้ และเป็นเพดานที่ผลรวมงบย่อยห้ามเกิน
 * - หมวดหลักที่ยังไม่ตั้งงบหลัก -> ใช้ผลรวมงบย่อยเป็นงบหลัก (คำนวณสด ไม่ได้เก็บไว้ที่นี่)
 */
export interface Budget {
  /** ชื่อหมวดหรือหมวดย่อย — ตรงกับ Transaction.category / Transaction.subcategory */
  category: string;
  /** เพดานงบต่อเดือน (satang) */
  limitSatang: number;
}

/** seed ให้ดูออกทั้งสี่สถานะ: งบหลักที่ตั้งเอง / งบย่อย / เกินงบ / ยังไม่ตั้ง */
export const BUDGETS: Budget[] = [
  // งบหลัก "อาหาร" ตั้งสูงกว่าผลรวมงบย่อย (฿7,000) อยู่ ฿1,000 -> เห็นทั้งเพดานและที่เหลือให้ตั้ง
  { category: 'อาหาร', limitSatang: 800_000 },
  { category: 'กาแฟ', limitSatang: 50_000 },
  { category: 'อาหารกลางวัน', limitSatang: 250_000 },
  { category: 'ซื้อกับข้าว', limitSatang: 400_000 },
  { category: 'BTS/MRT', limitSatang: 120_000 },
  { category: 'น้ำมัน', limitSatang: 150_000 },
  { category: 'ค่าเช่า/ผ่อนบ้าน', limitSatang: 1_300_000 },
  { category: 'ค่าส่วนกลาง', limitSatang: 80_000 },
  { category: 'ค่าไฟฟ้า', limitSatang: 150_000 },
  { category: 'ค่าน้ำ', limitSatang: 30_000 },
  { category: 'ค่าเน็ต/มือถือ', limitSatang: 70_000 },
  { category: 'ของใช้ในบ้าน', limitSatang: 300_000 },
  { category: 'เสื้อผ้า', limitSatang: 200_000 },
  // ตั้งต่ำกว่าที่จ่ายจริง (฿578) เพื่อให้เห็นสถานะ "เกินงบ"
  { category: 'บริการสตรีมมิ่ง', limitSatang: 50_000 },
];

// v2: งบย้ายจากระดับหมวดหลักไปอยู่ที่หมวดย่อย -> คีย์เดิมใช้ต่อไม่ได้
const STORAGE_KEY = 'expense-planner:budgets-v2';

export function loadBudgets(): Budget[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Budget[]) : null;
  } catch {
    return null;
  }
}

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export function saveBudgets(items: Budget[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only (user gets a danger toast)
    return false;
  }
}
