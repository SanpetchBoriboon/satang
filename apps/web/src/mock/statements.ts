// ponytail: statement mock -> replace with the Phase B4 statements API.

import { StatementSchema } from '@expense-planner/shared';
import type { Statement } from '@expense-planner/shared';
import { loadMockCollection, saveMockCollection } from './storage';
import { isMockup } from './mode';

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

export const loadStatements = () =>
  loadMockCollection(STORAGE_KEY, 'ใบแจ้งยอด', StatementSchema, isMockup ? STATEMENTS : []);

/** false = local storage write failed or data did not match the shared statement schema. */
export const saveStatements = (items: Statement[]) =>
  saveMockCollection(STORAGE_KEY, StatementSchema, items);
