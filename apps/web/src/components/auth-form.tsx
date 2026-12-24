'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Input } from '@heroui/react';
import { authRequest, googleLogin, LinkRequiredError, type AuthUser } from '@/lib/auth';
import { getGoogleToken, googleEnabled, preloadGoogle } from '@/lib/google';

export function AuthForm({ mode, embedded = false }: { mode: 'login' | 'register'; embedded?: boolean }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  /** token ของ Google ที่รอรหัสผ่านเดิมเพื่อเชื่อมกับบัญชีที่มีอยู่ */
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const registering = mode === 'register';
  const Heading = embedded ? 'h2' : 'h1';

  useEffect(() => {
    setReady(true);
    // โหลดก่อนกด เพื่อไม่ให้เบราว์เซอร์บล็อก popup
    if (googleEnabled) preloadGoogle();
  }, []);

  function enter(user: AuthUser) {
    localStorage.setItem('expense-planner:active-user', user.id);
    window.location.assign('/dashboard');
  }

  async function signInWithGoogle() {
    setError('');
    setBusy(true);
    try {
      const token = await getGoogleToken();
      if (!token) return;
      try {
        enter(await googleLogin(token));
      } catch (cause) {
        if (!(cause instanceof LinkRequiredError)) throw cause;
        setPassword('');
        setLinkToken(token);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!linkToken) return;
    setError('');
    setBusy(true);
    try {
      enter(await googleLogin(linkToken, password));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'เชื่อมบัญชีไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  function cancelLink() {
    setLinkToken(null);
    setPassword('');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (registering && !name.trim()) {
      setError('กรอกชื่อที่ใช้แสดง');
      return;
    }
    if (registering && password !== confirm) {
      setError('รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน');
      return;
    }
    try {
      setBusy(true);
      const user = await authRequest(registering ? 'register' : 'login', registering ? { name: name.trim(), email, password } : { email, password });
      enter(user);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  if (linkToken) {
    return (
      <Card shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
        <CardBody className="gap-6 p-6 sm:p-8">
          <div className="flex flex-col gap-1">
            <Heading className="text-2xl font-semibold tracking-tight">เชื่อมกับบัญชีเดิม</Heading>
            <p className="text-sm text-muted">อีเมล Google นี้มีบัญชีอยู่แล้ว ใส่รหัสผ่านเดิมครั้งเดียวเพื่อเชื่อมกัน ครั้งต่อไปเข้าด้วย Google ได้เลย</p>
          </div>
          <form className="flex flex-col gap-4" onSubmit={link}>
            <Input
              label="รหัสผ่านเดิม"
              type="password"
              autoComplete="current-password"
              isRequired
              autoFocus
              isDisabled={busy}
              value={password}
              onValueChange={setPassword}
            />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button type="submit" color="primary" className="min-h-12 font-medium" isLoading={busy}>เชื่อมบัญชีและเข้าสู่ระบบ</Button>
            <Button type="button" variant="light" className="min-h-11" isDisabled={busy} onPress={cancelLink}>ยกเลิก</Button>
          </form>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
      <CardBody className="gap-6 p-6 sm:p-8">
        <div className="flex flex-col gap-1">
          <Heading className="text-2xl font-semibold tracking-tight">{registering ? 'สร้างบัญชี' : 'ยินดีต้อนรับกลับ'}</Heading>
          <p className="text-sm text-muted">
            {registering ? 'เริ่มต้นวางแผนการเงินของคุณ' : 'เข้าสู่ระบบเพื่อดูภาพรวมการเงิน'}
          </p>
        </div>
        <form method="post" className="flex flex-col gap-4" onSubmit={submit} autoComplete="off">
          {registering && (
            <Input
              label="ชื่อที่ใช้แสดง"
              autoComplete="off"
              isRequired
              isDisabled={busy}
              value={name}
              onValueChange={setName}
            />
          )}
          <Input
            label="อีเมล"
            type="email"
            inputMode="email"
            autoComplete="off"
            isRequired
            isDisabled={busy}
            value={email}
            onValueChange={setEmail}
          />
          <Input
            label="รหัสผ่าน"
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            isRequired
            isDisabled={busy}
            minLength={registering ? 8 : undefined}
            value={password}
            onValueChange={setPassword}
          />
          {registering && (
            <Input
              label="ยืนยันรหัสผ่าน"
              type="password"
              autoComplete="new-password"
              isRequired
              isDisabled={busy}
              value={confirm}
              onValueChange={setConfirm}
            />
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" color="primary" className="min-h-12 font-medium" isDisabled={busy || !ready}>
            {registering ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'}
          </Button>
        </form>

        {googleEnabled && (
          <div className="border-t border-border pt-5">
            <Button
              variant="bordered"
              className="min-h-12 w-full font-medium"
              isDisabled={busy || !ready}
              onPress={signInWithGoogle}
              startContent={
                <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
              }
            >
              เข้าสู่ระบบด้วย Google
            </Button>
          </div>
        )}

        <p className="text-sm text-muted">
          {registering ? 'มีบัญชีแล้ว? ' : 'ยังไม่มีบัญชี? '}
          <Link href={registering ? '/login' : '/register'} className="text-ink underline underline-offset-2">
            {registering ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
          </Link>
        </p>
      </CardBody>
    </Card>
  );
}
