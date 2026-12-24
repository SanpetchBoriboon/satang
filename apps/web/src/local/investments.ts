// ponytail: browser storage -> replace with investments API
import { InvestmentPlanSchema } from '@expense-planner/shared';
import type { InvestmentPlan } from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';

export const INVESTMENTS_STORAGE_KEY = 'expense-planner:investments';
const EMPTY_PLANS: InvestmentPlan[] = [];
export const loadInvestmentPlans = () => loadLocalCollection(INVESTMENTS_STORAGE_KEY, 'แผนลงทุน', InvestmentPlanSchema, EMPTY_PLANS);
export const saveInvestmentPlans = (plans: InvestmentPlan[]) => saveLocalCollection(INVESTMENTS_STORAGE_KEY, InvestmentPlanSchema, plans);
