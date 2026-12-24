import { APP_NAME } from '@expense-planner/shared';
import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';

/** Shared shell for the login / register screens — centred, no app chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-theme flex min-h-dvh w-full flex-col bg-canvas px-5 py-5 [background-image:radial-gradient(#dce5d8_0.8px,transparent_0.8px)] [background-size:16px_16px] dark:[background-image:none]">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold">
          <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-primary text-lg text-primary-foreground">฿</span>
          {APP_NAME}
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</main>
    </div>
  );
}
