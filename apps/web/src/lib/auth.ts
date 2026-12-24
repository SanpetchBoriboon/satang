export type AuthUser = { id: string; name: string; email: string };

export async function authRequest(path: string, input?: object): Promise<AuthUser> {
  const response = await fetch(`/api/auth/${path}`, {
    method: input ? 'POST' : 'GET',
    headers: input ? { 'Content-Type': 'application/json' } : undefined,
    body: input ? JSON.stringify(input) : undefined,
    cache: 'no-store',
  });
  if (!response.ok) {
    if (response.status === 400) throw new Error('ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีเมลและรหัสผ่าน');
    if (response.status === 401) throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    if (response.status === 409) throw new Error('อีเมลนี้ถูกใช้งานแล้ว');
    if (response.status === 429) throw new Error('ทำรายการบ่อยเกินไป กรุณาลองใหม่ภายหลัง');
    throw new Error('ไม่สามารถเชื่อมต่อระบบบัญชีได้ กรุณาลองใหม่');
  }
  return response.json() as Promise<AuthUser>;
}

export async function logout(): Promise<void> {
  const response = await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
  if (!response.ok && response.status !== 401) throw new Error('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่');
}
