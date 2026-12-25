import { t } from '../i18n';

export type AuthUser = { id: string; name: string; email: string };

const tooManyRequests = () => t('ทำรายการบ่อยเกินไป กรุณาลองใหม่ภายหลัง', 'Too many attempts. Please try again later');

/** The API answers in Thai; unknown messages get a generic English fallback. */
const apiMessage = (message: string) => t(message, ({
  'อีเมลนี้ถูกใช้งานแล้ว': 'This email is already in use',
  'อีเมลหรือรหัสผ่านไม่ถูกต้อง': 'Incorrect email or password',
  'บัญชีนี้เชื่อมกับ Google อื่นอยู่แล้ว': 'This account is already linked to another Google account',
  'บัญชีนี้เพิ่งถูกสร้าง กรุณาลองเข้าสู่ระบบอีกครั้ง': 'This account was just created. Please sign in again',
  'ยืนยันบัญชี Google ไม่สำเร็จ กรุณากดเข้าสู่ระบบด้วย Google ใหม่': 'Could not verify your Google account. Please sign in with Google again',
  'ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย Google': 'Google sign-in is not set up yet',
  'เชื่อมต่อ Google ไม่ได้ กรุณาลองใหม่': 'Could not connect to Google. Please try again',
} as Record<string, string>)[message] ?? 'Could not sign in with Google. Please try again');

export async function authRequest(path: string, input?: object): Promise<AuthUser> {
  const response = await fetch(`/api/auth/${path}`, {
    method: input ? 'POST' : 'GET',
    headers: input ? { 'Content-Type': 'application/json' } : undefined,
    body: input ? JSON.stringify(input) : undefined,
    cache: 'no-store',
  });
  if (!response.ok) {
    if (response.status === 400) throw new Error(t('ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีเมลและรหัสผ่าน', 'Invalid details. Please check your email and password'));
    if (response.status === 401) throw new Error(t('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'Incorrect email or password'));
    if (response.status === 409) throw new Error(t('อีเมลนี้ถูกใช้งานแล้ว', 'This email is already in use'));
    if (response.status === 429) throw new Error(tooManyRequests());
    throw new Error(t('ไม่สามารถเชื่อมต่อระบบบัญชีได้ กรุณาลองใหม่', 'Could not reach the account service. Please try again'));
  }
  return response.json() as Promise<AuthUser>;
}

export async function logout(): Promise<void> {
  const response = await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
  if (!response.ok && response.status !== 401) throw new Error(t('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่', 'Could not sign out. Please try again'));
}

/** อีเมลของ Google ตรงกับบัญชีที่มีอยู่ ต้องยืนยันรหัสผ่านเดิมก่อนเชื่อม */
export class LinkRequiredError extends Error {}

export async function googleLogin(idToken: string, password?: string): Promise<AuthUser> {
  const response = await fetch('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, password }),
    cache: 'no-store',
  });
  if (response.ok) return response.json() as Promise<AuthUser>;
  if (response.status === 429) throw new Error(tooManyRequests());
  const body = await response.json().catch(() => null) as { code?: unknown; message?: unknown } | null;
  if (body?.code === 'LINK_REQUIRED') throw new LinkRequiredError();
  if ([401, 409, 503].includes(response.status) && typeof body?.message === 'string') throw new Error(apiMessage(body.message));
  throw new Error(t('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่', 'Could not sign in with Google. Please try again'));
}
