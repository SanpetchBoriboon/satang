// All app dates are plain `YYYY-MM-DD` strings interpreted as Asia/Bangkok days.

const DAY_MONTH = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' });
const FULL = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Bangkok',
});
const MONTH_YEAR = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });

/** `YYYY-MM-DD` -> Date at Bangkok midnight (offset is fixed, no DST in TH). */
export function toBangkokDate(iso: string): Date {
  return new Date(`${iso}T00:00:00+07:00`);
}

/** e.g. 21 ธ.ค. */
export const formatDay = (iso: string) => DAY_MONTH.format(toBangkokDate(iso));

/** e.g. 21 ธันวาคม 2569 */
export const formatFullDate = (iso: string) => FULL.format(toBangkokDate(iso));

/** e.g. ธันวาคม 2569 — pass a Date pointing anywhere inside the month. */
export const formatMonthYear = (date: Date) => MONTH_YEAR.format(date);

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** e.g. 25 พ.ย. – 24 ธันวาคม 2569 */
export const formatPeriod = ({ startDate, endDateExclusive }: { startDate: string; endDateExclusive: string }) =>
  `${formatDay(startDate)} – ${formatFullDate(addDays(endDateExclusive, -1))}`;

/** Today as `YYYY-MM-DD` in Bangkok — matches `<input type="date">`. */
export const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` from a year + 1-based month + day, built in UTC so it never shifts. */
export const isoFromParts = (year: number, month1: number, day: number) =>
  `${year}-${pad(month1)}-${pad(day)}`;

/** วันครบกำหนดเดือนนี้หรือก่อนหน้า รวมงวดค้างชำระ */
export const isDueByMonth = (dueDate: string, today: string) => dueDate.slice(0, 7) <= today.slice(0, 7);

/** ลำดับคงที่: วันที่ของเดือน แล้วชื่อ — ชำระแล้ววันครบกำหนดเลื่อนเดือน การ์ดก็ยังอยู่ที่เดิม */
// ponytail: วันสิ้นเดือนที่ถูก clamp (31 -> 28) อาจสลับที่กับรายการใกล้กัน -> เก็บวันตั้งต้นแยกถ้าเป็นปัญหา
export const compareDueDay = (a: { date: string; name: string }, b: { date: string; name: string }) =>
  a.date.slice(8).localeCompare(b.date.slice(8)) || a.name.localeCompare(b.name, 'th');

/** รอบที่คาดว่าจะครบกำหนดในเดือนที่เลือก ไม่ย้อนก่อนงวดถัดไป */
export function recurringOccurrenceIn(dueDate: string, cycle: 'monthly' | 'yearly', year: number, month: number): string | null {
  const targetMonth = `${year}-${pad(month)}`;
  if (targetMonth < dueDate.slice(0, 7)) return null;
  if (cycle === 'yearly' && Number(dueDate.slice(5, 7)) !== month) return null;
  const day = Math.min(Number(dueDate.slice(8, 10)), new Date(Date.UTC(year, month, 0)).getUTCDate());
  return isoFromParts(year, month, day);
}

/** Month grid in UTC; empty cells align the first and last weeks. */
export function monthMatrix(year: number, month1: number): (number | null)[][] {
  const startPad = new Date(Date.UTC(year, month1 - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month1, 0)).getUTCDate();
  const cells: (number | null)[] = Array(startPad).fill(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * เลื่อนวัน `YYYY-MM-DD` ไปข้างหน้าเป็นจำนวนเดือน (UTC ล้วน ไม่ขยับตาม timezone)
 * ถ้าเดือนปลายทางสั้นกว่า จะถูก clamp ไปวันสุดท้ายของเดือนนั้น (31 ม.ค. +1 เดือน -> 28/29 ก.พ.)
 */
export function addMonths(iso: string, months: number): string {
  const [year, month1, day] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(year, month1 - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return isoFromParts(target.getUTCFullYear(), target.getUTCMonth() + 1, Math.min(day, lastDay));
}
