import Link from 'next/link';
import { t } from '@/i18n';

/** Small back navigation used by the profile sub-pages. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4">
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </Link>
  );
}

export function FinanceManagementBackLink() {
  return (
    <>
      <div className="lg:hidden"><BackLink href="/profile" label={t('โปรไฟล์', 'Profile')} /></div>
      <div className="hidden lg:block"><BackLink href="/finance" label={t('จัดการข้อมูล', 'Manage data')} /></div>
    </>
  );
}
