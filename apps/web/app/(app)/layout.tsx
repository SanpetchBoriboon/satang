'use client';

import { APP_NAME } from '@expense-planner/shared';
import { usePathname } from 'next/navigation';
import { BottomNav } from '@/components/bottom-nav';
import { ThemeToggle } from '@/components/theme-toggle';
import { useEffect, useState } from 'react';
import { authRequest } from '@/lib/auth';
import { setStorageUser } from '@/local/mode';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const isDashboard = usePathname() === '/dashboard';
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authRequest('me').then((user) => {
      if (!active) return;
      setStorageUser(user.id);
      const current = localStorage.getItem('expense-planner:active-user');
      if (current && current !== user.id) throw new Error('บัญชีเปลี่ยนไป');
      localStorage.setItem('expense-planner:active-user', user.id);
      setReady(true);
    }).catch(() => {
      if (active) setError('ไม่สามารถตรวจสอบบัญชีได้ กรุณาเข้าสู่ระบบใหม่หรือตรวจสอบการเชื่อมต่อ');
    });
    const changed = (event: StorageEvent) => {
      if (event.key === 'expense-planner:active-user') window.location.assign('/login');
    };
    window.addEventListener('storage', changed);
    return () => { active = false; window.removeEventListener('storage', changed); };
  }, []);

  if (!ready) return <main className="app-theme min-h-dvh bg-canvas p-6">{error ? <p role="alert">{error} <a className="underline" href="/login">เข้าสู่ระบบ</a></p> : 'กำลังตรวจสอบบัญชี…'}</main>;

  return (
    <div className="app-theme mx-auto flex min-h-dvh w-full max-w-md flex-col bg-canvas [background-image:radial-gradient(#dce5d8_0.8px,transparent_0.8px)] [background-size:16px_16px] dark:[background-image:none] lg:max-w-none lg:pl-60">
      <header className="flex items-center justify-between px-5 pt-4 lg:px-10 lg:pt-6">
        <span className="text-sm font-medium text-muted">{APP_NAME}</span>
        <ThemeToggle />
      </header>
      <main className="min-w-0 flex-1 px-5 pb-36 pt-5 lg:px-10 lg:pb-24">
        <div className={`mx-auto w-full ${isDashboard ? 'max-w-7xl' : 'max-w-3xl'}`}>{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}
