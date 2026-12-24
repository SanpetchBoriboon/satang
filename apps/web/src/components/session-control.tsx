'use client';

import { useState } from 'react';
import { Button } from '@heroui/react';
import { th } from '@/i18n/th';
import { logout } from '@/lib/auth';

export function SessionControl({ sidebar = false }: { sidebar?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signOut() {
    setBusy(true);
    setError('');
    try {
      await logout();
      localStorage.removeItem('expense-planner:active-user');
      window.location.assign('/');
    } catch {
      setError('ออกจากระบบไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและลองใหม่');
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        className={sidebar ? 'min-h-11 w-full justify-start gap-3 px-3 text-sm text-muted' : 'min-h-11'}
        variant={sidebar ? 'light' : 'flat'}
        isDisabled={busy}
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
          ข้อมูลการเงินยังเก็บในเบราว์เซอร์ของอุปกรณ์นี้
        </p>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </>
  );
}
