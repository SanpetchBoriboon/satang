'use client';

import { HeroUIProvider, ToastProvider } from '@heroui/react';
import { Fragment, useEffect, useState } from 'react';
import { LANG_KEY, locale, setLang, type Lang } from '@/i18n';

export function Providers({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Lang>('th');
  // ponytail: English users see one Thai frame on load -> cookie + per-request server rendering if it matters.
  useEffect(() => {
    if (localStorage.getItem(LANG_KEY) !== 'en') return;
    setLang('en');
    document.documentElement.lang = 'en';
    setLanguage('en');
  }, []);

  return (
    <HeroUIProvider locale={locale()}>
      {/* top: ด้านล่างมี bottom nav + ปุ่มเพิ่มลอยอยู่ */}
      <ToastProvider placement="top-center" toastOffset={16} />
      <Fragment key={language}>{children}</Fragment>
    </HeroUIProvider>
  );
}
