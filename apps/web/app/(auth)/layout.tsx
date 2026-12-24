import { APP_NAME } from '@expense-planner/shared';
import Image from 'next/image';
import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';
import logo from '@/logo.png';

/** Shared shell for the login / register screens — centred, no app chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-theme flex min-h-dvh w-full flex-col bg-canvas px-5 py-5 [background-image:radial-gradient(#dce5d8_0.8px,transparent_0.8px)] [background-size:16px_16px] dark:[background-image:none]">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold">
          <Image src={logo} alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl object-cover" />
          {APP_NAME}
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</main>
    </div>
  );
}
