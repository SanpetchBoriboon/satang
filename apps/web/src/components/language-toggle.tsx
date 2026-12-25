'use client';

import { getLang, LANG_KEY, t, type Lang } from '@/i18n';

const OPTIONS: { value: Lang; label: string }[] = [
  { value: 'th', label: 'ไทย' },
  { value: 'en', label: 'English' },
];

export function LanguageToggle() {
  const change = (value: Lang) => {
    localStorage.setItem(LANG_KEY, value);
    window.location.reload();
  };
  return (
    <div role="group" aria-label={t('ภาษา', 'Language')} className="flex gap-1">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.value}
          aria-pressed={getLang() === option.value}
          onClick={() => change(option.value)}
          className="min-h-11 rounded-full border border-border px-4 text-sm aria-pressed:border-ink aria-pressed:font-semibold"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
