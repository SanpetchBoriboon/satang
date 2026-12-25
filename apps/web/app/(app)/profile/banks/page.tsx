import { headers } from 'next/headers';
import { loadBanks } from '@/lib/finance-server';
import { BanksView } from './banks-view';

export default async function BanksPage() {
  const banks = await loadBanks((await headers()).get('cookie') ?? '').catch(() => null);
  return <BanksView banks={banks} />;
}
