import { describe, expect, it } from 'vitest';
import { remainingAfterPayment } from './index';

describe('remainingAfterPayment', () => {
  it('หักยอดคงเหลือตามค่างวด', () => {
    expect(remainingAfterPayment(1_500_000, 250_000)).toBe(1_250_000);
  });

  it('จ่ายพอดีงวดสุดท้าย -> เหลือ 0 (ชำระครบ)', () => {
    expect(remainingAfterPayment(250_000, 250_000)).toBe(0);
  });

  it('จ่ายเกินยอดคงเหลือ -> ไม่ติดลบ', () => {
    expect(remainingAfterPayment(320_500, 845_000)).toBe(0);
  });

  it('คืนค่าเป็นจำนวนเต็มสตางค์เสมอ', () => {
    expect(Number.isInteger(remainingAfterPayment(3_240_000, 845_000))).toBe(true);
  });
});
