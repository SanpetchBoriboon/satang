'use client';

import { HeroUIProvider, ToastProvider } from '@heroui/react';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <HeroUIProvider locale="th-TH">
      {/* top: ด้านล่างมี bottom nav + ปุ่มเพิ่มลอยอยู่ */}
      <ToastProvider placement="top-center" toastOffset={16} />
      {children}
    </HeroUIProvider>
  );
}
