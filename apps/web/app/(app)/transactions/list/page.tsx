'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Input, Pagination } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import type { Transaction } from '@expense-planner/shared';
import { formatFullDate, formatMonthYear, isoFromParts, monthMatrix, todayISO } from '@/lib/date';
import { createTransaction, fetchTransactionRows, type TransactionRow } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { AddTransactionSheet, EditTransactionSheet } from '@/components/add-transaction-sheet';
import { SectionTabs } from '@/components/section-tabs';
import { displayName, t } from '@/i18n';

type Filter = 'all' | 'expense' | 'income';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';
/** วันต่อหน้า: เกินกว่านี้จึงแบ่งหน้า */
const DAYS_PER_PAGE = 5;

const amountClass = (satang: number) =>
  satang < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400';

export default function TransactionsPage() {
  const today = todayISO();
  const [items, setItems] = useState<TransactionRow[]>([]);
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)));
  /** null = โชว์ทั้งเดือน, ระบุ ISO = โชว์เฉพาะวันนั้น */
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  /** ปฏิทินพับไว้ก่อน — กดที่แถบจึงขยายออกมาเลือกวัน */
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const load = () =>
    fetchTransactionRows()
      .then(setItems)
      .catch((error: unknown) => notifyLoadFailed(t('รายการ', 'transactions'), error));

  useEffect(() => {
    void load().finally(() => setIsLoading(false));
  }, []);

  async function addTransaction(tx: Transaction) {
    try {
      const created = await createTransaction(tx);
      setItems((current) => [{ ...created, version: 0, editable: true }, ...current]);
      notifySaved(t('เพิ่มรายการแล้ว', 'Transaction added'), `${created.name} ${formatTHB(created.amountSatang)}`);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
      return false;
    }
  }

  const byDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of items) {
      const list = map.get(tx.date);
      if (list) list.push(tx);
      else map.set(tx.date, [tx]);
    }
    return map;
  }, [items]);

  function moveMonth(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth() + 1);
    setSelected(null);
  }

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

  // เปลี่ยนเดือน/วันที่เลือก/ตัวกรอง/คำค้น -> กลับไปหน้าแรก
  useEffect(() => {
    setPage(1);
  }, [monthPrefix, selected, filter, query]);

  const periodItems = useMemo(
    () =>
      items.filter(
        (tx) => tx.date.startsWith(monthPrefix) && (!selected || tx.date === selected),
      ),
    [items, monthPrefix, selected],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return periodItems.filter((tx) => {
      if (filter === 'expense' && tx.amountSatang >= 0) return false;
      if (filter === 'income' && tx.amountSatang <= 0) return false;
      const sub = tx.subcategory ?? '';
      return !q || `${tx.name} ${tx.category} ${sub} ${displayName(tx.category)} ${displayName(sub)}`.toLowerCase().includes(q);
    });
  }, [periodItems, filter, query]);

  const income = periodItems.reduce((sum, tx) => (tx.amountSatang > 0 ? sum + tx.amountSatang : sum), 0);
  const expense = periodItems.reduce(
    (sum, tx) => (tx.amountSatang < 0 ? sum + Math.abs(tx.amountSatang) : sum),
    0,
  );

  const groups = useMemo(() => {
    const map = new Map<string, TransactionRow[]>();
    for (const tx of visible) {
      const list = map.get(tx.date);
      if (list) list.push(tx);
      else map.set(tx.date, [tx]);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [visible]);

  const pageCount = Math.max(1, Math.ceil(groups.length / DAYS_PER_PAGE));
  const shownGroups = groups.slice((page - 1) * DAYS_PER_PAGE, page * DAYS_PER_PAGE);

  const weeks = monthMatrix(year, month);
  const weekdays = [
    t('อา', 'Su'), t('จ', 'Mo'), t('อ', 'Tu'), t('พ', 'We'), t('พฤ', 'Th'), t('ศ', 'Fr'), t('ส', 'Sa'),
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('รายการ', 'Transactions')}</h1>
      <SectionTabs />

      <Card shadow="none" className={CARD}>
        <CardBody className="p-0">
          <button
            type="button"
            aria-expanded={isCalendarOpen}
            aria-controls="tx-calendar"
            onClick={() => setIsCalendarOpen((open) => !open)}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
                className="size-5 shrink-0 text-muted"
              >
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M8 3v4M16 3v4M3 10h18" strokeLinecap="round" />
              </svg>
              <span className="text-sm font-medium">
                {selected
                  ? formatFullDate(selected)
                  : `${t('ทั้งเดือน', 'Whole month')} · ${formatMonthYear(new Date(Date.UTC(year, month - 1, 1)))}`}
              </span>
            </span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
              className={`size-5 shrink-0 text-muted transition-transform ${isCalendarOpen ? 'rotate-180' : ''}`}
            >
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {isCalendarOpen && (
            <div id="tx-calendar" className="flex flex-col gap-4 border-t border-border p-4">
              <div className="flex items-center justify-between">
                <Button
                  isIconOnly
                  variant="light"
                  aria-label={t('เดือนก่อนหน้า', 'Previous month')}
                  className="size-11"
                  onPress={() => moveMonth(-1)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
                    <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Button>
                <span className="font-medium">{formatMonthYear(new Date(Date.UTC(year, month - 1, 1)))}</span>
                <Button
                  isIconOnly
                  variant="light"
                  aria-label={t('เดือนถัดไป', 'Next month')}
                  className="size-11"
                  onPress={() => moveMonth(1)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Button>
              </div>

              <div className="mx-auto grid w-full max-w-lg grid-cols-7 gap-1 text-center text-xs text-muted">
                {weekdays.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>

              <div className="mx-auto grid w-full max-w-lg grid-cols-7 gap-1">
                {weeks.flat().map((day, i) => {
                  if (day === null) return <span key={i} />;
                  const iso = isoFromParts(year, month, day);
                  const list = byDate.get(iso) ?? [];
                  const net = list.reduce((s, tx) => s + tx.amountSatang, 0);
                  const isToday = iso === today;
                  const isSelected = iso === selected;
                  return (
                    <button
                      key={i}
                      type="button"
                      // แตะวันเดิมซ้ำ = ยกเลิก กลับไปโชว์ทั้งเดือน; เลือกวันแล้วพับปฏิทินกลับ
                      onClick={() => {
                        setSelected((prev) => (prev === iso ? null : iso));
                        setIsCalendarOpen(false);
                      }}
                      aria-label={formatFullDate(iso)}
                      aria-pressed={isSelected}
                      className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-md text-sm transition-colors ${
                        isSelected
                          ? 'bg-ink font-medium text-canvas'
                          : isToday
                            ? 'bg-black/5 dark:bg-white/10'
                            : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="tabular-nums">{day}</span>
                      {list.length > 0 && (
                        <span className={`size-1.5 rounded-full ${net < 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {selected && (
        <div className="flex min-h-11 items-center justify-end">
          <Button size="sm" variant="light" className="min-h-11" onPress={() => setSelected(null)}>
            {t('แสดงทั้งเดือน', 'Show whole month')}
          </Button>
        </div>
      )}

      <div
        role="group"
        aria-label={t('กรองประเภทรายการ', 'Filter by type')}
        className="flex items-stretch rounded-xl border border-border bg-surface p-1"
      >
        <button
          type="button"
          disabled={isLoading}
          aria-pressed={filter === 'income'}
          onClick={() => setFilter((current) => (current === 'income' ? 'all' : 'income'))}
          className={`flex min-h-16 min-w-0 flex-1 flex-col items-start justify-center rounded-lg px-3 py-2 text-left transition-colors ${
            filter === 'income'
              ? 'bg-emerald-50 dark:bg-emerald-950/30'
              : 'hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          <span className="shrink-0 text-xs text-muted">{t('รายรับ', 'Income')}</span>
          <span className="min-w-0 max-w-full truncate tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatTHB(income)}
          </span>
        </button>
        <span aria-hidden="true" className="my-2 w-px shrink-0 bg-border" />
        <button
          type="button"
          disabled={isLoading}
          aria-pressed={filter === 'expense'}
          onClick={() => setFilter((current) => (current === 'expense' ? 'all' : 'expense'))}
          className={`flex min-h-16 min-w-0 flex-1 flex-col items-end justify-center rounded-lg px-3 py-2 text-right transition-colors ${
            filter === 'expense'
              ? 'bg-rose-50 dark:bg-rose-950/30'
              : 'hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          <span className="shrink-0 text-xs text-muted">{t('รายจ่าย', 'Expense')}</span>
          <span className="min-w-0 max-w-full truncate tabular-nums text-rose-600 dark:text-rose-400">
            {formatTHB(expense)}
          </span>
        </button>
      </div>

      <Input
        aria-label={t('ค้นหารายการ', 'Search transactions')}
        placeholder={t('ค้นหาชื่อหรือหมวดหมู่', 'Search name or category')}
        value={query}
        onValueChange={setQuery}
        isClearable
        onClear={() => setQuery('')}
      />

      {isLoading ? (
        <p role="status" className="text-sm text-muted">{t('กำลังโหลดรายการ...', 'Loading transactions...')}</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted">{t('ไม่พบรายการที่ตรงกับเงื่อนไข', 'No matching transactions')}</p>
      ) : (
        <>
          {shownGroups.map(([date, list]) => (
            <section key={date} className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted">{formatFullDate(date)}</h2>
              <Card shadow="none" className={CARD}>
                <CardBody className="divide-y divide-border p-0">
                  {list.map((tx) => (
                    <button key={tx.id} type="button" onClick={() => setEditing(tx)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10">
                      <span className="flex flex-col">
                        <span className="font-medium">{tx.name}</span>
                        <span className="text-xs text-muted">{displayName(tx.category)}{tx.subcategory && ` / ${displayName(tx.subcategory)}`}</span>
                      </span>
                      <span className={`tabular-nums ${amountClass(tx.amountSatang)}`}>
                        {formatTHB(tx.amountSatang)}
                      </span>
                    </button>
                  ))}
                </CardBody>
              </Card>
            </section>
          ))}

          {pageCount > 1 && (
            <Pagination
              aria-label={t('แบ่งหน้ารายการ', 'Transaction pages')}
              className="self-center"
              size="sm"
              showControls
              total={pageCount}
              page={page}
              onChange={setPage}
            />
          )}
        </>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5 lg:bottom-6 lg:left-60">
        <Button
          color="primary"
          radius="full"
          className="pointer-events-auto h-12 w-full text-base font-medium shadow-lg"
          isDisabled={isLoading}
          onPress={() => setIsAdding(true)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="size-5"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          {t('เพิ่มรายการ', 'Add transaction')}
        </Button>
      </div>

      <AddTransactionSheet
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        onSubmit={addTransaction}
      />
      <EditTransactionSheet transaction={editing} onClose={() => setEditing(null)} onChanged={() => void load()} />
    </div>
  );
}
