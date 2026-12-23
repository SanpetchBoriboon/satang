import { isMockup, storageKey } from './mode';

// ponytail: session สาธิตในแท็บนี้เท่านั้น -> แทนด้วย session จาก API ใน Track B
export const isLocalAuthDemo = isMockup;

const SESSION_KEY = 'expense-planner:demo-session';

export function hasDemoSession(): boolean {
  if (!isLocalAuthDemo) return false;
  const value = sessionStorage.getItem(storageKey(SESSION_KEY));
  if (value !== null && value !== 'active') throw new Error('ข้อมูล session ตัวอย่างไม่ถูกต้อง');
  return value === 'active';
}

export function startDemoSession(): void {
  if (!isLocalAuthDemo) throw new Error('ระบบตัวอย่างใช้งานได้เฉพาะโหมด mockup');
  sessionStorage.setItem(storageKey(SESSION_KEY), 'active');
}

export function endDemoSession(): void {
  if (!isLocalAuthDemo) throw new Error('ระบบตัวอย่างใช้งานได้เฉพาะโหมด mockup');
  sessionStorage.removeItem(storageKey(SESSION_KEY));
}
