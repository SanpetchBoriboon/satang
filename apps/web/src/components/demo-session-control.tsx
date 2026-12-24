'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@heroui/react';
import { th } from '@/i18n/th';
import { endDemoSession, hasDemoSession, isLocalAuthDemo } from '@/mock/session';

export function DemoSessionControl({ sidebar = false }: { sidebar?: boolean }) {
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
      <Button
        className={sidebar ? 'min-h-11 w-full justify-start gap-3 px-3 text-sm text-muted' : 'min-h-11'}
        variant={sidebar ? 'light' : 'flat'}
        isDisabled={!active || !isLocalAuthDemo}
        onPress={signOut}
      >
        {sidebar && (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="size-5">
            <path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" />
          </svg>
        )}
        {th.navigation.signOut}
      </Button>
      {!sidebar && (
        <p className="text-xs text-muted">
          {isLocalAuthDemo
            ? 'session ตัวอย่างใช้เฉพาะแท็บนี้ ไม่ใช่การเข้าสู่ระบบจริงและไม่ป้องกันข้อมูล'
            : 'ระบบเข้าสู่ระบบจริงยังไม่พร้อมใช้งาน'}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </>
  );
}
