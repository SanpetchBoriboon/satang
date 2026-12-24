import { describe, expect, it } from 'vitest';
import { th } from '../src/i18n/th';

describe('Thai messages', () => {
  it('includes budget amounts and indicates overspending when applicable', () => {
    expect(th.dashboard.budgetValue('฿12.00', '฿10.00', true)).toBe('฿12.00 จาก ฿10.00 เกินงบ');
    expect(th.dashboard.budgetValue('฿5.00', '฿10.00', false)).toBe('฿5.00 จาก ฿10.00');
  });

  it('preserves payment details and the manual adjustment indicator', () => {
    expect(th.dashboard.paymentDetails('฿1.00', '฿9.00', '฿20.00 → ฿11.00', true))
      .toBe('ดอกเบี้ย ฿1.00 · ตัดต้น ฿9.00 · ยอด ฿20.00 → ฿11.00 · ปรับเอง');
    expect(th.toast.loadFailed('รายการ')).toBe('โหลดรายการไม่สำเร็จ');
  });
});
