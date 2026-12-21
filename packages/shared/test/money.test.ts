import { describe, expect, it } from 'vitest';
import { formatTHB, parseTHB } from '../src/index';

describe('formatTHB', () => {
  it('always shows 2 decimals', () => {
    expect(formatTHB(0)).toBe('฿0.00');
    expect(formatTHB(5)).toBe('฿0.05');
    expect(formatTHB(120_00)).toBe('฿120.00');
  });

  it('groups thousands and keeps the sign', () => {
    expect(formatTHB(4_821_350)).toBe('฿48,213.50');
    expect(formatTHB(-8_500)).toBe('-฿85.00');
  });

  it('stays exact on large amounts', () => {
    expect(formatTHB(99_999_999_999)).toBe('฿999,999,999.99');
  });
});

describe('parseTHB', () => {
  it('converts baht input into integer satang', () => {
    expect(parseTHB('120')).toBe(120_00);
    expect(parseTHB('120.5')).toBe(120_50);
    expect(parseTHB('0.05')).toBe(5);
    expect(parseTHB('1,200.50')).toBe(1_200_50);
    expect(parseTHB(' 12 ')).toBe(12_00);
  });

  it('rejects anything that is not a plain amount', () => {
    for (const bad of ['', '  ', 'abc', '-5', '1.234', '1..2', '1.2.3', '๑๒', '1e3']) {
      expect(parseTHB(bad), bad).toBeNull();
    }
  });

  it('round-trips with formatTHB', () => {
    for (const satang of [0, 5, 120_00, 4_821_350, 99_999_999_999]) {
      expect(parseTHB(formatTHB(satang).replace('฿', ''))).toBe(satang);
    }
  });
});
