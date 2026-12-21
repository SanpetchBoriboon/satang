'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Input } from '@heroui/react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Card shadow="none" className="border border-border bg-surface">
      <CardBody className="gap-5 p-5">
        <h1 className="text-lg font-semibold">เข้าสู่ระบบ</h1>

        <Input
          label="อีเมล"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onValueChange={setEmail}
        />
        <Input
          label="รหัสผ่าน"
          type="password"
          autoComplete="current-password"
          value={password}
          onValueChange={setPassword}
        />

        <Button color="primary" className="min-h-11" isDisabled>
          เข้าสู่ระบบ
        </Button>
        <p className="text-xs text-muted">
          ยังไม่เชื่อมต่อระบบ (Phase 1) — ปุ่มจะใช้งานได้เมื่อเชื่อม backend แล้ว
        </p>

        <p className="text-sm text-muted">
          ยังไม่มีบัญชี?{' '}
          <Link href="/register" className="text-ink underline underline-offset-2">
            สมัครสมาชิก
          </Link>
        </p>
      </CardBody>
    </Card>
  );
}
