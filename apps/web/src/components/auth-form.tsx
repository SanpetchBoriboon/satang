'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card, CardBody, Input } from '@heroui/react';
import { isLocalAuthDemo, startDemoSession } from '@/mock/session';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const registering = mode === 'register';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!isLocalAuthDemo) {
      setError('ระบบเข้าสู่ระบบจริงยังไม่พร้อมใช้งาน');
      return;
    }
    if (registering && !name.trim()) {
      setError('กรอกชื่อที่ใช้แสดง');
      return;
    }
    if (registering && password !== confirm) {
      setError('รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน');
      return;
    }
    try {
      startDemoSession();
    } catch {
      setError('บันทึก session ตัวอย่างไม่สำเร็จ โปรดตรวจสอบการตั้งค่าเบราว์เซอร์');
      return;
    }
    router.push('/dashboard');
  }

  return (
    <Card shadow="none" className="rounded-3xl border border-border bg-surface">
      <CardBody className="gap-6 p-6 sm:p-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{registering ? 'สร้างบัญชีตัวอย่าง' : 'ยินดีต้อนรับกลับ'}</h1>
          <p className="text-sm text-muted">
            {registering ? 'ทดลองเริ่มต้นวางแผนการเงินของคุณ' : 'เข้าสู่ระบบตัวอย่างเพื่อดูภาพรวมการเงิน'}
          </p>
        </div>
        <p className="rounded-xl border border-border bg-canvas p-3 text-xs leading-relaxed text-muted">
          {isLocalAuthDemo
            ? 'โหมดสาธิต: ไม่สร้างหรือตรวจสอบบัญชี และไม่เก็บรหัสผ่าน ห้ามใช้รหัสผ่านจริง ข้อมูลไม่ได้รับการป้องกัน'
            : 'ระบบเข้าสู่ระบบจริงยังไม่พร้อมใช้งาน หน้านี้ไม่ได้ป้องกันข้อมูล โหมด mockup ใช้ pnpm dev:mockup'}
        </p>
        <form className="flex flex-col gap-4" onSubmit={submit} autoComplete="off">
          {registering && (
            <Input
              label="ชื่อที่ใช้แสดง"
              autoComplete="off"
              isRequired
              isDisabled={!isLocalAuthDemo}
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
            isDisabled={!isLocalAuthDemo}
            value={email}
            onValueChange={setEmail}
          />
          <Input
            label="รหัสผ่าน"
            type="password"
            autoComplete="new-password"
            isRequired
            isDisabled={!isLocalAuthDemo}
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
              isDisabled={!isLocalAuthDemo}
              value={confirm}
              onValueChange={setConfirm}
            />
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" color="primary" className="min-h-12 font-medium" isDisabled={!isLocalAuthDemo}>
            {registering ? 'ทดลองสมัครสมาชิก' : 'ทดลองเข้าสู่ระบบ'}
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
