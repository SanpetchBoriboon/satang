'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Input } from '@heroui/react';
import { authRequest } from '@/lib/auth';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const registering = mode === 'register';

  useEffect(() => setReady(true), []);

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
      localStorage.setItem('expense-planner:active-user', user.id);
      window.location.assign('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
      <CardBody className="gap-6 p-6 sm:p-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{registering ? 'สร้างบัญชี' : 'ยินดีต้อนรับกลับ'}</h1>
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

        <div className="flex flex-col gap-2 border-t border-border pt-5" aria-label="ตัวเลือก social login">
          <p className="text-xs text-muted">Social login ยังไม่เชื่อมต่อระบบจริง</p>
          {['Google', 'Apple', 'Facebook'].map((provider) => (
            <Button key={provider} variant="flat" className="min-h-11" isDisabled>
              เข้าสู่ระบบด้วย {provider}
            </Button>
          ))}
        </div>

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
