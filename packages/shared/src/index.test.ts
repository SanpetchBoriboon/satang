import { describe, expect, it } from 'vitest';
import { remainingAfterPayment, splitExtraPayment } from './index';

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

describe('splitExtraPayment', () => {
  it('แยกค่างวดกับส่วนที่จ่ายเพิ่ม (ขั้นต่ำ 2,440 จ่าย 2,500 -> เพิ่ม 60)', () => {
    expect(splitExtraPayment(5_000_000, 244_000, 250_000)).toEqual({
      installmentSatang: 244_000,
      extraSatang: 6_000,
    });
  });

  it('จ่ายเท่าค่างวดพอดี -> เพิ่ม 0', () => {
    expect(splitExtraPayment(5_000_000, 244_000, 244_000)).toEqual({
      installmentSatang: 244_000,
      extraSatang: 0,
    });
  });

  it('โป๊ะปิดยอดทั้งหมด', () => {
    expect(splitExtraPayment(1_000_000, 244_000, 1_000_000)).toEqual({
      installmentSatang: 244_000,
      extraSatang: 756_000,
    });
  });

  it('งวดสุดท้ายยอดเหลือน้อยกว่าค่างวด -> ค่างวด = ยอดคงเหลือ', () => {
    expect(splitExtraPayment(100_000, 244_000, 100_000)).toEqual({
      installmentSatang: 100_000,
      extraSatang: 0,
    });
  });

  it('จ่ายน้อยกว่าค่างวด / เกินยอดคงเหลือ / ไม่ใช่จำนวนเต็มสตางค์ -> null', () => {
    expect(splitExtraPayment(5_000_000, 244_000, 243_999)).toBeNull();
    expect(splitExtraPayment(1_000_000, 244_000, 1_000_001)).toBeNull();
    expect(splitExtraPayment(5_000_000, 244_000, 250_000.5)).toBeNull();
  });
});
