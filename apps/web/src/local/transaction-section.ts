import { DEBTS_STORAGE_KEY, SOURCES_STORAGE_KEY, loadDebts, loadPaymentSources } from './finance';
import { INVESTMENTS_STORAGE_KEY, loadInvestmentPlans } from './investments';
import { storageKey } from './mode';
import { RECURRING_STORAGE_KEY, loadRecurring } from './recurring';
import { TRANSACTIONS_STORAGE_KEY, loadTransactions } from './transactions';

// ponytail: cache validated localStorage snapshots for these tabs -> use API query invalidation when available.
function preloadCollection<T>(key: string, load: () => Promise<T>) {
  let cached: { raw: string | null; value: T } | undefined;
  let generation = 0;

  async function loadCurrent(): Promise<T> {
    const raw = localStorage.getItem(storageKey(key));
    if (cached && cached.raw === raw) return structuredClone(cached.value);
    const currentGeneration = generation;
    const value = await load();
    if (raw !== localStorage.getItem(storageKey(key))) return loadCurrent();
    if (currentGeneration === generation) cached = { raw, value: structuredClone(value) };
    return value;
  }

  return {
    load: loadCurrent,
    clear() {
      cached = undefined;
      generation++;
    },
  };
}

const transactions = preloadCollection(TRANSACTIONS_STORAGE_KEY, loadTransactions);
const recurring = preloadCollection(RECURRING_STORAGE_KEY, loadRecurring);
const debts = preloadCollection(DEBTS_STORAGE_KEY, loadDebts);
const sources = preloadCollection(SOURCES_STORAGE_KEY, loadPaymentSources);
const investments = preloadCollection(INVESTMENTS_STORAGE_KEY, loadInvestmentPlans);

export const loadSectionTransactions = transactions.load;
export const loadSectionRecurring = recurring.load;
export const loadSectionDebts = debts.load;
export const loadSectionSources = sources.load;
export const loadSectionInvestments = investments.load;

export const sectionCollections = [
  { label: 'รายการ', ...transactions },
  { label: 'รายการประจำ', ...recurring },
  { label: 'หนี้', ...debts },
  { label: 'วิธีจ่าย', ...sources },
  { label: 'แผนลงทุน', ...investments },
];
