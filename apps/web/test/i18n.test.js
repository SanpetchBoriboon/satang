import { afterEach, describe, expect, it } from 'vitest';
import { displayName, setLang } from '../src/i18n';
import { messages } from '../src/i18n/messages';
import { CYCLE_LABEL, PAYMENT_KIND_LABEL, paymentProviderName, transactionSearchSuggestions } from '../src/lib/finance';

afterEach(() => setLang('th'));

describe('Thai messages', () => {
  it('includes budget amounts and indicates overspending when applicable', () => {
    expect(messages.dashboard.budgetValue('฿12.00', '฿10.00', true)).toBe('฿12.00 จาก ฿10.00 เกินงบ');
    expect(messages.dashboard.budgetValue('฿5.00', '฿10.00', false)).toBe('฿5.00 จาก ฿10.00');
  });

  it('preserves payment details and the manual adjustment indicator', () => {
    expect(messages.dashboard.paymentDetails('฿1.00', '฿9.00', '฿20.00 → ฿11.00', true))
      .toBe('ดอกเบี้ย ฿1.00 · เงินต้น ฿9.00 · ยอดคงเหลือ ฿20.00 → ฿11.00 · ปรับเอง');
    expect(messages.toast.loadFailed('รายการ')).toBe('โหลดรายการไม่สำเร็จ');
    expect(PAYMENT_KIND_LABEL.paylater).toBe('จ่ายทีหลัง');
    expect(messages.dashboard.dueDate('25 ธ.ค.')).toBe('ครบกำหนดวันที่ 25 ธ.ค.');
  });
});

describe('English', () => {
  it('follows a language switch made after import, keeping custom names', () => {
    setLang('en');
    expect(messages.common.save).toBe('Save');
    expect(CYCLE_LABEL.monthly).toBe('Monthly');
    expect(PAYMENT_KIND_LABEL.paylater).toBe('Pay Later');
    expect(displayName('อาหาร')).toBe('Food');
    expect(displayName('ข้าวแมว')).toBe('ข้าวแมว');
  });
});

it('displays the payment provider in the selected language and preserves unknown codes', () => {
  expect(paymentProviderName('SCB')).toBe('ธนาคารไทยพาณิชย์');
  setLang('en');
  expect(paymentProviderName('SCB')).toBe('Siam Commercial Bank');
  expect(paymentProviderName('SPAYLATER')).toBe('Shopee Pay Later');
  expect(paymentProviderName('OTHER')).toBe('OTHER');
});

it('suggests unique matching names and categories for the selected transaction type', () => {
  const items = [
    { name: 'Coffee', category: 'อาหาร', subcategory: 'กาแฟ', amountSatang: -100 },
    { name: 'Coffee', category: 'อาหาร', amountSatang: -200 },
    { name: 'Salary', category: 'เงินเดือน', amountSatang: 300 },
  ];
  expect(transactionSearchSuggestions(items, 'expense', ' COF ')).toEqual(['Coffee']);
  expect(transactionSearchSuggestions(items, 'income', 'coffee')).toEqual([]);
  expect(transactionSearchSuggestions(items, 'all', 'กาแฟ')).toEqual(['กาแฟ']);
  setLang('en');
  expect(transactionSearchSuggestions(items, 'expense', 'food')).toEqual(['Food']);
  expect(transactionSearchSuggestions(items, 'expense', 'อาหาร')).toEqual(['อาหาร']);
});
