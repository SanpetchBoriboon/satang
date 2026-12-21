import { APP_NAME } from '@expense-planner/shared';
import { BottomNav } from '@/components/bottom-nav';
import { ThemeToggle } from '@/components/theme-toggle';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <header className="flex items-center justify-between px-5 pt-4">
        <span className="text-sm font-medium text-muted">{APP_NAME}</span>
        <ThemeToggle />
      </header>
      <main className="flex-1 px-5 pb-36 pt-2">{children}</main>
      <BottomNav />
    </div>
  );
}
