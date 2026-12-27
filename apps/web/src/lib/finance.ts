import { PayToSchema, THAI_BANKS } from '@expense-planner/shared';
import type { Category, DebtKind, PaymentMethod, PaymentRecord, PayTo, RecurringItem, Transaction } from '@expense-planner/shared';
import { displayName, t } from '../i18n';
import { messages } from '../i18n/messages';

/** หมวดย่อยของหมวดหลักหนึ่ง — ว่าง = หมวดนี้ไม่มีหมวดย่อย ตั้งงบเองได้ */
export const subCategoriesOf = (parent: string, categories: Category[]): Category[] =>
  categories.filter((cat) => cat.parent === parent);

export function transactionSearchSuggestions(items: Transaction[], filter: 'all' | 'expense' | 'income', query: string): string[] {
  const q = query.trim().toLowerCase();
  const options = items
    .filter((tx) => filter === 'all' || (filter === 'expense' ? tx.amountSatang < 0 : tx.amountSatang > 0))
    .flatMap((tx) => [
      tx.name, tx.category, displayName(tx.category),
      ...(tx.subcategory ? [tx.subcategory, displayName(tx.subcategory)] : []),
    ]);
  return [...new Set(options)].filter((option) => option.toLowerCase().includes(q));
}

const countDigits = (text: string) => (text.match(/\p{Decimal_Number}/gu) ?? []).length;

/** เลขบัญชี/บัตรสำหรับแสดงผล — เหลือ 4 ตัวท้าย เช่น `•••• 4455`; ค่าที่ไม่ใช่ตัวเลขคืนค่าเดิม */
export function maskDetail(detail: string): string {
  const digits = detail.match(/\p{Decimal_Number}/gu) ?? [];
  return digits.length >= 4 ? `•••• ${digits.slice(-4).join('')}` : detail;
}

export const cardName = ({ name, detail }: PaymentMethod) => `${displayName(name)}${detail ? ` ${maskDetail(detail)}` : ''}`;

/** รายการที่ชำระพร้อมกันของบัตรหนึ่งใบ */
export interface CardPaymentGroup<T extends Transaction = Transaction> {
  id: string;
  date: string;
  totalSatang: number;
  items: T[];
}

/** ยุบรายการที่ชำระบัตรพร้อมกันเหลือแถวเดียว ยอดและรายการมาจากทั้งการชำระ (`all`) ไม่ใช่เฉพาะแถวที่ค้นเจอ */
export function groupCardPayments<T extends Transaction>(rows: T[], all: T[]): (T | CardPaymentGroup<T>)[] {
  const seen = new Set<string>();
  return rows.flatMap((row): (T | CardPaymentGroup<T>)[] => {
    const id = row.cardPaymentId;
    if (!id) return [row];
    if (seen.has(id)) return [];
    seen.add(id);
    const items = all.filter((item) => item.cardPaymentId === id);
    return [{ id, date: row.date, totalSatang: items.reduce((sum, item) => sum + item.amountSatang, 0), items }];
  });
}

/** ปิดเลขเต็มก่อนออกจากเบราว์เซอร์ และไม่ยอมส่งรหัสความปลอดภัยของบัตร */
export function maskPaymentMethod<T extends PaymentMethod>(method: T): T {
  if ([method.name, method.detail ?? '', method.bankCode ?? ''].some((value) => /cvv|cvc|security code|รหัสหลังบัตร/i.test(value))) {
    throw new Error(t('วิธีจ่ายมีข้อมูลรหัสความปลอดภัยของบัตร จึงไม่ส่งไปยังระบบ', 'This payment method contains a card security code, so it was not sent'));
  }
  let hidden = countDigits(method.name) - 4;
  return {
    ...method,
    name: method.name.replace(/\p{Decimal_Number}/gu, (digit) => (hidden-- > 0 ? '•' : digit)),
    detail: method.detail && countDigits(method.detail) > 4 ? maskDetail(method.detail) : method.detail,
  };
}

/** ลำดับการจัดกลุ่มวิธีจ่ายตามชนิด */
export const PAYMENT_KIND_ORDER: PaymentMethod['kind'][] = ['card', 'account', 'cash', 'transfer', 'paylater'];

export const PAYMENT_KIND_LABEL: Record<PaymentMethod['kind'], string> = {
  get card() { return t('บัตรเครดิต', 'Credit card'); },
  get account() { return t('ธนาคาร', 'Bank'); },
  get cash() { return t('เงินสด', 'Cash'); },
  get transfer() { return t('พร้อมเพย์', 'PromptPay'); },
  get paylater() { return t('จ่ายทีหลัง', 'Pay Later'); },
};

/** หมวดของภาระหนี้ — ฟอร์มรายการปกติและรายการประจำไม่ให้เลือก
 * ponytail: เทียบด้วยชื่อ ถ้าผู้ใช้เปลี่ยนชื่อหมวดจะกลับมาแสดง -> ใส่ flag ที่ Category */
export const DEBT_CATEGORY = 'ผ่อนชำระ';

/** ประวัติชำระเป็นของหนี้หรือรายการประจำ */
export const PAYMENT_RECORD_LABEL: Record<PaymentRecord['kind'], string> = {
  get debt() { return messages.paymentKind.debt; },
  get subscription() { return messages.paymentKind.subscription; },
};

export const DEBT_KIND_LABEL: Record<DebtKind, string> = {
  get 'credit-card'() { return t('บัตรเครดิต', 'Credit card'); },
  get loan() { return t('สินเชื่อ', 'Loan'); },
  get installment() { return t('ผ่อนชำระ', 'Installment'); },
};

export const CYCLE_LABEL: Record<RecurringItem['cycle'], string> = {
  get monthly() { return t('รายเดือน', 'Monthly'); },
  get yearly() { return t('รายปี', 'Yearly'); },
};

/** ผู้ให้บริการ "จ่ายทีหลัง" (BNPL) — ไม่ใช่ธนาคาร แต่เป็นปลายทางที่ต้องชำระ */
export const PAY_LATER: PayTo[] = PayToSchema.array().parse([
  { code: 'SPAYLATER', name: 'Shopee Pay Later', color: '#ee4d2d' },
  { code: 'LAZPAYLATER', name: 'Lazada PayLater', color: '#0f146d' },
  { code: 'GRABPAYLATER', name: 'Grab PayLater', color: '#00b14f' },
  { code: 'ATOME', name: 'Atome', color: '#f04e5c' },
]);

export const INSTALLMENT_PROVIDERS: PayTo[] = PayToSchema.array().parse([
  { code: 'THEONE', name: 'The One', color: '#333333' },
  { code: 'UMEPLUS', name: 'Umeplus', color: '#6b7280' },
  { code: 'UNKNOWN', name: 'ไม่ระบุผู้ให้บริการ', color: '#9ca3af' },
  { code: 'LINKBK', name: 'LinkBK', color: '#00a2e8' },
]);

/** หาปลายทางจากรหัส (ธนาคาร + จ่ายทีหลัง) — ใช้แสดงจุดสีแบรนด์ */
export const PAY_TO_BY_CODE = new Map<string, PayTo>(
  [...THAI_BANKS, ...PAY_LATER, ...INSTALLMENT_PROVIDERS].map((p) => [p.code, { code: p.code, name: p.name, color: p.color }] as const),
);

export const paymentProviderName = (code: string) => displayName(PAY_TO_BY_CODE.get(code)?.name ?? code);

export const TRANSACTION_PAYMENT_LABEL: Record<NonNullable<Transaction['paymentKind']>, string> = {
  get transfer() { return t('โอน', 'Transfer'); },
  get cash() { return t('เงินสด', 'Cash'); },
  get card() { return t('บัตรเครดิต', 'Credit card'); },
  get paylater() { return t('จ่ายทีหลัง', 'Pay Later'); },
};

/** ต่อท้ายบรรทัดหมวดหมู่ของรายการ เช่น ` · โอน · ธนาคารกสิกรไทย`; ไม่ได้ระบุ = ว่าง */
export const paymentSuffix = ({ paymentKind, bankCode }: Pick<Transaction, 'paymentKind' | 'bankCode'>) =>
  [paymentKind && TRANSACTION_PAYMENT_LABEL[paymentKind], bankCode && paymentProviderName(bankCode)]
    .filter(Boolean).map((part) => ` · ${part}`).join('');
