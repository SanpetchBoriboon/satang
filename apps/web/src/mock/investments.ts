// ponytail: mock in web -> replace with investments API
import { InvestmentPlanSchema } from '@expense-planner/shared';
import type { InvestmentPlan, Transaction } from '@expense-planner/shared';
import { addMonths, todayISO } from '@/lib/date';
import { loadMockCollection, saveMockCollection } from './storage';
import { loadTransactions, saveTransactions } from './transactions';

export const INVESTMENTS_STORAGE_KEY = 'expense-planner:investments';
const EMPTY_PLANS: InvestmentPlan[] = [];
const SAMPLE_PREFIX = 'sample-investment-';

// ponytail: sample IDs identify removable demo data -> replace with explicit API metadata
const sampleId = () => `${SAMPLE_PREFIX}${crypto.randomUUID()}`;
export const hasSampleInvestments = (plans: InvestmentPlan[], transactions: Transaction[]) =>
  plans.some((plan) => plan.id.startsWith(SAMPLE_PREFIX)) ||
  transactions.some((transaction) => transaction.id.startsWith(SAMPLE_PREFIX));

export const loadInvestmentPlans = () => loadMockCollection(INVESTMENTS_STORAGE_KEY, 'แผนลงทุน', InvestmentPlanSchema, EMPTY_PLANS);
export const saveInvestmentPlans = (plans: InvestmentPlan[]) => saveMockCollection(INVESTMENTS_STORAGE_KEY, InvestmentPlanSchema, plans);

export async function createSampleInvestments(): Promise<{ plans: InvestmentPlan[]; transactions: Transaction[] }> {
  const [existingPlans, existingTransactions] = await Promise.all([loadInvestmentPlans(), loadTransactions()]);
  if (existingPlans.length > 0) throw new Error('มีแผนลงทุนแล้ว จึงไม่ได้เพิ่มข้อมูลตัวอย่าง');
  if (hasSampleInvestments(existingPlans, existingTransactions)) {
    throw new Error('ยังมีรายจ่ายตัวอย่างอยู่ กรุณาลบข้อมูลตัวอย่างก่อน');
  }

  const today = todayISO();
  const previousMonth = addMonths(today, -1);
  const retirementId = sampleId();
  const savingsId = sampleId();
  const samples: InvestmentPlan[] = [
    {
      id: retirementId,
      name: 'ตัวอย่าง · ลงทุนระยะยาว',
      goalSatang: 100_000_00,
      monthlySatang: 5_000_00,
      monthlyDay: 5,
      valuations: [{ date: today, valueSatang: 10_300_00 }],
    },
    {
      id: savingsId,
      name: 'ตัวอย่าง · กองทุนสำรอง',
      goalSatang: 30_000_00,
      monthlySatang: 2_000_00,
      monthlyDay: 20,
      valuations: [{ date: today, valueSatang: 1_900_00 }],
    },
  ];
  const sampleTransactions: Transaction[] = [
    { id: sampleId(), name: 'ลงทุน ตัวอย่าง · ลงทุนระยะยาว', category: 'ลงทุน', date: previousMonth, amountSatang: -5_000_00, investmentPlanId: retirementId },
    { id: sampleId(), name: 'ลงทุน ตัวอย่าง · ลงทุนระยะยาว', category: 'ลงทุน', date: today, amountSatang: -5_000_00, investmentPlanId: retirementId },
    { id: sampleId(), name: 'ลงทุน ตัวอย่าง · กองทุนสำรอง', category: 'ลงทุน', date: today, amountSatang: -2_000_00, investmentPlanId: savingsId },
  ];
  const plans = [...existingPlans, ...samples];
  const transactions = [...sampleTransactions, ...existingTransactions];
  if (!await saveInvestmentPlans(plans)) throw new Error('บันทึกแผนตัวอย่างไม่สำเร็จ ไม่มีการเพิ่มรายจ่าย');
  if (!await saveTransactions(transactions)) {
    let restored = false;
    try {
      const currentPlans = await loadInvestmentPlans();
      restored = await saveInvestmentPlans(currentPlans.filter((plan) => !samples.some((sample) => sample.id === plan.id)));
    } catch {
      throw new Error('บันทึกรายจ่ายตัวอย่างไม่สำเร็จ และไม่สามารถตรวจสอบแผนที่บันทึกไปแล้ว กรุณารีเฟรชและตรวจสอบ');
    }
    if (!restored) throw new Error('บันทึกรายจ่ายตัวอย่างไม่สำเร็จ แต่แผนตัวอย่างยังคงอยู่ กรุณารีเฟรชและลบแผนตัวอย่าง');
    throw new Error('บันทึกรายจ่ายตัวอย่างไม่สำเร็จ จึงยกเลิกการเพิ่มแผนตัวอย่างแล้ว');
  }
  return { plans, transactions };
}

export async function removeSampleInvestments(): Promise<{ plans: InvestmentPlan[]; transactions: Transaction[] }> {
  const [existingPlans, existingTransactions] = await Promise.all([loadInvestmentPlans(), loadTransactions()]);
  const samples = existingPlans.filter((plan) => plan.id.startsWith(SAMPLE_PREFIX));
  const plans = existingPlans.filter((plan) => !plan.id.startsWith(SAMPLE_PREFIX));
  const transactions = existingTransactions.filter((transaction) => !transaction.id.startsWith(SAMPLE_PREFIX));
  if (samples.length && !await saveInvestmentPlans(plans)) throw new Error('ลบแผนตัวอย่างไม่สำเร็จ ไม่มีการลบรายจ่าย');
  if (!await saveTransactions(transactions)) {
    if (samples.length) {
      try {
        const currentPlans = await loadInvestmentPlans();
        if (!await saveInvestmentPlans([...currentPlans, ...samples])) {
          throw new Error('restore failed');
        }
      } catch {
        throw new Error('ลบรายจ่ายตัวอย่างไม่สำเร็จ และไม่สามารถคืนแผนตัวอย่าง กรุณารีเฟรชและตรวจสอบ');
      }
    }
    throw new Error('ลบรายจ่ายตัวอย่างไม่สำเร็จ จึงยกเลิกการลบแผนตัวอย่างแล้ว');
  }
  return { plans, transactions };
}
