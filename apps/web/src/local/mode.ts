// ponytail: account-scoped browser data -> replace with user-scoped API data
import { t } from '../i18n';

let userId: string | undefined;

export function setStorageUser(id: string): void {
  if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('Invalid user id');
  userId = id;
}

export function getStorageUser(): string {
  storageKey('expense-planner:active-user');
  return userId!;
}

export function storageKey(key: string): string {
  const prefix = 'expense-planner:';
  if (!key.startsWith(prefix)) throw new Error('Invalid storage key');
  if (!userId) throw new Error(t('กรุณาเข้าสู่ระบบก่อนใช้ข้อมูลในเครื่อง', 'Please sign in before using data on this device'));
  if (localStorage.getItem('expense-planner:active-user') !== userId) {
    throw new Error(t('บัญชีเปลี่ยนไป กรุณาโหลดหน้าใหม่', 'The account has changed. Please reload the page'));
  }
  return `${prefix}user:${userId}:${key.slice(prefix.length)}`;
}
