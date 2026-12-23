'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@heroui/react';
import { endDemoSession, hasDemoSession, isLocalAuthDemo } from '@/mock/session';

export function DemoSessionControl() {
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      setActive(hasDemoSession());
    } catch {
      setError('ไม่สามารถอ่าน session ตัวอย่างได้ โปรดตรวจสอบการตั้งค่าเบราว์เซอร์');
    }
  }, []);

  function signOut() {
    try {
      endDemoSession();
      setActive(false);
      router.replace('/');
    } catch {
      setError('ออกจาก session ตัวอย่างไม่สำเร็จ โปรดตรวจสอบการตั้งค่าเบราว์เซอร์');
    }
  }

  return (
    <>
      <Button className="min-h-11" variant="flat" isDisabled={!active || !isLocalAuthDemo} onPress={signOut}>
        ออกจากระบบตัวอย่าง
      </Button>
      <p className="text-xs text-muted">
        {isLocalAuthDemo
          ? 'session ตัวอย่างใช้เฉพาะแท็บนี้ ไม่ใช่การเข้าสู่ระบบจริงและไม่ป้องกันข้อมูล'
          : 'ระบบเข้าสู่ระบบจริงยังไม่พร้อมใช้งาน'}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </>
  );
}
