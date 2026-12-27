'use client';

import { useEffect, useState } from 'react';
import { t } from '@/i18n';

/** ขนาดจริงอยู่ที่ html[data-font] ใน app/globals.css — คีย์นี้ app/layout.tsx อ่านก่อน paint แรกด้วย */
const STORAGE_KEY = 'font-size';

export function FontSizeToggle() {
  const [size, setSize] = useState('normal');

  useEffect(() => {
    setSize(document.documentElement.dataset.font ?? 'normal');
  }, []);

  function change(next: string) {
    setSize(next);
    document.documentElement.dataset.font = next;
    localStorage.setItem(STORAGE_KEY, next);
  }

  const options = [
    ['small', t('เล็ก', 'Small')],
    ['normal', t('ปกติ', 'Normal')],
    ['large', t('ใหญ่', 'Large')],
    ['xlarge', t('ใหญ่มาก', 'Extra large')],
  ];

  return (
    <div role="group" aria-label={t('ขนาดตัวอักษร', 'Font size')} className="grid grid-cols-2 gap-1 sm:flex">
      {options.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={size === value}
          onClick={() => change(value)}
          className="min-h-11 whitespace-nowrap rounded-full border border-border px-3 text-sm aria-pressed:border-ink aria-pressed:font-semibold"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
