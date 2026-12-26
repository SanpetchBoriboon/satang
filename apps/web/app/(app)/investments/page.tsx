'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, CardBody, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import {
  bahtText,
  calculateInvestmentSummary,
  formatTHB,
  InvestmentPlanSchema,
  InvestmentValuationSchema,
  parseTHB,
} from '@expense-planner/shared';
import type { InvestmentPlan, Transaction } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { formatFullDate, todayISO } from '@/lib/date';
import { contributeToPlan, deleteInvestmentPlan, fetchInvestmentPlans, fetchTransactions, saveInvestmentPlan, type Stored } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { t } from '@/i18n';

type Editor =
  | { kind: 'plan'; plan?: Stored<InvestmentPlan> }
  | { kind: 'contribution'; plan: Stored<InvestmentPlan>; initialDate?: string }
  | { kind: 'valuation'; plan: Stored<InvestmentPlan> };

function InvestmentForm({
  editor,
  busy,
  onClose,
  onSave,
}: {
  editor: Editor;
  busy: boolean;
  onClose: () => void;
  onSave: (plan: InvestmentPlan | undefined, amount: number | undefined, date: string) => Promise<void>;
}) {
  const [name, setName] = useState(editor.plan?.name ?? '');
  const [goal, setGoal] = useState(editor.plan?.goalSatang ? bahtText(editor.plan.goalSatang) : '');
  const [monthly, setMonthly] = useState(editor.plan?.monthlySatang ? bahtText(editor.plan.monthlySatang) : '');
  const [monthlyDay, setMonthlyDay] = useState(editor.plan?.monthlyDay?.toString() ?? '');
  const [initial, setInitial] = useState(editor.plan?.initialSatang ? bahtText(editor.plan.initialSatang) : '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() =>
    editor.kind === 'contribution' && editor.initialDate !== undefined ? editor.initialDate : todayISO(),
  );
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (editor.kind === 'plan') {
      if (monthlyDay.trim() && (!/^\d{1,2}$/.test(monthlyDay.trim()) || Number(monthlyDay) < 1 || Number(monthlyDay) > 31)) {
        setError(t('วันลงทุนต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 31', 'Investment day must be a whole number from 1 to 31'));
        return;
      }
      const goalSatang = goal.trim() ? parseTHB(goal) : undefined;
      const monthlySatang = monthly.trim() ? parseTHB(monthly) : undefined;
      const parsed = InvestmentPlanSchema.safeParse({
        id: editor.plan?.id ?? crypto.randomUUID(),
        name,
        goalSatang,
        monthlySatang,
        monthlyDay: monthlyDay.trim() ? Number(monthlyDay) : undefined,
        initialSatang: initial.trim() ? parseTHB(initial) : undefined,
        valuations: editor.plan?.valuations ?? [],
      });
      if (!parsed.success) {
        setError(t('กรอกชื่อแผน และจำนวนเงินที่มากกว่า 0 เป็นบาท ทศนิยมไม่เกิน 2 ตำแหน่ง', 'Enter a plan name and amounts in baht above 0, up to 2 decimal places'));
        return;
      }
      await onSave(parsed.data, undefined, date);
      return;
    }

    const satang = parseTHB(amount);
    if (
      satang === null ||
      (editor.kind === 'contribution' && satang === 0) ||
      !InvestmentValuationSchema.safeParse({ date, valueSatang: satang }).success ||
      date > todayISO()
    ) {
      setError(t('กรอกจำนวนเงินให้ถูกต้อง และเลือกวันที่ไม่เกินวันนี้', 'Enter a valid amount and a date no later than today'));
      return;
    }
    await onSave(undefined, satang, date);
  }

  const title = editor.kind === 'plan'
    ? editor.plan ? t('แก้ไขแผนลงทุน', 'Edit investment plan') : t('สร้างแผนลงทุน', 'Create investment plan')
    : editor.kind === 'contribution' ? t('บันทึกเงินลงทุน', 'Record investment') : t('ประเมินมูลค่า', 'Update value');

  return (
    <Modal isOpen onOpenChange={(open) => !open && !busy && onClose()} size="lg" scrollBehavior="inside">
      <ModalContent>
        <form onSubmit={submit}>
          <ModalHeader>{title}</ModalHeader>
          <ModalBody className="gap-4">
            {editor.kind === 'plan' ? (
              <>
                <Input label={t('ชื่อแผน', 'Plan name')} isRequired value={name} onValueChange={setName} />
                <Input label={t('เงินที่ลงทุนอยู่ก่อนแล้ว (บาท)', 'Already invested (THB)')} description={t('ไม่บังคับ นับในยอดสะสม ไม่สร้างรายจ่าย', 'Optional. Counts toward total; no expense is created.')} inputMode="decimal" value={initial} onValueChange={setInitial} />
                <Input label={t('เป้าหมายเงินลงทุน (บาท)', 'Investment goal (THB)')} description={t('ไม่บังคับ', 'Optional')} inputMode="decimal" value={goal} onValueChange={setGoal} />
                <Input label={t('เงินลงทุนต่อเดือน (บาท)', 'Monthly investment (THB)')} description={t('ไม่บังคับ เป็นเป้าหมาย ไม่ได้สร้างรายการอัตโนมัติ', 'Optional target. No transactions are created automatically.')} inputMode="decimal" value={monthly} onValueChange={setMonthly} />
                <Input label={t('วันที่ลงทุนประจำเดือน', 'Monthly investment day')} description={t('ไม่บังคับ ระบุวันที่ 1–31 เดือนที่สั้นกว่าจะใช้วันสุดท้ายของเดือน', 'Optional, 1–31. Shorter months use the last day.')} inputMode="numeric" value={monthlyDay} onValueChange={setMonthlyDay} />
              </>
            ) : (
              <>
                <p className="text-sm text-muted">{editor.plan.name}</p>
                <Input label={editor.kind === 'contribution' ? t('จำนวนเงินลงทุน (บาท)', 'Investment amount (THB)') : t('มูลค่าประเมิน (บาท)', 'Current value (THB)')} isRequired inputMode="decimal" value={amount} onValueChange={setAmount} />
                <Input label={t('วันที่', 'Date')} isRequired type="date" max={todayISO()} value={date} onValueChange={setDate} />
                {editor.kind === 'contribution' && editor.initialDate === '' && (
                  <p className="text-xs text-muted">{t('แผนนี้ยังไม่ได้ตั้งวันที่ลงทุน กรุณาเลือกวันที่', 'This plan has no investment day. Choose a date.')}</p>
                )}
                {editor.kind === 'contribution' && date > todayISO() && (
                  <p className="text-xs text-muted">{t('วันที่ลงทุนตามรอบยังมาไม่ถึง กรุณาเลือกวันที่ไม่เกินวันนี้', 'The scheduled date is in the future. Choose today or earlier.')}</p>
                )}
                <p className="text-xs text-muted">
                  {editor.kind === 'contribution'
                    ? t('จะสร้างรายจ่ายหมวดลงทุนในหน้ารายการด้วย', 'Also creates an Investment expense in Transactions')
                    : t('ประเมินด้วยตนเอง หากเลือกวันที่เคยประเมิน จะบันทึกทับมูลค่าของวันนั้น', 'Entered manually. Picking a date you used before replaces that value.')}
                </p>
              </>
            )}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" isDisabled={busy} onPress={onClose}>{t('ยกเลิก', 'Cancel')}</Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={busy}>{t('บันทึก', 'Save')}</Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}

export default function InvestmentsPage() {
  const [plans, setPlans] = useState<Stored<InvestmentPlan>[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);

  const load = () =>
    Promise.all([fetchInvestmentPlans(), fetchTransactions()])
      .then(([loadedPlans, loadedTransactions]) => {
        for (const plan of loadedPlans) {
          calculateInvestmentSummary(loadedTransactions.filter((tx) => tx.investmentPlanId === plan.id), undefined, plan.initialSatang);
        }
        setPlans(loadedPlans);
        setTransactions(loadedTransactions);
      });
  /** หลังบันทึกไม่สำเร็จ: โหลดล่าสุดโดยไม่ปิดฟอร์มที่กรอกค้างไว้ */
  const reload = () => load().catch((error: unknown) => notifyLoadFailed(t('แผนลงทุน', 'investment plans'), error));

  useEffect(() => {
    load()
      .catch((error: unknown) => {
        setLoadError(true);
        notifyLoadFailed(t('แผนลงทุน', 'investment plans'), error);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading || !window.location.hash.startsWith('#investment-')) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [loading]);

  useEffect(() => {
    if (loading || loadError) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('contribute')) return;
    const planId = url.searchParams.get('contribute');
    const initialDate = url.searchParams.get('date') ?? '';
    url.searchParams.delete('contribute');
    url.searchParams.delete('date');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);

    const plan = plans.find((item) => item.id === planId);
    if (!plan) {
      notifyLoadFailed(t('แผนลงทุน', 'investment plan'), new Error(t('ไม่พบแผนที่ต้องการบันทึกเงินลงทุน', 'Plan to record was not found')));
    } else if (initialDate && !InvestmentValuationSchema.safeParse({ date: initialDate, valueSatang: 0 }).success) {
      notifyLoadFailed(t('วันที่ลงทุน', 'investment date'), new Error(t('วันที่ลงทุนไม่ถูกต้อง', 'Invalid investment date')));
    } else {
      setEditor({ kind: 'contribution', plan, initialDate });
    }
  }, [loading, loadError, plans]);

  async function save(plan: InvestmentPlan | undefined, amount: number | undefined, date: string) {
    if (!editor || busy) return;
    setBusy(true);
    try {
      if (editor.kind === 'contribution') {
        if (amount === undefined) throw new Error(t('ข้อมูลที่จะบันทึกไม่ถูกต้อง', 'Invalid data to save'));
        const result = await contributeToPlan(editor.plan, { date, amountSatang: amount });
        setPlans((current) => current.map((item) => (item.id === result.plan.id ? result.plan : item)));
        setTransactions((current) => [result.transaction, ...current]);
      } else {
        const changed = editor.kind === 'plan'
          ? plan
          : amount === undefined
            ? undefined
            : {
                ...editor.plan,
                valuations: [...editor.plan.valuations.filter((value) => value.date !== date), { date, valueSatang: amount }],
              };
        if (!changed) throw new Error(t('ข้อมูลที่จะบันทึกไม่ถูกต้อง', 'Invalid data to save'));
        const saved = await saveInvestmentPlan(changed, editor.plan?.version);
        setPlans((current) => editor.plan ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]);
      }
      setEditor(null);
      notifySaved(t('บันทึกสำเร็จ', 'Saved'));
    } catch (error: unknown) {
      notifySaveFailed(error);
      void reload();
    } finally {
      setBusy(false);
    }
  }

  async function remove(plan: Stored<InvestmentPlan>) {
    if (busy || !window.confirm(t(`ลบแผน "${plan.name}" และประวัติมูลค่าประเมินทั้งหมด? รายจ่ายที่บันทึกไว้จะยังคงอยู่`, `Delete plan "${plan.name}" and all its value history? Recorded expenses are kept.`))) return;
    setBusy(true);
    try {
      await deleteInvestmentPlan(plan);
      setPlans((current) => current.filter((item) => item.id !== plan.id));
      notifySaved(t('ลบแผนลงทุนแล้ว', 'Investment plan deleted'), t('รายจ่ายที่บันทึกไว้ยังคงอยู่', 'Recorded expenses are kept'));
    } catch (error: unknown) {
      notifySaveFailed(error);
      void reload();
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return <p role="alert" className="text-sm text-danger">{t('โหลดแผนลงทุนไม่สำเร็จ กรุณารีเฟรชเพื่อลองอีกครั้ง', 'Could not load investment plans. Refresh to try again.')}</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <BackLink href="/planning" label={t('วางแผน', 'Planning')} />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('แผนลงทุน', 'Investment plans')}</h1>
        <Button color="primary" className="min-h-11" isDisabled={loading || busy} onPress={() => setEditor({ kind: 'plan' })}>{t('สร้างแผน', 'New plan')}</Button>
      </div>
      {loading ? <p role="status" className="text-sm text-muted">{t('กำลังโหลดแผนลงทุน...', 'Loading investment plans...')}</p> : plans.length === 0 && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted">{t('ยังไม่มีแผนลงทุน เริ่มต้นด้วยการสร้างแผน', 'No investment plans yet. Create one to start.')}</p>
        </div>
      )}
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-2 xl:items-start">
      {plans.map((plan) => {
        const contributions = transactions.filter((tx) => tx.investmentPlanId === plan.id);
        const valuations = [...plan.valuations].sort((a, b) => b.date.localeCompare(a.date));
        const latest = valuations[0];
        const summary = calculateInvestmentSummary(contributions, latest, plan.initialSatang);
        const monthTotal = calculateInvestmentSummary(contributions.filter((tx) => tx.date.startsWith(todayISO().slice(0, 7)))).investedSatang;
        const newerContributions = latest && contributions.some((tx) => tx.date > latest.date);
        return (
          <Card key={plan.id} id={`investment-${plan.id}`} shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
            <CardBody className="gap-4 p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold">{plan.name}</h2>
                <Button size="sm" variant="light" className="min-h-11" isDisabled={busy} onPress={() => setEditor({ kind: 'plan', plan })}>{t('แก้ไข', 'Edit')}</Button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted">{t('ลงทุนสะสม', 'Total invested')}</p>
                  <p className="font-medium tabular-nums">{formatTHB(summary.investedSatang)}</p>
                  {plan.initialSatang && <p className="text-xs text-muted">{t('รวมยอดเดิม', 'Incl. prior')} {formatTHB(plan.initialSatang)}</p>}
                </div>
                <div><p className="text-muted">{t('เป้าหมายลงทุน', 'Goal')}</p><p className="tabular-nums">{plan.goalSatang ? formatTHB(plan.goalSatang) : t('ไม่ได้ตั้ง', 'Not set')}</p></div>
                <div><p className="text-muted">{t('ลงทุนเดือนนี้', 'This month')}</p><p className="tabular-nums">{formatTHB(monthTotal)}</p></div>
                <div><p className="text-muted">{t('เป้าหมายต่อเดือน', 'Monthly target')}</p><p className="tabular-nums">{plan.monthlySatang ? formatTHB(plan.monthlySatang) : t('ไม่ได้ตั้ง', 'Not set')}</p></div>
                <div><p className="text-muted">{t('วันที่ลงทุนประจำ', 'Investment day')}</p><p>{plan.monthlyDay ? t(`วันที่ ${plan.monthlyDay} ของเดือน`, `Day ${plan.monthlyDay} monthly`) : t('ยังไม่ได้ตั้ง', 'Not set')}</p></div>
              </div>
              <div className="rounded-lg bg-default-100 p-3 text-sm">
                {latest ? (
                  <>
                    <p className="text-muted">{t('มูลค่าประเมิน ณ', 'Value as of')} {formatFullDate(latest.date)}</p>
                    <p className="font-medium tabular-nums">{formatTHB(latest.valueSatang)}</p>
                    {summary.returnSatang !== undefined && <p className="text-muted">{t('กำไร/ขาดทุน ณ วันประเมิน', 'Gain/loss on that date')}: {formatTHB(summary.returnSatang)}</p>}
                    {newerContributions && <p className="text-muted">{t('มีเงินลงทุนหลังวันประเมิน มูลค่าล่าสุดอาจไม่เป็นปัจจุบัน', 'You invested after this date, so the value may be outdated')}</p>}
                    <p className="text-xs text-muted">{t('เทียบเงินลงทุนถึงวันประเมิน รวมรายการในวันเดียวกัน', 'Compared with money invested up to and including that date')}</p>
                  </>
                ) : <p className="text-muted">{t('ยังไม่มีการประเมินมูลค่า', 'No value recorded yet')}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button color="primary" variant="flat" className="min-h-11" isDisabled={busy} onPress={() => setEditor({ kind: 'contribution', plan })}>{t('บันทึกเงินลงทุน', 'Record investment')}</Button>
                <Button variant="flat" className="min-h-11" isDisabled={busy} onPress={() => setEditor({ kind: 'valuation', plan })}>{t('ประเมินมูลค่า', 'Update value')}</Button>
              </div>
              <details className="text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-medium">{t('ประวัติเงินลงทุนและมูลค่า', 'Investment and value history')}</summary>
                <ul className="divide-y divide-border">
                  {[...contributions.map((tx) => ({ id: tx.id, date: tx.date, text: `${t('ลงทุน', 'Invested')} ${formatTHB(-tx.amountSatang)}` })),
                    ...valuations.map((value) => ({ id: `valuation-${value.date}`, date: value.date, text: `${t('ประเมิน', 'Value')} ${formatTHB(value.valueSatang)}` }))]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((item) => <li key={item.id} className="flex justify-between gap-2 py-2"><span>{formatFullDate(item.date)}</span><span className="tabular-nums">{item.text}</span></li>)}
                </ul>
                {contributions.length + valuations.length === 0 && <p className="text-muted">{t('ยังไม่มีประวัติ', 'No history yet')}</p>}
              </details>
              <Button variant="light" color="danger" className="min-h-11 self-start" isDisabled={busy} onPress={() => remove(plan)}>{t('ลบแผน', 'Delete plan')}</Button>
            </CardBody>
          </Card>
        );
      })}
      </div>
      {editor && <InvestmentForm key={`${editor.kind}-${editor.plan?.id ?? 'new'}`} editor={editor} busy={busy} onClose={() => setEditor(null)} onSave={save} />}
    </div>
  );
}
