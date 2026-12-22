// ponytail: statement mock -> replace with the Phase B4 statements API.

import { StatementSchema } from '@expense-planner/shared';
import type { Statement } from '@expense-planner/shared';

export type { Statement } from '@expense-planner/shared';

export const STATEMENTS: Statement[] = [
  {
    id: 's-kbank-2026-12',
    debtId: 'd-kbank',
    cycleMonth: '2026-12',
    closingDate: '2026-12-01',
    dueDate: '2026-12-25',
    balanceSatang: 845_000,
    minimumPaymentSatang: 84_500,
    paidSatang: 0,
  },
  {
    id: 's-scb-2026-12',
    debtId: 'd-scb',
    cycleMonth: '2026-12',
    closingDate: '2026-12-01',
    dueDate: '2026-12-22',
    balanceSatang: 320_500,
    minimumPaymentSatang: 32_050,
    paidSatang: 0,
  },
  {
    id: 's-kbank-2026-11',
    debtId: 'd-kbank',
    cycleMonth: '2026-11',
    closingDate: '2026-11-01',
    dueDate: '2026-11-25',
    balanceSatang: 625_000,
    minimumPaymentSatang: 62_500,
    paidSatang: 625_000,
  },
];

const STORAGE_KEY = 'expense-planner:statements-v1';

export function loadStatements(): Statement[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = StatementSchema.array().safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** false = local storage write failed or data did not match the shared statement schema. */
export function saveStatements(items: Statement[]): boolean {
  try {
    const parsed = StatementSchema.array().safeParse(items);
    if (!parsed.success) return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data));
    return true;
  } catch {
    return false;
  }
}
