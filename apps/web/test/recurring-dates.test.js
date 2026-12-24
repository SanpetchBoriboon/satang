import { describe, expect, it } from 'vitest';
import { isDueByMonth, recurringOccurrenceIn } from '../src/lib/date';

describe('recurring due dates', () => {
  it('does not project a payment before its next due month', () => {
    expect(recurringOccurrenceIn('2027-01-15', 'monthly', 2026, 12)).toBeNull();
    expect(recurringOccurrenceIn('2027-01-15', 'monthly', 2027, 1)).toBe('2027-01-15');
    expect(recurringOccurrenceIn('2027-01-15', 'monthly', 2027, 2)).toBe('2027-02-15');
  });

  it('handles annual cycles and short months without shifting the due date', () => {
    expect(recurringOccurrenceIn('2028-02-29', 'yearly', 2027, 2)).toBeNull();
    expect(recurringOccurrenceIn('2028-02-29', 'yearly', 2028, 3)).toBeNull();
    expect(recurringOccurrenceIn('2028-02-29', 'yearly', 2029, 2)).toBe('2029-02-28');
    expect(recurringOccurrenceIn('2028-01-31', 'monthly', 2028, 2)).toBe('2028-02-29');
  });

  it('includes current and overdue months but not future months on the dashboard', () => {
    expect(isDueByMonth('2026-11-30', '2026-12-25')).toBe(true);
    expect(isDueByMonth('2026-12-31', '2026-12-25')).toBe(true);
    expect(isDueByMonth('2027-01-01', '2026-12-25')).toBe(false);
  });
});
