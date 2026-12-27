'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, CardHeader, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { cardBills, formatTHB } from '@expense-planner/shared';
import type { PaymentMethod, RecurringItem } from '@expense-planner/shared';
import { EditTransactionSheet } from '@/components/add-transaction-sheet';
import { SectionTabs } from '@/components/section-tabs';
import { formatFullDate, todayISO } from '@/lib/date';
import { fetchPaymentMethods, fetchRecurring, fetchTransactionRows, payCardCharges, type TransactionRow } from '@/lib/finance-api';
import { cardName, paymentProviderName } from '@/lib/finance';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

const totalOf = (charges: TransactionRow[]) => charges.reduce((sum, item) => sum - item.amountSatang, 0);

export default function CardUpcomingPage() {
  const [data, setData] = useState<{ methods: PaymentMethod[]; transactions: TransactionRow[]; recurring: RecurringItem[] }>({
    methods: [], transactions: [], recurring: [],
  });
  const [today, setToday] = useState(todayISO);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [paying, setPaying] = useState<TransactionRow[] | null>(null);
  const [paidDate, setPaidDate] = useState(todayISO);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<TransactionRow | null>(null);

  useEffect(() => {
    const nextMidnight = new Date(`${today}T00:00:00+07:00`).getTime() + 86_400_000;
    const timer = setTimeout(() => setToday(todayISO()), Math.max(0, nextMidnight - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [today]);

  function load() {
    setError(false);
    setSelected(new Set());
    Promise.all([fetchPaymentMethods(), fetchTransactionRows(), fetchRecurring()])
      .then(([methods, transactions, recurring]) => setData({ methods, transactions, recurring }))
      .catch((reason: unknown) => {
        setError(true);
        notifyLoadFailed(t('รายจ่ายบัตรเครดิต', 'credit card expenses'), reason);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [today]);

  const result = useMemo(() => {
    try {
      return cardBills(data.methods, data.transactions, data.recurring, today);
    } catch (reason) {
      if (reason instanceof RangeError) return null;
      throw reason;
    }
  }, [data, today]);

  function startPaying(charges: TransactionRow[]) {
    setPaidDate(today);
    setPaying(charges);
  }

  const earliestPaidDate = paying?.reduce((latest, item) => (item.date > latest ? item.date : latest), '') ?? '';
  const validPaidDate = paidDate >= earliestPaidDate && paidDate <= today;

  async function pay() {
    if (!paying || !validPaidDate || saving) return;
    setSaving(true);
    try {
      await payCardCharges(paying, paidDate);
      notifySaved(t('บันทึกการชำระแล้ว', 'Payment recorded'), formatTHB(totalOf(paying)));
      setPaying(null);
    } catch (reason: unknown) {
      notifySaveFailed(reason);
    } finally {
      setSaving(false);
      load();
    }
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const row = (item: TransactionRow, action: React.ReactNode) => (
    <li key={item.id} className="flex min-h-11 items-center gap-2 px-3 text-sm">
      {action}
      <button type="button" onClick={() => setEditing(item)} className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 py-2 pr-2 text-left hover:bg-black/5 dark:hover:bg-white/10">
        <span className="min-w-0">
          <span className="block [overflow-wrap:anywhere]">{item.name}</span>
          <span className="text-xs text-muted">{formatFullDate(item.date)}</span>
        </span>
        <span className="shrink-0 whitespace-nowrap tabular-nums">{formatTHB(-item.amountSatang)}</span>
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('รายจ่ายที่จะถึง', 'Upcoming expenses')}</h1>
      <SectionTabs />
      <p className="text-sm text-muted">
        {t('รายการบัตรเครดิตที่ยังไม่ชำระ จัดตามวันเรียกเก็บ เมื่อชำระแล้วจึงนับเป็นรายจ่ายและขึ้นหน้ารายการ', 'Unpaid card charges by billing date. They count as expenses and appear under Transactions once paid.')}
      </p>
      {loading ? (
        <p role="status" className="text-sm text-muted">{t('กำลังโหลดรายจ่ายบัตร...', 'Loading card expenses...')}</p>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
          <span>{t('โหลดรายจ่ายบัตรไม่สำเร็จ', 'Could not load card expenses')}</span>
          <Button variant="light" className="min-h-11" onPress={load}>{t('ลองอีกครั้ง', 'Try again')}</Button>
        </div>
      ) : !result ? (
        <p role="alert" className="text-sm text-danger">{t('ไม่สามารถคำนวณรายจ่ายบัตรได้ กรุณาตรวจสอบยอดรวม', 'Could not calculate card expenses. Check the totals.')}</p>
      ) : (
        <>
          {result.cards.length === 0 && (
            <p className="text-sm text-muted">
              {t('ยังไม่มีบัตรเครดิต', 'No credit cards yet')}{' '}
              <Link href="/profile/payment-methods" className="text-primary underline">{t('เพิ่มวิธีจ่าย', 'Add a payment method')}</Link>
            </p>
          )}
          {result.cards.map(({ method, bills, projected }) => (
            <Card key={method.id} shadow="none" className={CARD}>
              <CardHeader className="card-heading flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold [overflow-wrap:anywhere]">{cardName(method)}</h2>
                  {method.bankCode && <p className="text-xs text-canvas/80 dark:text-ink">{paymentProviderName(method.bankCode)}</p>}
                </div>
                <span className="text-sm font-semibold tabular-nums">{formatTHB(bills.reduce((sum, bill) => sum + bill.totalSatang, 0))}</span>
              </CardHeader>
              <CardBody className="divide-y divide-border p-0">
                {method.dueDay === undefined && (
                  <p className="px-5 py-3 text-sm text-muted">
                    {t('ยังไม่ได้ตั้งวันเรียกเก็บ จึงแยกบิลตามรอบไม่ได้', 'No billing day is set, so charges cannot be split into bills.')}{' '}
                    <Link href="/profile/payment-methods" className="text-primary underline">{t('ตั้งค่าวิธีจ่าย', 'Set up payment methods')}</Link>
                  </p>
                )}
                {bills.length === 0 && <p className="px-5 py-3 text-sm text-muted">{t('ไม่มียอดค้างชำระ', 'Nothing to pay')}</p>}
                {bills.map((bill) => {
                  const chosen = bill.items.filter((item) => selected.has(item.id));
                  const overdue = bill.dueDate !== undefined && bill.dueDate < today;
                  return (
                    <section key={bill.billingDate ?? 'undated'}>
                      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                        <div className="min-w-0 text-sm">
                          {bill.billingDate && bill.dueDate ? (
                            <>
                              <h3 className="font-semibold">{t('เรียกเก็บ', 'Billed')} {formatFullDate(bill.billingDate)}</h3>
                              <p className={`text-xs ${overdue ? 'text-rose-600 dark:text-rose-400' : 'text-muted'}`}>
                                {overdue ? t('เลยกำหนด', 'Overdue since') : t('ชำระได้ถึง', 'Pay by')} {formatFullDate(bill.dueDate)}
                              </p>
                            </>
                          ) : <h3 className="font-semibold">{t('ยังไม่ชำระ', 'Unpaid')}</h3>}
                        </div>
                        <span className="font-semibold tabular-nums">{formatTHB(bill.totalSatang)}</span>
                      </div>
                      <ul className="divide-y divide-border border-y border-border">
                        {bill.items.map((item) => row(item, (
                          <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                            <input type="checkbox" className="size-5 accent-[#496c4d]" checked={selected.has(item.id)} onChange={() => toggle(item.id)} aria-label={t(`เลือก ${item.name}`, `Select ${item.name}`)} />
                          </label>
                        )))}
                      </ul>
                      <div className="flex flex-wrap justify-end gap-2 px-5 py-3">
                        {chosen.length > 0 && (
                          <Button variant="flat" className="min-h-11" onPress={() => startPaying(chosen)}>
                            {t(`จ่ายที่เลือก (${chosen.length})`, `Pay selected (${chosen.length})`)}
                          </Button>
                        )}
                        <Button color="primary" className="min-h-11" onPress={() => startPaying(bill.items)}>{t('จ่ายทั้งบิล', 'Pay whole bill')}</Button>
                      </div>
                    </section>
                  );
                })}
                {projected.length > 0 && (
                  <section>
                    <h3 className="px-5 pt-3 text-sm font-semibold">{t('รายการประจำที่คาดว่าจะเกิด', 'Expected recurring charges')}</h3>
                    <p className="px-5 pb-2 text-xs text-muted">{t('ยังไม่ได้บันทึก จึงยังไม่รวมในยอดและยังชำระไม่ได้', 'Not recorded yet, so not included in totals or payable.')}</p>
                    <ul className="divide-y divide-border">
                      {projected.map((item) => (
                        <li key={`${item.id}:${item.date}`} className="flex min-h-11 items-center justify-between gap-3 px-5 py-2 text-sm text-muted">
                          <span className="min-w-0">
                            <span className="block [overflow-wrap:anywhere]">{item.name}</span>
                            <span className="text-xs">{formatFullDate(item.date)} · {t('เรียกเก็บ', 'Billed')} {formatFullDate(item.billingDate)}</span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap tabular-nums">{formatTHB(item.amountSatang)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </CardBody>
            </Card>
          ))}
          {result.unassigned.length > 0 && (
            <section className={`overflow-hidden ${CARD}`}>
              <h2 className="card-heading px-5 py-3 text-sm font-semibold">{t('ไม่สามารถระบุบัตร', 'Card cannot be identified')}</h2>
              <p className="px-5 py-3 text-xs text-muted">{t('แตะรายการเพื่อเลือกบัตร หรือกดจ่ายทีละรายการ', 'Tap a charge to choose its card, or pay it on its own.')}</p>
              <ul className="divide-y divide-border border-t border-border">
                {result.unassigned.map((item) => row(item, (
                  <Button variant="flat" className="min-h-11 min-w-16 shrink-0" aria-label={t(`จ่าย ${item.name}`, `Pay ${item.name}`)} onPress={() => startPaying([item])}>{t('จ่าย', 'Pay')}</Button>
                )))}
              </ul>
            </section>
          )}
        </>
      )}
      <Modal isOpen={paying !== null} onOpenChange={(open) => !open && setPaying(null)} size="md">
        <ModalContent>
          <ModalHeader>{t('ยืนยันการชำระ', 'Confirm payment')}</ModalHeader>
          <ModalBody>
            {paying && (
              <>
                <p className="text-sm">
                  {t(`${paying.length} รายการ รวม`, `${paying.length} charges, total`)} <strong className="tabular-nums">{formatTHB(totalOf(paying))}</strong>
                </p>
                <label className="flex flex-col gap-1 text-sm">
                  {t('วันที่ชำระ', 'Payment date')}
                  <input type="date" value={paidDate} min={earliestPaidDate} max={today} onChange={(event) => setPaidDate(event.target.value)} className="min-h-11 rounded-xl border border-border bg-surface px-3 text-base" />
                </label>
                {!validPaidDate && (
                  <p role="alert" className="text-sm text-danger">{t('เลือกวันที่ตั้งแต่วันซื้อจนถึงวันนี้', 'Choose a date from the purchase date up to today')}</p>
                )}
              </>
            )}
          </ModalBody>
          <ModalFooter>
            <Button className="min-h-11" variant="light" onPress={() => setPaying(null)}>{messages.common.close}</Button>
            <Button className="min-h-11" color="primary" isLoading={saving} isDisabled={!validPaidDate} onPress={pay}>{t('ยืนยันจ่าย', 'Confirm')}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <EditTransactionSheet transaction={editing} onClose={() => setEditing(null)} onChanged={load} />
    </div>
  );
}
