import { PAY_TO_BY_CODE } from '@/lib/finance';

export function ProviderBadge({ code, color }: { code: string; color?: string }) {
  const provider = PAY_TO_BY_CODE.get(code);
  return (
    <span
      aria-hidden="true"
      className="flex min-h-10 min-w-10 max-w-24 shrink-0 items-center justify-center break-all rounded-md px-1 text-center text-[10px] font-semibold leading-tight text-white"
      style={{ backgroundColor: color ?? provider?.color ?? '#6b7280', backgroundImage: 'linear-gradient(#0009, #0009)' }}
    >
      {code}
    </span>
  );
}
