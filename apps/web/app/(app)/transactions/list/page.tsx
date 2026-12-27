'use client';

import { useEffect, useMemo, useState } from 'react';
import { Autocomplete, AutocompleteItem, Button, Card, CardBody, Pagination } from '@heroui/react';
import { cashTransactions, formatTHB } from '@expense-planner/shared';
import type { PaymentMethod, Transaction } from '@expense-planner/shared';
import { formatFullDate, formatMonthYear, isoFromParts, monthMatrix, todayISO } from '@/lib/date';
import { createTransaction, fetchPaymentMethods, fetchTransactionRows, type TransactionRow } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { AddTransactionSheet, EditTransactionSheet } from '@/components/add-transaction-sheet';
import { cardPaymentLabel, CardPaymentSheet } from '@/components/card-payment';
import { SectionTabs } from '@/components/section-tabs';
import { groupCardPayments, paymentSuffix, transactionSearchSuggestions, type CardPaymentGroup } from '@/lib/finance';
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
  const [openPayment, setOpenPayment] = useState<CardPaymentGroup<TransactionRow> | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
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
    fetchPaymentMethods()
      .then(setMethods)
      .catch((error: unknown) => notifyLoadFailed(t('วิธีจ่าย', 'payment methods'), error));
  }, []);

  async function addTransaction(tx: Transaction) {
    try {
      const created = await createTransaction(tx);
      setItems((current) => [{ ...created, version: 0, editable: true }, ...current]);
      notifySaved(created.paymentKind === 'card' ? t('บันทึกแล้ว ดูได้ที่ "รายจ่ายที่จะถึง"', 'Saved. See it under Upcoming expenses') : t('เพิ่มรายการแล้ว', 'Transaction added'), `${created.name} ${formatTHB(created.amountSatang)}`);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
      return false;
    }
  }

  // บัตรเครดิตขึ้นหน้านี้เมื่อชำระแล้ว ในวันที่ชำระ
  const ledger = useMemo(() => cashTransactions(items), [items]);

  const byDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of ledger) {
      const list = map.get(tx.date);
      if (list) list.push(tx);
      else map.set(tx.date, [tx]);
    }
    return map;
  }, [ledger]);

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
      ledger.filter(
        (tx) => tx.date.startsWith(monthPrefix) && (!selected || tx.date === selected),
      ),
    [ledger, monthPrefix, selected],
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

  const searchSuggestions = useMemo(
    () => transactionSearchSuggestions(periodItems, filter, query),
    [periodItems, filter, query],
  );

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

  const monthLabel = formatMonthYear(new Date(Date.UTC(year, month - 1, 1)));
  const periodLabel = selected ? formatFullDate(selected) : `${t('ทั้งเดือน', 'Whole month')} · ${monthLabel}`;
  const isFiltered = filter !== 'all' || query.trim() !== '';

  const weeks = monthMatrix(year, month);
  const weekdays = [
    t('อา', 'Su'), t('จ', 'Mo'), t('อ', 'Tu'), t('พ', 'We'), t('พฤ', 'Th'), t('ศ', 'Fr'), t('ส', 'Sa'),
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('รายการ', 'Transactions')}</h1>
        <Button color="primary" radius="full" className="hidden min-h-11 px-6 font-medium lg:flex" isDisabled={isLoading} onPress={() => setIsAdding(true)}>
          + {t('เพิ่มรายการ', 'Add transaction')}
        </Button>
      </header>
      <SectionTabs />

      {/* ยอดของช่วงที่เลือก และเป็นตัวกรองประเภทไปในตัว */}
      <div
        role="group"
        aria-label={t('กรองประเภทรายการ', 'Filter by type')}
        className="amount-cards grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4"
      >
        {([
          ['all', t('คงเหลือ', 'Net'), t('ดูทั้งหมด', 'Show all'), income - expense],
          ['income', t('รายรับ', 'Income'), t('ดูเฉพาะรายรับ', 'Income only'), income],
          ['expense', t('รายจ่าย', 'Expense'), t('ดูเฉพาะรายจ่าย', 'Expenses only'), expense],
        ] as const).map(([key, label, hint, amount]) => (
          <button
            key={key}
            type="button"
            disabled={isLoading}
            aria-pressed={filter === key}
            onClick={() => setFilter((current) => (current === key ? 'all' : key))}
            className={`flex min-h-32 min-w-0 flex-col justify-between gap-4 rounded-[1.5rem] border-2 bg-surface p-5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:p-6 ${
              key === 'all' ? 'col-span-2 lg:col-span-1' : ''
            } ${filter !== key
              ? 'border-border shadow-[0_8px_30px_-20px_rgba(39,56,43,0.2)] hover:shadow-md'
              : `shadow-md ${key === 'income' ? 'border-emerald-700 dark:border-emerald-400' : key === 'expense' ? 'border-rose-700 dark:border-rose-400' : 'border-ink dark:border-muted'}`}`}
          >
            <span className="flex items-center gap-2 text-sm font-medium text-muted">
              {key !== 'all' && (
                <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-full text-base ${key === 'income' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300'}`}>
                  {key === 'income' ? '↗' : '↘'}
                </span>
              )}
              {label}
            </span>
            <span className={`max-w-full break-all font-semibold tracking-tight tabular-nums ${key === 'all' ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-2xl'} ${key === 'income' ? 'text-emerald-700 dark:text-emerald-400' : key === 'expense' ? 'text-rose-700 dark:text-rose-400' : 'text-ink'}`}>
              {isLoading ? '–' : formatTHB(amount)}
            </span>
            <span className="text-xs text-muted max-lg:sr-only">{hint}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
      <div className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-6">
      <Card shadow="none" className={CARD}>
        <CardBody className="p-0">
          <button
            type="button"
            aria-expanded={isCalendarOpen}
            aria-controls="tx-calendar"
            onClick={() => setIsCalendarOpen((open) => !open)}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left xl:hidden"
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
                {periodLabel}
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

          {/* จอกว้างกางปฏิทินตลอด จอเล็กพับได้ */}
            <div id="tx-calendar" className={`${isCalendarOpen ? 'flex' : 'hidden'} flex-col gap-4 border-t border-border p-4 xl:flex xl:border-t-0`}>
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
                <span className="font-medium">{monthLabel}</span>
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
                          ? 'bg-ink font-medium text-canvas dark:bg-primary dark:text-primary-foreground'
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
        </CardBody>
      </Card>

      </div>

      <div className="flex min-w-0 flex-col gap-4">
      <Autocomplete
        aria-label={t('ค้นหารายการ', 'Search transactions')}
        placeholder={t('ค้นหาชื่อหรือหมวดหมู่', 'Search name or category')}
        inputValue={query}
        onInputChange={setQuery}
        onSelectionChange={(key) => { if (key !== null) setQuery(String(key)); }}
        menuTrigger="focus"
        allowsCustomValue
        isClearable
        onClear={() => setQuery('')}
        size="lg"
        inputProps={{ classNames: { inputWrapper: 'border border-border bg-surface shadow-sm' } }}
        listboxProps={{ hideEmptyContent: false, emptyContent: t('ไม่พบคำแนะนำ', 'No suggestions found') }}
      >
        {searchSuggestions.map((option) => (
          <AutocompleteItem key={option} textValue={option}>{option}</AutocompleteItem>
        ))}
      </Autocomplete>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-muted">
          <span className="font-medium text-ink max-xl:sr-only">{periodLabel} · </span>
          {!isLoading && t(`${visible.length} รายการ`, `${visible.length} ${visible.length === 1 ? 'item' : 'items'}`)}
        </p>
        {selected && (
          <Button size="sm" variant="flat" radius="full" className="min-h-11 px-4" onPress={() => setSelected(null)}>
            {t('แสดงทั้งเดือน', 'Show whole month')}
          </Button>
        )}
      </div>
      {isLoading ? (
        <p role="status" className="text-sm text-muted">{t('กำลังโหลดรายการ...', 'Loading transactions...')}</p>
      ) : groups.length === 0 ? (
        <div className={`flex flex-col items-center gap-3 px-4 py-12 text-center ${CARD}`}>
          <p className="text-sm text-muted">
            {isFiltered
              ? t('ไม่พบรายการที่ตรงกับเงื่อนไข', 'No matching transactions')
              : t('ยังไม่มีรายการในช่วงนี้', 'No transactions in this period')}
          </p>
          {isFiltered && (
            <Button variant="flat" radius="full" className="min-h-11" onPress={() => { setQuery(''); setFilter('all'); }}>
              {t('ล้างตัวกรอง', 'Clear filters')}
            </Button>
          )}
        </div>
      ) : (
        <>
          {shownGroups.map(([date, list]) => (
            <section key={date}>
              <Card shadow="none" className={CARD}>
                <CardBody className="divide-y divide-border p-0">
                  <div className="card-heading flex items-center justify-between gap-3 px-4 py-3 text-sm lg:px-6">
                    <h2 className="text-base">{formatFullDate(date)}</h2>
                    <span className="tabular-nums">{t('รวม', 'Total')} {formatTHB(list.reduce((sum, tx) => sum + tx.amountSatang, 0))}</span>
                  </div>
                  {groupCardPayments(list, items).map((tx) => 'items' in tx ? (
                    <button key={tx.id} type="button" onClick={() => setOpenPayment(tx)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10 lg:px-6">
                      <span className="flex min-w-0 flex-col">
                        <span className="break-words font-medium">{cardPaymentLabel(tx, methods)}</span>
                        <span className="text-xs text-muted">{t(`${tx.items.length} รายการ · กดเพื่อดู`, `${tx.items.length} charges · View`)}</span>
                      </span>
                      <span className={`shrink-0 font-medium tabular-nums ${amountClass(tx.totalSatang)}`}>
                        {formatTHB(tx.totalSatang)}
                      </span>
                    </button>
                  ) : (
                    <button key={tx.id} type="button" onClick={() => setEditing(tx)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10 lg:px-6">
                      <span className="flex min-w-0 flex-col">
                        <span className="break-words font-medium">{tx.name}</span>
                        <span className="text-xs text-muted">{displayName(tx.category)}{tx.subcategory && ` / ${displayName(tx.subcategory)}`}{paymentSuffix(tx)}</span>
                      </span>
                      <span className={`shrink-0 font-medium tabular-nums ${amountClass(tx.amountSatang)}`}>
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
      </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5 lg:hidden">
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
      <CardPaymentSheet payment={openPayment} methods={methods} onClose={() => setOpenPayment(null)} onChanged={() => void load()} />
    </div>
  );
}
