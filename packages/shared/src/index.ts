import { z } from 'zod';

export const APP_NAME = 'Satang';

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
 * Uses integer arithmetic, so 0.1 + 0.2 style drift cannot happen.
 * Returns null when the input is not a plain non-negative amount with at most 2 decimals.
 */
export function parseTHB(text: string): number | null {
  const cleaned = text.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [baht, cents = ''] = cleaned.split('.');
  const satang = BigInt(baht) * 100n + BigInt(cents.padEnd(2, '0'));
  return satang <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(satang) : null;
}

/** Parses a percentage with up to 2 decimal places into basis points. */
export function parsePercentBps(text: string): number | null {
  const cleaned = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.split('.');
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(bps) ? bps : null;
}

export function formatPercentBps(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const fraction = String(Math.abs(bps % 100)).padStart(2, '0');
  return `${whole}.${fraction}`;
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

const SatangSchema = z.number().int().safe().nonnegative();
const PositiveSatangSchema = SatangSchema.positive();
export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((date) => {
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  });

export const ProfileSettingsSchema = z.object({
  monthlyIncomeSatang: SatangSchema,
});
export type ProfileSettings = z.infer<typeof ProfileSettingsSchema>;

export const BudgetSchema = z.object({
  category: z.string().trim().min(1),
  limitSatang: SatangSchema,
});
export type Budget = z.infer<typeof BudgetSchema>;

export const CategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  kind: z.enum(['expense', 'income']),
  parent: z.string().trim().min(1).optional(),
});
export type Category = z.infer<typeof CategorySchema>;

/** หมวดย่อยที่เคยเป็นค่าเริ่มต้น — บัญชีใหม่ไม่ได้รับ ใช้เฉพาะกับข้อมูลเดิมที่อ้างถึง */
export const LEGACY_SUBCATEGORIES: Category[] = CategorySchema.array().parse([
  { id: 'sc-food-coffee', name: 'กาแฟ', kind: 'expense', parent: 'อาหาร' },
  { id: 'sc-food-lunch', name: 'อาหารกลางวัน', kind: 'expense', parent: 'อาหาร' },
  { id: 'sc-food-grocery', name: 'ซื้อกับข้าว', kind: 'expense', parent: 'อาหาร' },
  { id: 'sc-transport-rail', name: 'BTS/MRT', kind: 'expense', parent: 'เดินทาง' },
  { id: 'sc-transport-bus', name: 'รถเมล์/วิน', kind: 'expense', parent: 'เดินทาง' },
  { id: 'sc-transport-fuel', name: 'น้ำมัน', kind: 'expense', parent: 'เดินทาง' },
  { id: 'sc-home-rent', name: 'ค่าเช่า/ผ่อนบ้าน', kind: 'expense', parent: 'ที่อยู่อาศัย' },
  { id: 'sc-home-common', name: 'ค่าส่วนกลาง', kind: 'expense', parent: 'ที่อยู่อาศัย' },
  { id: 'sc-utilities-power', name: 'ค่าไฟฟ้า', kind: 'expense', parent: 'สาธารณูปโภค' },
  { id: 'sc-utilities-water', name: 'ค่าน้ำ', kind: 'expense', parent: 'สาธารณูปโภค' },
  { id: 'sc-utilities-net', name: 'ค่าเน็ต/มือถือ', kind: 'expense', parent: 'สาธารณูปโภค' },
  { id: 'sc-shopping-house', name: 'ของใช้ในบ้าน', kind: 'expense', parent: 'ช้อปปิ้ง' },
  { id: 'sc-shopping-clothes', name: 'เสื้อผ้า', kind: 'expense', parent: 'ช้อปปิ้ง' },
  { id: 'sc-shopping-it', name: 'อุปกรณ์ไอที', kind: 'expense', parent: 'ช้อปปิ้ง' },
  { id: 'sc-health-med', name: 'ค่ายา', kind: 'expense', parent: 'สุขภาพ' },
  { id: 'sc-health-doctor', name: 'พบแพทย์', kind: 'expense', parent: 'สุขภาพ' },
  { id: 'sc-health-insurance', name: 'ประกันสุขภาพ', kind: 'expense', parent: 'สุขภาพ' },
  { id: 'sc-sub-streaming', name: 'บริการสตรีมมิ่ง', kind: 'expense', parent: 'สมาชิกรายเดือน' },
  { id: 'sc-sub-app', name: 'แอป/ซอฟต์แวร์', kind: 'expense', parent: 'สมาชิกรายเดือน' },
  { id: 'sc-education-course', name: 'คอร์สเรียน', kind: 'expense', parent: 'การศึกษา' },
  { id: 'sc-education-book', name: 'หนังสือ', kind: 'expense', parent: 'การศึกษา' },
]);

/** หมวดเริ่มต้นของบัญชีใหม่ — หมวดหลักเท่านั้น ผู้ใช้เพิ่มหมวดย่อยเอง */
/** หมวดปลายทางของรายการเมื่อหมวดหลักถูกลบ */
export const FALLBACK_CATEGORY = { expense: 'อื่น ๆ', income: 'รายได้อื่น' } as const;
/** ระบบอ้างหมวดเหล่านี้ด้วยชื่อ จึงเปลี่ยนชื่อหรือลบไม่ได้ */
export const SYSTEM_CATEGORY_NAMES: readonly string[] = [
  'ผ่อนชำระ', 'สมาชิกรายเดือน', 'ลงทุน', ...Object.values(FALLBACK_CATEGORY),
];

export const DEFAULT_CATEGORIES: Category[] = CategorySchema.array().parse([
  { id: 'c-food', name: 'อาหาร', kind: 'expense' },
  { id: 'c-transport', name: 'เดินทาง', kind: 'expense' },
  { id: 'c-home', name: 'ที่อยู่อาศัย', kind: 'expense' },
  { id: 'c-utilities', name: 'สาธารณูปโภค', kind: 'expense' },
  { id: 'c-shopping', name: 'ช้อปปิ้ง', kind: 'expense' },
  { id: 'c-health', name: 'สุขภาพ', kind: 'expense' },
  { id: 'c-subscription', name: 'สมาชิกรายเดือน', kind: 'expense' },
  { id: 'c-education', name: 'การศึกษา', kind: 'expense' },
  { id: 'c-investment', name: 'ลงทุน', kind: 'expense' },
  { id: 'c-tax-social', name: 'ภาษีและประกันสังคม', kind: 'expense' },
  { id: 'c-living', name: 'ชีวิตประจำวัน', kind: 'expense' },
  { id: 'c-installment', name: 'ผ่อนชำระ', kind: 'expense' },
  { id: 'c-charity', name: 'บริจาค', kind: 'expense' },
  { id: 'c-other', name: 'อื่น ๆ', kind: 'expense' },
  { id: 'c-salary', name: 'เงินเดือน', kind: 'income' },
  { id: 'c-bonus', name: 'โบนัส', kind: 'income' },
  { id: 'c-interest', name: 'ดอกเบี้ย', kind: 'income' },
  { id: 'c-other-income', name: 'รายได้อื่น', kind: 'income' },
]);

export const PaymentMethodSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1),
    detail: z.string().trim().min(1).optional(),
    kind: z.enum(['cash', 'card', 'transfer', 'account', 'paylater']),
    bankCode: z.string().min(1).optional(),
    /** บัตรเครดิต: วันตัดยอดและวันเรียกเก็บ (เกินจำนวนวันของเดือน = วันสุดท้ายของเดือน) */
    statementDay: z.number().int().min(1).max(31).optional(),
    dueDay: z.number().int().min(1).max(31).optional(),
    paymentDeadlineDay: z.number().int().min(1).max(31).optional(),
  })
  .superRefine((method, context) => {
    const hasStatementDay = method.statementDay !== undefined;
    if (hasStatementDay !== (method.dueDay !== undefined) || (hasStatementDay && method.kind !== 'card')) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'วันตัดยอดและวันเรียกเก็บต้องระบุคู่กัน และใช้กับบัตรเครดิตเท่านั้น',
        path: ['statementDay'],
      });
    }
    if (method.paymentDeadlineDay !== undefined && (!hasStatementDay || method.dueDay === undefined || method.kind !== 'card')) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'วันชำระได้ถึงต้องใช้กับบัตรที่ระบุวันตัดยอดและวันเรียกเก็บ',
        path: ['paymentDeadlineDay'],
      });
    }
    if (['card', 'account', 'paylater'].includes(method.kind) && !method.bankCode) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'วิธีจ่ายชนิดนี้ต้องระบุธนาคารหรือผู้ให้บริการ',
        path: ['bankCode'],
      });
    }
  });
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const BankSchema = z.object({
  code: z.string().min(1),
  name: z.string().trim().min(1),
  nameEn: z.string().trim().min(1),
  color: z.string().regex(/^#[\da-f]{6}$/i),
});
export type Bank = z.infer<typeof BankSchema>;

export const PayToSchema = z.object({
  code: z.string().min(1),
  name: z.string().trim().min(1),
  color: z.string().regex(/^#[\da-f]{6}$/i),
});
export type PayTo = z.infer<typeof PayToSchema>;

export const THAI_BANKS: Bank[] = BankSchema.array().parse([
  { code: 'KBANK', name: 'ธนาคารกสิกรไทย', nameEn: 'Kasikornbank', color: '#138f2d' },
  { code: 'SCB', name: 'ธนาคารไทยพาณิชย์', nameEn: 'Siam Commercial Bank', color: '#4e2a84' },
  { code: 'BBL', name: 'ธนาคารกรุงเทพ', nameEn: 'Bangkok Bank', color: '#1e4598' },
  { code: 'KTB', name: 'ธนาคารกรุงไทย', nameEn: 'Krungthai Bank', color: '#0066b3' },
  { code: 'TTB', name: 'ธนาคารทหารไทยธนชาต', nameEn: 'TMBThanachart', color: '#0055a6' },
  { code: 'BAY', name: 'ธนาคารกรุงศรีอยุธยา', nameEn: 'Bank of Ayudhya', color: '#c8a24a' },
  { code: 'GSB', name: 'ธนาคารออมสิน', nameEn: 'Government Savings Bank', color: '#eb198d' },
  { code: 'BAAC', name: 'ธ.ก.ส.', nameEn: 'Bank for Agriculture and Agricultural Cooperatives', color: '#1c8b3c' },
  { code: 'CIMB', name: 'ธนาคารซีไอเอ็มบี ไทย', nameEn: 'CIMB Thai', color: '#b01e24' },
  { code: 'UOB', name: 'ธนาคารยูโอบี', nameEn: 'United Overseas Bank', color: '#0f5ea8' },
  { code: 'KKP', name: 'ธนาคารเกียรตินาคินภัทร', nameEn: 'Kiatnakin Phatra Bank', color: '#0d3b66' },
  { code: 'TISCO', name: 'ธนาคารทิสโก้', nameEn: 'TISCO Bank', color: '#007f4e' },
]);

export const TransactionSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1),
    category: z.string().trim().min(1),
    subcategory: z.string().trim().min(1).optional(),
    date: IsoDateSchema,
    amountSatang: z.number().int().safe(),
    investmentPlanId: z.string().min(1).optional(),
    paymentKind: z.enum(['cash', 'transfer', 'card', 'paylater']).optional(),
    /** ธนาคารที่จ่ายออกหรือรับเข้า */
    bankCode: z.string().refine((code) => THAI_BANKS.some((bank) => bank.code === code)).optional(),
    /** วิธีจ่ายที่บันทึกไว้ในโปรไฟล์ บัตรเครดิตใช้คิดยอดรอบบิล */
    paymentMethodId: z.string().min(1).optional(),
    /** วันที่ชำระบิลบัตรของรายการนี้ — ระบบกำหนดเมื่อกดชำระ */
    cardPaidDate: IsoDateSchema.optional(),
    /** รายการที่ชำระพร้อมกันใช้รหัสเดียวกัน */
    cardPaymentId: z.string().min(1).optional(),
  })
  .refine((transaction) => (transaction.cardPaidDate === undefined) === (transaction.cardPaymentId === undefined)
    && (transaction.cardPaidDate === undefined || transaction.paymentKind === 'card'), {
    message: 'ข้อมูลการชำระบัตรไม่ถูกต้อง',
    path: ['cardPaidDate'],
  })
  .refine((transaction) => !transaction.bankCode || transaction.paymentKind === 'transfer' || transaction.paymentKind === 'card', {
    message: 'ระบุธนาคารได้เฉพาะการโอนหรือบัตรเครดิต',
    path: ['bankCode'],
  })
  .refine((transaction) => !transaction.paymentMethodId || transaction.paymentKind !== undefined, {
    message: 'วิธีจ่ายต้องระบุชนิดด้วย',
    path: ['paymentMethodId'],
  })
  .refine((transaction) => (transaction.paymentKind !== 'card' && transaction.paymentKind !== 'paylater') || transaction.amountSatang < 0, {
    message: 'บัตรเครดิตและจ่ายทีหลังใช้กับรายจ่ายเท่านั้น',
    path: ['paymentKind'],
  })
  .refine((transaction) => transaction.amountSatang !== 0, {
    message: 'จำนวนเงินต้องไม่เป็นศูนย์',
    path: ['amountSatang'],
  })
  .refine((transaction) => !transaction.investmentPlanId || transaction.amountSatang < 0, {
    message: 'เงินลงทุนต้องเป็นรายจ่าย',
    path: ['amountSatang'],
  });
export type Transaction = z.infer<typeof TransactionSchema>;

export function budgetPeriodForDate(date: string, startDay: number): { startDate: string; endDateExclusive: string } {
  if (!IsoDateSchema.safeParse(date).success || !Number.isInteger(startDay) || startDay < 1 || startDay > 31) {
    throw new RangeError('Invalid budget date or start day');
  }

  const boundary = (offset: number) => {
    const month = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
    month.setUTCMonth(month.getUTCMonth() + offset + 1, 0);
    month.setUTCDate(Math.min(startDay, month.getUTCDate()));
    const result = month.toISOString().slice(0, 10);
    if (!IsoDateSchema.safeParse(result).success) throw new RangeError('Budget period is outside the supported date range');
    return result;
  };
  const current = boundary(0);
  return date < current
    ? { startDate: boundary(-1), endDateExclusive: current }
    : { startDate: current, endDateExclusive: boundary(1) };
}

export const BudgetCycleSchema = z.object({
  changes: z.array(z.object({
    effectiveDate: IsoDateSchema,
    startDay: z.number().int().min(1).max(31),
    previousPeriodStart: IsoDateSchema.optional(),
  }).strict()).min(1),
}).superRefine(({ changes }, context) => {
  for (let index = 1; index < changes.length; index++) {
    if (changes[index - 1].effectiveDate >= changes[index].effectiveDate) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['changes', index, 'effectiveDate'], message: 'Dates must increase' });
    }
    if (!changes[index].previousPeriodStart || changes[index].previousPeriodStart! < changes[index - 1].effectiveDate ||
        changes[index].previousPeriodStart! >= changes[index].effectiveDate) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['changes', index, 'previousPeriodStart'], message: 'Invalid previous period' });
    }
  }
});
export type BudgetCycle = z.infer<typeof BudgetCycleSchema>;

/** `null` cycle = no salary day set yet, so periods are calendar months. */
export function budgetPeriodForSchedule(date: string, cycle: BudgetCycle | null): { startDate: string; endDateExclusive: string } {
  if (!cycle) return budgetPeriodForDate(date, 1);
  if (!IsoDateSchema.safeParse(date).success || !BudgetCycleSchema.safeParse(cycle).success) {
    throw new RangeError('Invalid budget cycle');
  }
  let activeIndex = 0;
  for (let index = 1; index < cycle.changes.length && cycle.changes[index].effectiveDate <= date; index++) activeIndex = index;
  const { startDay } = cycle.changes[activeIndex];
  const period = budgetPeriodForDate(date, startDay);
  const next = cycle.changes[activeIndex + 1];
  if (!next) return period;
  return next.previousPeriodStart && date >= next.previousPeriodStart
    ? { startDate: next.previousPeriodStart, endDateExclusive: next.effectiveDate }
    : period;
}

export function scheduleBudgetCycleChange(cycle: BudgetCycle, today: string, startDay: number): BudgetCycle {
  if (!IsoDateSchema.safeParse(today).success || !BudgetCycleSchema.safeParse(cycle).success ||
      !Number.isInteger(startDay) || startDay < 1 || startDay > 31 || today < cycle.changes[0].effectiveDate) {
    throw new RangeError('Invalid budget cycle change');
  }
  const changes = cycle.changes.filter((change) => change.effectiveDate <= today);
  const active = changes[changes.length - 1];
  const normal = budgetPeriodForSchedule(today, { changes });
  const current = budgetPeriodForSchedule(today, cycle);
  const inExtension = current.startDate < normal.startDate;
  if (active.startDay === startDay && !inExtension) return { changes };
  const period = inExtension ? current : normal;
  const next = budgetPeriodForDate(period.endDateExclusive, startDay);
  const effectiveDate = next.startDate === period.endDateExclusive ? next.startDate : next.endDateExclusive;
  return { changes: [...changes, { effectiveDate, startDay, previousPeriodStart: period.startDate }] };
}

/** Income dated after `today` does not count yet; expenses always do. */
export function summarizeBudgetPeriod(
  transactions: Pick<Transaction, 'date' | 'amountSatang'>[],
  startDate: string,
  endDateExclusive: string,
  today: string,
): { carryoverSatang: number; incomeSatang: number; expensesSatang: number; remainingSatang: number } {
  if (!IsoDateSchema.safeParse(startDate).success || !IsoDateSchema.safeParse(endDateExclusive).success || startDate >= endDateExclusive) {
    throw new RangeError('Invalid budget period');
  }

  let carryover = 0n;
  let income = 0n;
  let expenses = 0n;
  for (const transaction of transactions) {
    if (!IsoDateSchema.safeParse(transaction.date).success || !Number.isSafeInteger(transaction.amountSatang)) {
      throw new RangeError('Invalid budget transaction');
    }
    const amount = BigInt(transaction.amountSatang);
    if (amount > 0n && transaction.date > today) continue;
    if (transaction.date < startDate) carryover += amount;
    else if (transaction.date < endDateExclusive) {
      if (amount > 0n) income += amount;
      else expenses -= amount;
    }
  }
  const exactNumber = (value: bigint) => {
    if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new RangeError('Budget total exceeds the safe satang range');
    }
    return Number(value);
  };
  return {
    carryoverSatang: exactNumber(carryover),
    incomeSatang: exactNumber(income),
    expensesSatang: exactNumber(expenses),
    remainingSatang: exactNumber(carryover + income - expenses),
  };
}

export function summarizeMonthlyExpenses(
  transactions: Transaction[],
  month: string,
): { totalSatang: number; categories: { category: string; amountSatang: number }[] } {
  return summarizeExpenses(transactions.filter((transaction) => transaction.date.startsWith(`${month}-`)));
}

function summarizeExpenses(
  transactions: Transaction[],
): { totalSatang: number; categories: { category: string; amountSatang: number }[] } {
  const amounts = new Map<string, bigint>();
  let total = 0n;
  for (const transaction of transactions) {
    if (transaction.amountSatang >= 0) continue;
    if (!Number.isSafeInteger(transaction.amountSatang)) throw new RangeError('Invalid expense amount');
    const amount = BigInt(-transaction.amountSatang);
    total += amount;
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Expenses exceed the safe satang range');
    amounts.set(transaction.category, (amounts.get(transaction.category) ?? 0n) + amount);
  }
  return {
    totalSatang: Number(total),
    categories: [...amounts].map(([category, amountSatang]) => ({ category, amountSatang: Number(amountSatang) }))
      .sort((a, b) => b.amountSatang - a.amountSatang),
  };
}

export function summarizePeriodBudgets(
  categories: Category[],
  budgets: Budget[],
  transactions: Transaction[],
  { startDate, endDateExclusive }: { startDate: string; endDateExclusive: string },
): { category: string; limitSatang: number | null; spentSatang: number }[] {
  const limits = new Map(budgets.map((budget) => [budget.category, budget.limitSatang]));
  const inPeriod = transactions.filter((item) => item.date >= startDate && item.date < endDateExclusive);
  const spending = new Map(summarizeExpenses(inPeriod).categories.map((item) => [item.category, item.amountSatang]));
  const budgeted = categories.filter((category) => category.kind === 'expense' && !category.parent).flatMap((category) => {
    const limit = parentBudgetLimit(
      limits.get(category.name),
      categories.filter((child) => child.parent === category.name).map((child) => limits.get(child.name)),
    );
    if (limit === null) return [];
    if (!Number.isSafeInteger(limit)) throw new RangeError('Budget exceeds the safe satang range');
    return [{ category: category.name, limitSatang: limit, spentSatang: spending.get(category.name) ?? 0 }];
  });
  const shown = new Set(budgeted.map((item) => item.category));
  const unbudgeted = [...spending]
    .filter(([category]) => !shown.has(category))
    .map(([category, spentSatang]) => ({ category, limitSatang: null, spentSatang }));
  return [...budgeted, ...unbudgeted];
}

/** วันที่ `day` ของเดือนที่ห่างจาก `month` (YYYY-MM) ไป `offset` เดือน; เดือนสั้นใช้วันสุดท้าย */
function monthDay(month: string, offset: number, day: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

/** วันเรียกเก็บแรกหลังวันที่ซื้อ โดยเดือนสั้นใช้วันสุดท้ายของเดือน */
export function nextCardBillingDate(date: string, billingDay: number): string {
  if (!IsoDateSchema.safeParse(date).success || !Number.isInteger(billingDay) || billingDay < 1 || billingDay > 31) {
    throw new RangeError('Invalid card billing date');
  }
  const month = date.slice(0, 7);
  const current = monthDay(month, 0, billingDay);
  const result = current > date ? current : monthDay(month, 1, billingDay);
  if (!IsoDateSchema.safeParse(result).success) throw new RangeError('Card billing date out of range');
  return result;
}

/** วันชำระได้ถึงคือวันแรกไม่ก่อนวันเรียกเก็บ ถ้าไม่ได้ตั้งใช้วันเรียกเก็บ */
function cardDueDate(billingDate: string, deadlineDay?: number) {
  if (deadlineDay === undefined) return billingDate;
  const month = billingDate.slice(0, 7);
  const sameMonth = monthDay(month, 0, deadlineDay);
  return sameMonth >= billingDate ? sameMonth : monthDay(month, 1, deadlineDay);
}

/** ข้อมูลการจ่ายที่รายการได้จากวิธีจ่ายในโปรไฟล์ */
export function paymentOf({ id, kind, bankCode }: PaymentMethod) {
  const paymentKind = kind === 'account' || kind === 'transfer' ? 'transfer' as const : kind;
  const usesBank = paymentKind === 'transfer' || paymentKind === 'card';
  return {
    paymentKind,
    bankCode: usesBank && THAI_BANKS.some((bank) => bank.code === bankCode) ? bankCode : undefined,
    paymentMethodId: id,
  };
}

/** รายการที่นับเป็นเงินออกจริง: บัตรเครดิตนับเมื่อชำระแล้ว โดยใช้วันที่ชำระ */
export function cashTransactions<T extends Transaction>(transactions: T[]): T[] {
  return transactions.flatMap((item) => {
    if (item.paymentKind !== 'card') return [item];
    return item.cardPaidDate ? [{ ...item, date: item.cardPaidDate }] : [];
  });
}

export interface CardBill<T extends Transaction = Transaction> {
  /** ไม่มีวันเรียกเก็บ = บัตรยังไม่ได้ตั้งวัน แต่ยังชำระได้ */
  billingDate?: string;
  dueDate?: string;
  items: T[];
  totalSatang: number;
}

/** งวดประจำที่คาดว่าจะเกิด ยังไม่ใช่รายการจริงจึงชำระไม่ได้ */
export interface ProjectedCardCharge {
  id: string;
  name: string;
  date: string;
  billingDate: string;
  amountSatang: number;
}

export interface CardStatus<T extends Transaction = Transaction> {
  method: PaymentMethod;
  bills: CardBill<T>[];
  projected: ProjectedCardCharge[];
}

/**
 * บิลบัตรที่ยังไม่ชำระ จัดตามวันเรียกเก็บแรกหลังวันซื้อ พร้อมงวดประจำที่จะเข้าบิลถัดไป
 * ไม่เดาบัตรให้รายการที่ระบุบัตรไม่ได้
 */
export function cardBills<T extends Transaction>(
  methods: PaymentMethod[], transactions: T[], recurring: RecurringItem[], today: string,
): { cards: CardStatus<T>[]; unassigned: T[] } {
  if (!IsoDateSchema.safeParse(today).success) throw new RangeError('Invalid card bill date');
  const cards = methods.filter((method) => method.kind === 'card');
  const cardIds = new Set(cards.map((card) => card.id));
  const unpaid = transactions
    .filter((item) => item.paymentKind === 'card' && !item.cardPaidDate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  return {
    cards: cards.map((method) => {
      const { dueDay } = method;
      const byBilling = new Map<string | undefined, T[]>();
      for (const item of unpaid.filter((charge) => charge.paymentMethodId === method.id)) {
        const billingDate = dueDay === undefined ? undefined : nextCardBillingDate(item.date, dueDay);
        byBilling.set(billingDate, [...(byBilling.get(billingDate) ?? []), item]);
      }
      const bills = [...byBilling].map(([billingDate, items]) => ({
        billingDate,
        dueDate: billingDate && cardDueDate(billingDate, method.paymentDeadlineDay),
        items,
        totalSatang: summarizeExpenses(items).totalSatang,
      }));

      const projected: ProjectedCardCharge[] = [];
      if (dueDay !== undefined) {
        const horizon = nextCardBillingDate(today, dueDay);
        for (const item of recurring.filter((entry) => entry.paymentMethodId === method.id)) {
          const step = item.cycle === 'yearly' ? 12 : 1;
          for (let offset = 0; ; offset += step) {
            const date = addCalendarMonths(item.nextDueDate, offset);
            if (date >= horizon) break;
            // งวดของบัตรถูกบันทึกลงวันครบกำหนดเสมอ แม้บันทึกช้า
            const billingDate = nextCardBillingDate(date, dueDay);
            projected.push({ id: item.id, name: item.name, date, billingDate, amountSatang: item.amountSatang });
          }
        }
        projected.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
      }
      return { method, bills, projected };
    }),
    unassigned: unpaid.filter((item) => !item.paymentMethodId || !cardIds.has(item.paymentMethodId)),
  };
}

export const InvestmentValuationSchema = z.object({
  date: IsoDateSchema,
  valueSatang: SatangSchema,
});
export type InvestmentValuation = z.infer<typeof InvestmentValuationSchema>;

export const InvestmentContributionInputSchema = z.object({
  date: IsoDateSchema,
  amountSatang: PositiveSatangSchema,
}).strict();

export const InvestmentPlanSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  goalSatang: PositiveSatangSchema.optional(),
  monthlySatang: PositiveSatangSchema.optional(),
  monthlyDay: z.number().int().min(1).max(31).optional(),
  /** เงินที่ลงทุนไว้ก่อนเริ่มใช้แอป — ไม่สร้างรายจ่าย */
  initialSatang: PositiveSatangSchema.optional(),
  valuations: InvestmentValuationSchema.array().refine(
    (values) => new Set(values.map((value) => value.date)).size === values.length,
    'วันที่ประเมินต้องไม่ซ้ำกัน',
  ),
});
export type InvestmentPlan = z.infer<typeof InvestmentPlanSchema>;

/** Contributions are expenses; return compares a valuation with contributions through its date. */
export function calculateInvestmentSummary(
  transactions: Transaction[],
  valuation?: InvestmentValuation,
  initialSatang = 0,
): { investedSatang: number; returnSatang?: number } {
  if (!Number.isSafeInteger(initialSatang) || initialSatang < 0) {
    throw new RangeError('Initial investment must be a non-negative safe integer');
  }
  let total = BigInt(initialSatang);
  let atValuation = total;
  for (const transaction of transactions) {
    if (!Number.isSafeInteger(transaction.amountSatang) || transaction.amountSatang >= 0) {
      throw new RangeError('Investment contributions must be negative safe integer expenses');
    }
    const amount = -BigInt(transaction.amountSatang);
    total += amount;
    if (valuation && transaction.date <= valuation.date) atValuation += amount;
  }
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Investment contributions exceed the safe integer range');
  }
  if (valuation) {
    InvestmentValuationSchema.parse(valuation);
    return { investedSatang: Number(total), returnSatang: Number(BigInt(valuation.valueSatang) - atValuation) };
  }
  return { investedSatang: Number(total) };
}

export const RecurringItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  amountSatang: PositiveSatangSchema,
  cycle: z.enum(['monthly', 'yearly']),
  category: z.string().trim().min(1).optional(),
  subcategory: z.string().trim().min(1).optional(),
  nextDueDate: IsoDateSchema,
  lastPaidDate: IsoDateSchema.optional(),
  paymentMethodId: z.string().min(1).optional(),
  autoPay: z.boolean(),
});
export type RecurringItem = z.infer<typeof RecurringItemSchema>;

export const RecurringPaymentInputSchema = z.object({
  dueDate: IsoDateSchema,
}).strict();

export const PaymentRecordSchema = z.object({
  id: z.string().min(1),
  transactionId: z.string().min(1).optional(),
  sourceId: z.string().min(1),
  name: z.string().trim().min(1),
  kind: z.enum(['debt', 'subscription']),
  amountSatang: PositiveSatangSchema,
  paidAt: IsoDateSchema,
  dueDate: IsoDateSchema.optional(),
  balanceBeforeSatang: SatangSchema.optional(),
  interestSatang: SatangSchema.optional(),
  principalSatang: SatangSchema.optional(),
  balanceAfterSatang: SatangSchema.optional(),
  manuallyAdjusted: z.boolean().optional(),
}).superRefine((payment, context) => {
  const accountingFields = [
    payment.balanceBeforeSatang,
    payment.interestSatang,
    payment.principalSatang,
    payment.balanceAfterSatang,
  ];
  const hasAccounting = accountingFields.some((value) => value !== undefined);
  if (!hasAccounting) {
    if (payment.manuallyAdjusted !== undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'ต้องมีรายละเอียดแยกยอดชำระหนี้', path: ['manuallyAdjusted'] });
    }
    return;
  }
  if (payment.kind !== 'debt' || accountingFields.some((value) => value === undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'ข้อมูลแยกยอดชำระหนี้ไม่ครบ', path: ['interestSatang'] });
    return;
  }
  if (
    BigInt(payment.interestSatang!) + BigInt(payment.principalSatang!) !== BigInt(payment.amountSatang)
  ) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'ยอดชำระต้องเท่ากับดอกเบี้ยรวมเงินต้น', path: ['amountSatang'] });
  }
  if (payment.balanceBeforeSatang! - payment.principalSatang! !== payment.balanceAfterSatang) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'ยอดหลังชำระต้องเท่ากับยอดก่อนหักเงินต้น', path: ['balanceAfterSatang'] });
  }
});
export type PaymentRecord = z.infer<typeof PaymentRecordSchema>;

export const DebtKindSchema = z.enum(['credit-card', 'loan', 'installment']);
export const InterestMethodSchema = z.enum(['flat', 'reducing']);

export const DebtSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1),
    kind: DebtKindSchema,
    outstandingSatang: SatangSchema,
    totalSatang: PositiveSatangSchema,
    minPaymentSatang: PositiveSatangSchema,
    dueDate: IsoDateSchema,
    lastPaidDate: IsoDateSchema.optional(),
    category: z.string().trim().min(1).optional(),
    subcategory: z.string().trim().min(1).optional(),
    bankCode: z.string().min(1),
    annualInterestRateBps: z.number().int().min(0).max(100_000).default(0),
    interestMethod: InterestMethodSchema.default('reducing'),
    interestCalibration: z.object({
      balanceSatang: PositiveSatangSchema,
      interestSatang: SatangSchema,
    }).optional(),
    installmentsTotal: z.number().int().min(1).max(600).optional(),
    installmentsPaid: z.number().int().nonnegative().optional(),
  })
  .refine((debt) => debt.outstandingSatang <= debt.totalSatang, {
    message: 'ยอดคงเหลือต้องไม่เกินวงเงินหรือยอดตั้งต้น',
    path: ['outstandingSatang'],
  })
  .superRefine((debt, context) => {
    if (debt.installmentsPaid !== undefined && debt.installmentsTotal === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ระบุจำนวนงวดทั้งหมดก่อนระบุจำนวนงวดที่ชำระแล้ว',
        path: ['installmentsTotal'],
      });
    } else if (
      debt.installmentsTotal !== undefined &&
      debt.installmentsPaid !== undefined &&
      debt.installmentsPaid > debt.installmentsTotal
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'จำนวนงวดที่ชำระแล้วต้องไม่เกินจำนวนงวดทั้งหมด',
        path: ['installmentsPaid'],
      });
    }
  });

export type Debt = z.infer<typeof DebtSchema>;
export type DebtKind = z.infer<typeof DebtKindSchema>;
export type InterestMethod = z.infer<typeof InterestMethodSchema>;

export const DebtPaymentInputSchema = z.object({
  amountSatang: PositiveSatangSchema,
  adjustment: z.object({
    interestSatang: SatangSchema,
    principalSatang: SatangSchema,
    remainingBalanceSatang: SatangSchema,
  }).strict().optional(),
}).strict();
export type DebtPaymentInput = z.infer<typeof DebtPaymentInputSchema>;

export const StatementSchema = z
  .object({
    id: z.string().min(1),
    debtId: z.string().min(1),
    cycleMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    closingDate: IsoDateSchema,
    dueDate: IsoDateSchema,
    balanceSatang: PositiveSatangSchema,
    minimumPaymentSatang: PositiveSatangSchema,
    paidSatang: SatangSchema.default(0),
  })
  .refine((statement) => statement.minimumPaymentSatang <= statement.balanceSatang, {
    message: 'ยอดขั้นต่ำต้องไม่เกินยอดใบแจ้งยอด',
    path: ['minimumPaymentSatang'],
  })
  .refine((statement) => statement.paidSatang <= statement.balanceSatang, {
    message: 'ยอดที่ชำระแล้วต้องไม่เกินยอดใบแจ้งยอด',
    path: ['paidSatang'],
  })
  .refine((statement) => statement.cycleMonth === statement.closingDate.slice(0, 7), {
    message: 'รอบบิลต้องตรงกับเดือนวันที่ปิดยอด',
    path: ['cycleMonth'],
  })
  .refine((statement) => statement.dueDate >= statement.closingDate, {
    message: 'วันครบกำหนดต้องไม่ก่อนวันปิดยอด',
    path: ['dueDate'],
  });

export type Statement = z.infer<typeof StatementSchema>;

export const LoanCalculatorInputSchema = z.object({
  principalSatang: z.number().int().safe().positive().max(1_000_000_000_000),
  annualInterestRateBps: z.number().int().min(0).max(100_000),
  interestMethod: InterestMethodSchema.default('reducing'),
  termMonths: z.number().int().min(1).max(600),
});

export type LoanCalculatorInput = z.input<typeof LoanCalculatorInputSchema>;
type ParsedLoanCalculatorInput = z.output<typeof LoanCalculatorInputSchema>;

export interface LoanRepaymentRow {
  month: number;
  startingBalanceSatang: number;
  interestSatang: number;
  paymentSatang: number;
  endingBalanceSatang: number;
}

export interface LoanPlan {
  monthlyPaymentSatang: number;
  totalPaidSatang: number;
  totalInterestSatang: number;
  schedule: LoanRepaymentRow[];
}

function monthlyInterestSatang(balanceSatang: number, annualInterestRateBps: number): number {
  const numerator = BigInt(balanceSatang) * BigInt(annualInterestRateBps);
  return Number((numerator + 60_000n) / 120_000n);
}

function reducingPlanAtPayment(
  input: ParsedLoanCalculatorInput,
  monthlyPaymentSatang: number,
): LoanPlan | null {
  let balanceSatang = input.principalSatang;
  let totalPaidSatang = 0;
  let totalInterestSatang = 0;
  const schedule: LoanRepaymentRow[] = [];

  for (let month = 1; month <= input.termMonths && balanceSatang > 0; month += 1) {
    const startingBalanceSatang = balanceSatang;
    const interestSatang = monthlyInterestSatang(balanceSatang, input.annualInterestRateBps);
    if (monthlyPaymentSatang <= interestSatang) return null;

    const paymentSatang = Math.min(monthlyPaymentSatang, balanceSatang + interestSatang);
    balanceSatang = balanceSatang + interestSatang - paymentSatang;
    totalPaidSatang += paymentSatang;
    totalInterestSatang += interestSatang;
    schedule.push({
      month,
      startingBalanceSatang,
      interestSatang,
      paymentSatang,
      endingBalanceSatang: balanceSatang,
    });
  }

  return balanceSatang === 0
    ? { monthlyPaymentSatang, totalPaidSatang, totalInterestSatang, schedule }
    : null;
}

function calculateFlatRatePlan(input: ParsedLoanCalculatorInput): LoanPlan {
  const interestNumerator =
    BigInt(input.principalSatang) *
    BigInt(input.annualInterestRateBps) *
    BigInt(input.termMonths);
  const totalInterestSatang = Number((interestNumerator + 60_000n) / 120_000n);
  const totalDueSatang = input.principalSatang + totalInterestSatang;
  const monthlyPaymentSatang = Math.ceil(totalDueSatang / input.termMonths);
  const monthlyInterestBase = Math.floor(totalInterestSatang / input.termMonths);
  const interestRemainder = totalInterestSatang % input.termMonths;
  let balanceSatang = input.principalSatang;
  let totalPaidSatang = 0;
  const schedule: LoanRepaymentRow[] = [];

  for (let month = 1; month <= input.termMonths && balanceSatang > 0; month += 1) {
    const startingBalanceSatang = balanceSatang;
    const interestSatang = monthlyInterestBase + (month <= interestRemainder ? 1 : 0);
    const paymentSatang = Math.min(monthlyPaymentSatang, balanceSatang + interestSatang);
    balanceSatang = Math.max(0, balanceSatang - (paymentSatang - interestSatang));
    totalPaidSatang += paymentSatang;
    schedule.push({
      month,
      startingBalanceSatang,
      interestSatang,
      paymentSatang,
      endingBalanceSatang: balanceSatang,
    });
  }

  return {
    monthlyPaymentSatang,
    totalPaidSatang,
    totalInterestSatang: schedule.reduce((sum, row) => sum + row.interestSatang, 0),
    schedule,
  };
}

/**
 * Calculates either flat-rate interest on the original principal or reducing-balance interest.
 * Interest and repayment amounts are rounded in integer satang.
 */
export function calculateLoanPlan(input: LoanCalculatorInput): LoanPlan | null {
  const parsed = LoanCalculatorInputSchema.safeParse(input);
  if (!parsed.success) return null;
  if (parsed.data.interestMethod === 'flat') return calculateFlatRatePlan(parsed.data);

  const firstInterestSatang = monthlyInterestSatang(
    parsed.data.principalSatang,
    parsed.data.annualInterestRateBps,
  );
  let low = 1;
  let high = parsed.data.principalSatang + firstInterestSatang;

  while (low < high) {
    const candidate = Math.floor((low + high) / 2);
    if (reducingPlanAtPayment(parsed.data, candidate)) high = candidate;
    else low = candidate + 1;
  }

  return reducingPlanAtPayment(parsed.data, low);
}

export function addCalendarMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const monthText = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dayText = String(Math.min(day, lastDay)).padStart(2, '0');
  return `${target.getUTCFullYear()}-${monthText}-${dayText}`;
}

export function calculateDebtInterestSatang(debt: Debt): number {
  const balanceSatang = debt.interestMethod === 'flat' ? debt.totalSatang : debt.outstandingSatang;
  if (debt.interestCalibration) {
    const estimated = (
      BigInt(balanceSatang) * BigInt(debt.interestCalibration.interestSatang) +
      BigInt(debt.interestCalibration.balanceSatang) / 2n
    ) / BigInt(debt.interestCalibration.balanceSatang);
    if (estimated > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError('Estimated debt interest exceeds the safe integer range');
    }
    return Number(estimated);
  }
  return monthlyInterestSatang(balanceSatang, debt.annualInterestRateBps);
}

export function calculateDebtPayment(
  debt: Debt,
  amountSatang: number,
): {
  paidSatang: number;
  interestSatang: number;
  principalSatang: number;
  remainingBalanceSatang: number;
} | null {
  if (!Number.isSafeInteger(amountSatang) || amountSatang <= 0 || debt.outstandingSatang <= 0) return null;

  const interestSatang = calculateDebtInterestSatang(debt);
  const maximumPayment = BigInt(debt.outstandingSatang) + BigInt(interestSatang);
  if (
    amountSatang < interestSatang ||
    BigInt(amountSatang) > maximumPayment
  ) return null;

  const principalSatang = Math.min(debt.outstandingSatang, amountSatang - interestSatang);
  return {
    paidSatang: amountSatang,
    interestSatang,
    principalSatang,
    remainingBalanceSatang: debt.outstandingSatang - principalSatang,
  };
}

export function calculateDebtPaymentFromBalance(
  balanceBeforeSatang: number,
  paidSatang: number,
  remainingBalanceSatang: number,
): { interestSatang: number; principalSatang: number; remainingBalanceSatang: number } | null {
  if (
    !Number.isSafeInteger(balanceBeforeSatang) || balanceBeforeSatang <= 0 ||
    !Number.isSafeInteger(paidSatang) || paidSatang <= 0 ||
    !Number.isSafeInteger(remainingBalanceSatang) || remainingBalanceSatang < 0 ||
    remainingBalanceSatang > balanceBeforeSatang
  ) return null;

  const principalSatang = balanceBeforeSatang - remainingBalanceSatang;
  if (principalSatang > paidSatang) return null;
  return {
    interestSatang: paidSatang - principalSatang,
    principalSatang,
    remainingBalanceSatang,
  };
}

export function payDebtOnce(
  debt: Debt,
  amountSatang = debt.minPaymentSatang,
  adjustment?: { interestSatang: number; principalSatang: number; remainingBalanceSatang: number },
) {
  const payment = adjustment
    ? Number.isSafeInteger(amountSatang) &&
      amountSatang > 0 &&
      debt.outstandingSatang > 0 &&
      Number.isSafeInteger(adjustment.interestSatang) &&
      adjustment.interestSatang >= 0 &&
      Number.isSafeInteger(adjustment.principalSatang) &&
      adjustment.principalSatang >= 0 &&
      Number.isSafeInteger(adjustment.remainingBalanceSatang) &&
      adjustment.remainingBalanceSatang >= 0 &&
      BigInt(adjustment.interestSatang) + BigInt(adjustment.principalSatang) === BigInt(amountSatang) &&
      adjustment.principalSatang <= debt.outstandingSatang &&
      adjustment.remainingBalanceSatang === debt.outstandingSatang - adjustment.principalSatang
      ? {
          paidSatang: amountSatang,
          interestSatang: adjustment.interestSatang,
          principalSatang: adjustment.principalSatang,
          remainingBalanceSatang: adjustment.remainingBalanceSatang,
        }
      : null
    : calculateDebtPayment(debt, amountSatang);
  if (!payment) {
    throw new RangeError('Debt payment breakdown is invalid or does not balance');
  }
  const cleared = payment.remainingBalanceSatang === 0;
  const interestBasisSatang = debt.interestMethod === 'flat' ? debt.totalSatang : debt.outstandingSatang;
  const installmentsPaid =
    debt.installmentsTotal !== undefined &&
    debt.installmentsPaid !== undefined &&
    amountSatang > 0
      ? cleared
        ? debt.installmentsTotal
        : Math.min(debt.installmentsTotal, debt.installmentsPaid + 1)
      : debt.installmentsPaid;
  return {
    ...payment,
    cleared,
    next: {
      ...debt,
      outstandingSatang: payment.remainingBalanceSatang,
      ...(adjustment && interestBasisSatang > 0
        ? {
            interestCalibration: {
              balanceSatang: interestBasisSatang,
              interestSatang: payment.interestSatang,
            },
          }
        : {}),
      installmentsPaid,
      dueDate: cleared ? debt.dueDate : addCalendarMonths(debt.dueDate, 1),
    },
  };
}

export const FinanceImportSchema = z.object({
  categories: CategorySchema.array(),
  paymentMethods: PaymentMethodSchema.array(),
  transactions: TransactionSchema.array(),
  budgets: BudgetSchema.array(),
  profileSettings: ProfileSettingsSchema.nullable(),
  recurringItems: RecurringItemSchema.array(),
  debts: DebtSchema.array(),
  statements: StatementSchema.array(),
  investmentPlans: InvestmentPlanSchema.array(),
  payments: PaymentRecordSchema.array(),
}).strict();
export type FinanceImport = z.infer<typeof FinanceImportSchema>;
