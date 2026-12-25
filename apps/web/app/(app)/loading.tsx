'use client';

import { t } from '@/i18n';

/**
 * Fallback ระหว่างเปลี่ยนแท็บ: แสดงทันทีแทนการค้างหน้าเดิมไว้จนกว่า route ใหม่จะพร้อม
 * (โครงร่างหยาบ ๆ พอ — เป้าหมายคือให้รู้สึกตอบสนอง ไม่ใช่ตรงกับทุกหน้าเป๊ะ)
 */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-busy="true">
      <span className="sr-only">{t('กำลังโหลด', 'Loading')}</span>
      <div className="h-9 w-1/3 rounded-lg bg-border" />
      <div className="h-24 rounded-2xl bg-border" />
      <div className="flex flex-col gap-3">
        <div className="h-20 rounded-2xl bg-border" />
        <div className="h-20 rounded-2xl bg-border" />
        <div className="h-20 rounded-2xl bg-border" />
      </div>
    </div>
  );
}
