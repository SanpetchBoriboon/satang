'use client';

import { useEffect, useState } from 'react';
import { messages } from '@/i18n/messages';

const STORAGE_KEY = 'theme';

/** Reads the class the inline script in app/layout.tsx already applied, so first paint matches. */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? messages.theme.light : messages.theme.dark}
      className="flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-black/5 dark:hover:bg-white/10"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
        {dark ? (
          <path
            strokeLinecap="round"
            d="M12 3v2m0 14v2M5.6 5.6l1.4 1.4m10 10l1.4 1.4M3 12h2m14 0h2M5.6 18.4L7 17m10-10l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z"
          />
        ) : (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"
          />
        )}
      </svg>
    </button>
  );
}
