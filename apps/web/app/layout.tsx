import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'Expense Planner',
  description: 'แอปวางแผนการเงินส่วนตัว',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

// ponytail: inline theme init -> move to a cookie-based server read if the flash ever shows up
const THEME_INIT = `try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

// ponytail: dev-only — mock data lives in localStorage, so restarting the dev server alone
// never clears it. DEV_BOOT is set by the `dev` script (host) / docker compose (web) to a
// value that changes on every server start; empty in prod -> reset is a no-op there.
const DEV_BOOT = process.env.DEV_BOOT ?? '';

const BOOT_RESET = DEV_BOOT
  ? `try{if(localStorage.getItem('expense-planner:boot')!==${JSON.stringify(DEV_BOOT)})` +
    `{for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);` +
    `if(k&&k.indexOf('expense-planner:')===0&&k!=='expense-planner:boot')localStorage.removeItem(k)}` +
    `localStorage.setItem('expense-planner:boot',${JSON.stringify(DEV_BOOT)})}}catch(e){}`
  : '';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_INIT adds class="dark" to <html> before React hydrates,
    // so this element's attributes are expected to differ from the server output by design.
    <html lang="th" suppressHydrationWarning>
      <body className="bg-canvas font-sans text-ink antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        {BOOT_RESET ? <script dangerouslySetInnerHTML={{ __html: BOOT_RESET }} /> : null}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
