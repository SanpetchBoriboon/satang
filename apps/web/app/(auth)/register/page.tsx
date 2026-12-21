'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Input } from '@heroui/react';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  return (
    <Card shadow="none" className="border border-border bg-surface">
      <CardBody className="gap-5 p-5">
        <h1 className="text-lg font-semibold">สมัครสมาชิก</h1>

        <Input label="ชื่อที่ใช้แสดง" autoComplete="name" value={name} onValueChange={setName} />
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
          autoComplete="new-password"
          value={password}
          onValueChange={setPassword}
        />
        <Input
          label="ยืนยันรหัสผ่าน"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onValueChange={setConfirm}
        />

        <Button color="primary" className="min-h-11" isDisabled>
          สมัครสมาชิก
        </Button>
        <p className="text-xs text-muted">
          ยังไม่เชื่อมต่อระบบ (Phase 1) — ปุ่มจะใช้งานได้เมื่อเชื่อม backend แล้ว
        </p>

        <p className="text-sm text-muted">
          มีบัญชีแล้ว?{' '}
          <Link href="/login" className="text-ink underline underline-offset-2">
            เข้าสู่ระบบ
          </Link>
        </p>
      </CardBody>
    </Card>
  );
}
