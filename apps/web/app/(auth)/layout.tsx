import { APP_NAME } from '@expense-planner/shared';

/** Shared shell for the login / register screens — centred, no app chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-6 py-10">
      <div className="flex flex-col items-center gap-1">
        <span className="text-xl font-semibold">{APP_NAME}</span>
        <span className="text-sm text-muted">วางแผนการเงินส่วนตัว</span>
      </div>
      {children}
    </div>
  );
}
