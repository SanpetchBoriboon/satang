// ponytail: mock in web -> swap for the transactions API once it exists
import { TransactionSchema } from '@expense-planner/shared';
import type { Transaction } from '@expense-planner/shared';
import { loadMockCollection, saveMockCollection } from './storage';
import { isMockup } from './mode';

export type { Transaction } from '@expense-planner/shared';

export const TRANSACTIONS_STORAGE_KEY = 'expense-planner:transactions';

export const SEED_TRANSACTIONS: Transaction[] = [
  { id: 't1', name: 'กาแฟ Amazon', category: 'อาหาร', subcategory: 'กาแฟ', date: '2026-12-21', amountSatang: -8_500 },
  { id: 't5', name: 'ค่าอาหารกลางวัน', category: 'อาหาร', subcategory: 'อาหารกลางวัน', date: '2026-12-21', amountSatang: -12_000 },
  { id: 't2', name: 'เงินเดือน', category: 'เงินเดือน', date: '2026-12-20', amountSatang: 5_200_000 },
  { id: 't6', name: 'BTS', category: 'เดินทาง', subcategory: 'BTS/MRT', date: '2026-12-20', amountSatang: -4_400 },
  { id: 't3', name: 'ค่าไฟฟ้า', category: 'สาธารณูปโภค', subcategory: 'ค่าไฟฟ้า', date: '2026-12-19', amountSatang: -124_300 },
  { id: 't4', name: 'Netflix', category: 'สมาชิกรายเดือน', subcategory: 'บริการสตรีมมิ่ง', date: '2026-12-18', amountSatang: -41_900 },
  { id: 't9', name: 'Spotify', category: 'สมาชิกรายเดือน', subcategory: 'บริการสตรีมมิ่ง', date: '2026-12-16', amountSatang: -15_900 },
  // ponytail: ตั้งใจไม่ระบุหมวดย่อย -> โชว์กรณี "ยังไม่ระบุหมวดย่อย" ในหน้างบ
  { id: 't8', name: 'Shopee', category: 'ช้อปปิ้ง', date: '2026-12-15', amountSatang: -89_000 },
  { id: 't10', name: 'ค่าเน็ต', category: 'สาธารณูปโภค', subcategory: 'ค่าเน็ต/มือถือ', date: '2026-12-14', amountSatang: -59_000 },
  { id: 't11', name: 'โบนัสประจำปี', category: 'โบนัส', date: '2026-12-10', amountSatang: 3_500_000 },
  { id: 't12', name: 'ค่าหมอ', category: 'สุขภาพ', subcategory: 'พบแพทย์', date: '2026-12-08', amountSatang: -150_000 },
  { id: 't7', name: 'ค่าห้อง', category: 'ที่อยู่อาศัย', subcategory: 'ค่าเช่า/ผ่อนบ้าน', date: '2026-12-05', amountSatang: -1_200_000 },
  { id: 't13', name: 'คอร์สออนไลน์', category: 'การศึกษา', subcategory: 'คอร์สเรียน', date: '2026-12-03', amountSatang: -129_000 },
  { id: 't14', name: 'ดอกเบี้ยเงินฝาก', category: 'ดอกเบี้ย', date: '2026-12-01', amountSatang: 3_250 },
];

export const loadTransactions = () =>
  loadMockCollection(TRANSACTIONS_STORAGE_KEY, 'รายการ', TransactionSchema, isMockup ? SEED_TRANSACTIONS : []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveTransactions = (items: Transaction[]) =>
  saveMockCollection(TRANSACTIONS_STORAGE_KEY, TransactionSchema, items);
