// ponytail: separate browser data for local and mockup -> replace with user-scoped API data
export const isMockup =
  process.env.NEXT_PUBLIC_MOCKUP === '1' &&
  process.env.NEXT_PUBLIC_APP_ZONE === 'local' &&
  process.env.NODE_ENV === 'development';

export function storageKey(key: string): string {
  const prefix = 'expense-planner:';
  if (!key.startsWith(prefix)) throw new Error('Invalid storage key');
  return `${prefix}${isMockup ? 'mockup' : 'local'}:${key.slice(prefix.length)}`;
}
