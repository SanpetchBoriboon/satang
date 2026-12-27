import { APP_NAME } from '@expense-planner/shared';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from './providers';

// Only the weights the UI uses; add the matching file from src/fonts before using another one.
const appFont = localFont({
  src: [
    { path: '../src/fonts/IBMPlexSansThai-Regular.ttf', weight: '400' },
    { path: '../src/fonts/IBMPlexSansThai-Medium.ttf', weight: '500' },
    { path: '../src/fonts/IBMPlexSansThai-SemiBold.ttf', weight: '600' },
    { path: '../src/fonts/IBMPlexSansThai-Bold.ttf', weight: '700' },
  ],
  variable: '--font-app',
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: 'แอปวางแผนการเงินส่วนตัว',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

// ponytail: inline theme init -> move to a cookie-based server read if the flash ever shows up
const THEME_INIT = `try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark');var f=localStorage.getItem('font-size');if(f)document.documentElement.dataset.font=f}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_INIT adds class="dark" / data-font to <html> before React hydrates,
    // so this element's attributes are expected to differ from the server output by design.
    <html lang="th" className={appFont.variable} suppressHydrationWarning>
      <body className="bg-canvas font-sans text-ink antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
