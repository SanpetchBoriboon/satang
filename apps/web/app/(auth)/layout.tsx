import { APP_NAME } from '@expense-planner/shared';
import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';

/** Shared shell for the login / register screens — centred, no app chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-5">
      <header className="flex items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold">
          <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">฿</span>
          {APP_NAME}
        </Link>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col justify-center py-10">{children}</main>
    </div>
  );
}
