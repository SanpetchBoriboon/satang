import { THAI_BANKS } from '@expense-planner/shared';

export type Lang = 'th' | 'en';
export const LANG_KEY = 'lang';

// Stays 'th' on the server; the browser switches it once in Providers, then remounts the tree.
let lang: Lang = 'th';
export const getLang = () => lang;
export const setLang = (next: Lang) => { lang = next; };

/** Call during render or inside a handler, never at module scope (the language is not known yet). */
export const t = (thai: string, english: string) => (lang === 'en' ? english : thai);

export const locale = () => t('th-TH', 'en-GB');

const ENGLISH_NAMES = new Map<string, string>([
  ...THAI_BANKS.map((bank) => [bank.name, bank.nameEn] as const),
  ['อาหาร', 'Food'], ['กาแฟ', 'Coffee'], ['อาหารกลางวัน', 'Lunch'], ['ซื้อกับข้าว', 'Groceries'],
  ['เดินทาง', 'Transport'], ['รถเมล์/วิน', 'Bus/Motorbike taxi'], ['น้ำมัน', 'Fuel'],
  ['ที่อยู่อาศัย', 'Housing'], ['ค่าเช่า/ผ่อนบ้าน', 'Rent/Mortgage'], ['ค่าส่วนกลาง', 'Common fees'],
  ['สาธารณูปโภค', 'Utilities'], ['ค่าไฟฟ้า', 'Electricity'], ['ค่าน้ำ', 'Water'], ['ค่าเน็ต/มือถือ', 'Internet/Mobile'],
  ['ช้อปปิ้ง', 'Shopping'], ['ของใช้ในบ้าน', 'Household items'], ['เสื้อผ้า', 'Clothing'], ['อุปกรณ์ไอที', 'IT equipment'],
  ['สุขภาพ', 'Health'], ['ค่ายา', 'Medicine'], ['พบแพทย์', 'Doctor visits'], ['ประกันสุขภาพ', 'Health insurance'],
  ['สมาชิกรายเดือน', 'Subscriptions'], ['บริการสตรีมมิ่ง', 'Streaming'], ['แอป/ซอฟต์แวร์', 'Apps/Software'],
  ['การศึกษา', 'Education'], ['คอร์สเรียน', 'Courses'], ['หนังสือ', 'Books'],
  ['ลงทุน', 'Investment'], ['ภาษีและประกันสังคม', 'Tax & social security'], ['ชีวิตประจำวัน', 'Daily life'],
  ['ผ่อนชำระ', 'Installments'], ['บริจาค', 'Donations'], ['อื่น ๆ', 'Other'],
  ['เงินเดือน', 'Salary'], ['โบนัส', 'Bonus'], ['ดอกเบี้ย', 'Interest'], ['รายได้อื่น', 'Other income'],
  ['ไม่ระบุผู้ให้บริการ', 'Unspecified provider'],
  // default payment method names when the user leaves the name empty
  ['บัตรเครดิต', 'Credit card'], ['ธนาคาร', 'Bank'], ['เงินสด', 'Cash'], ['พร้อมเพย์', 'PromptPay'],
]);

/**
 * Display-only translation of built-in category, bank and provider names. Stored values, option keys and
 * comparisons keep the original; names the user typed are returned unchanged.
 */
export const displayName = (name: string) => (lang === 'en' ? ENGLISH_NAMES.get(name) ?? name : name);
