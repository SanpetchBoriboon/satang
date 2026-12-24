import { APP_NAME } from '@expense-planner/shared';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: APP_NAME,
  description: 'แอปวางแผนการเงินส่วนตัว',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

// ponytail: inline theme init -> move to a cookie-based server read if the flash ever shows up
const THEME_INIT = `try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_INIT adds class="dark" to <html> before React hydrates,
    // so this element's attributes are expected to differ from the server output by design.
    <html lang="th" suppressHydrationWarning>
      <body className="bg-canvas font-sans text-ink antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
