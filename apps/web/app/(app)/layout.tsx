'use client';

import { APP_NAME } from '@expense-planner/shared';
import { usePathname } from 'next/navigation';
import { BottomNav } from '@/components/bottom-nav';
import { FinanceSetup } from '@/components/finance-setup';
import { ThemeToggle } from '@/components/theme-toggle';
import { useEffect, useState } from 'react';
import { authRequest } from '@/lib/auth';
import { runAutoPay } from '@/lib/auto-pay';
import { fetchNeedsSetup } from '@/lib/finance-api';
import { setStorageUser } from '@/local/mode';
import { t } from '@/i18n';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const isDashboard = usePathname() === '/dashboard';
  const [status, setStatus] = useState<'checking' | 'setup' | 'ready'>('checking');
  const [error, setError] = useState('');
  const [autoPaid, setAutoPaid] = useState(false);

  // บันทึกก่อนแสดงหน้า เพื่อให้ทุกหน้าโหลดข้อมูลที่รวมรายการตัดอัตโนมัติแล้ว
  useEffect(() => {
    if (status !== 'ready') return;
    let active = true;
    void runAutoPay(() => active).then(() => { if (active) setAutoPaid(true); });
    return () => { active = false; };
  }, [status]);

  useEffect(() => {
    let active = true;
    authRequest('me').then(async (user) => {
      if (!active) return;
      setStorageUser(user.id);
      const current = localStorage.getItem('expense-planner:active-user');
      if (current && current !== user.id) throw new Error(t('บัญชีเปลี่ยนไป', 'The account has changed'));
      localStorage.setItem('expense-planner:active-user', user.id);
      const needsSetup = await fetchNeedsSetup();
      if (active) setStatus(needsSetup ? 'setup' : 'ready');
    }).catch(() => {
      if (active) setError(t('ไม่สามารถโหลดบัญชีได้ กรุณาเข้าสู่ระบบใหม่หรือตรวจสอบการเชื่อมต่อ', 'Could not load your account. Sign in again or check your connection'));
    });
    const changed = (event: StorageEvent) => {
      if (event.key === 'expense-planner:active-user') window.location.assign('/login');
    };
    window.addEventListener('storage', changed);
    return () => { active = false; window.removeEventListener('storage', changed); };
  }, []);

  if (status === 'setup') return <FinanceSetup onDone={() => setStatus('ready')} />;
  if (status !== 'ready' || !autoPaid) return <main className="app-theme min-h-dvh bg-canvas p-6">{error ? <p role="alert">{error} <a className="underline" href="/login">{t('เข้าสู่ระบบ', 'Sign in')}</a></p> : t('กำลังตรวจสอบบัญชี…', 'Checking your account…')}</main>;

  return (
    <div className="app-theme mx-auto flex min-h-dvh w-full max-w-md flex-col bg-canvas [background-image:radial-gradient(#dce5d8_0.8px,transparent_0.8px)] [background-size:16px_16px] dark:[background-image:none] lg:max-w-none lg:pl-60">
      <header className="flex items-center justify-between px-5 pt-4 lg:px-10 lg:pt-6">
      </header>
      <main className="min-w-0 flex-1 px-5 pb-36 pt-5 lg:px-12 lg:pb-24 xl:px-16">
        <div className={`mx-auto w-full ${isDashboard ? 'max-w-7xl' : 'max-w-6xl'}`}>{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}
