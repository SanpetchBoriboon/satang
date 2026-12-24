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
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import { createSampleInvestments, hasSampleInvestments, loadInvestmentPlans, removeSampleInvestments, saveInvestmentPlans } from '@/mock/investments';
import { loadTransactions, saveTransactions } from '@/mock/transactions';
import { isMockup } from '@/mock/mode';

type Editor =
  | { kind: 'plan'; plan?: InvestmentPlan }
  | { kind: 'contribution'; plan: InvestmentPlan; initialDate?: string }
  | { kind: 'valuation'; plan: InvestmentPlan };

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
        setError('วันลงทุนต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 31');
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
        valuations: editor.plan?.valuations ?? [],
      });
      if (!parsed.success) {
        setError('กรอกชื่อแผน และจำนวนเงินที่มากกว่า 0 เป็นบาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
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
      setError('กรอกจำนวนเงินให้ถูกต้อง และเลือกวันที่ไม่เกินวันนี้');
      return;
    }
    await onSave(undefined, satang, date);
  }

  const title = editor.kind === 'plan'
    ? editor.plan ? 'แก้ไขแผนลงทุน' : 'สร้างแผนลงทุน'
    : editor.kind === 'contribution' ? 'บันทึกเงินลงทุน' : 'ประเมินมูลค่า';

  return (
    <Modal isOpen onOpenChange={(open) => !open && !busy && onClose()} size="lg" scrollBehavior="inside">
      <ModalContent>
        <form onSubmit={submit}>
          <ModalHeader>{title}</ModalHeader>
          <ModalBody className="gap-4">
            {editor.kind === 'plan' ? (
              <>
                <Input label="ชื่อแผน" isRequired value={name} onValueChange={setName} />
                <Input label="เป้าหมายเงินลงทุน (บาท)" description="ไม่บังคับ" inputMode="decimal" value={goal} onValueChange={setGoal} />
                <Input label="เงินลงทุนต่อเดือน (บาท)" description="ไม่บังคับ เป็นเป้าหมาย ไม่ได้สร้างรายการอัตโนมัติ" inputMode="decimal" value={monthly} onValueChange={setMonthly} />
                <Input label="วันที่ลงทุนประจำเดือน" description="ไม่บังคับ ระบุวันที่ 1–31 เดือนที่สั้นกว่าจะใช้วันสุดท้ายของเดือน" inputMode="numeric" value={monthlyDay} onValueChange={setMonthlyDay} />
              </>
            ) : (
              <>
                <p className="text-sm text-muted">{editor.plan.name}</p>
                <Input label={editor.kind === 'contribution' ? 'จำนวนเงินลงทุน (บาท)' : 'มูลค่าประเมิน (บาท)'} isRequired inputMode="decimal" value={amount} onValueChange={setAmount} />
                <Input label="วันที่" isRequired type="date" max={todayISO()} value={date} onValueChange={setDate} />
                {editor.kind === 'contribution' && editor.initialDate === '' && (
                  <p className="text-xs text-muted">แผนนี้ยังไม่ได้ตั้งวันที่ลงทุน กรุณาเลือกวันที่</p>
                )}
                {editor.kind === 'contribution' && date > todayISO() && (
                  <p className="text-xs text-muted">วันที่ลงทุนตามรอบยังมาไม่ถึง กรุณาเลือกวันที่ไม่เกินวันนี้</p>
                )}
                <p className="text-xs text-muted">
                  {editor.kind === 'contribution'
                    ? 'จะสร้างรายจ่ายหมวดลงทุนในหน้ารายการด้วย'
                    : 'ประเมินด้วยตนเอง หากเลือกวันที่เคยประเมิน จะบันทึกทับมูลค่าของวันนั้น'}
                </p>
              </>
            )}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" isDisabled={busy} onPress={onClose}>ยกเลิก</Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={busy}>บันทึก</Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}

export default function InvestmentsPage() {
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [sampleError, setSampleError] = useState('');

  useEffect(() => {
    Promise.all([loadInvestmentPlans(), loadTransactions()])
      .then(([loadedPlans, loadedTransactions]) => {
        for (const plan of loadedPlans) {
          calculateInvestmentSummary(loadedTransactions.filter((tx) => tx.investmentPlanId === plan.id));
        }
        setPlans(loadedPlans);
        setTransactions(loadedTransactions);
      })
      .catch((error: unknown) => {
        setLoadError(true);
        notifyLoadFailed('แผนลงทุน', error);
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
      notifyLoadFailed('แผนลงทุน', new Error('ไม่พบแผนที่ต้องการบันทึกเงินลงทุน'));
    } else if (initialDate && !InvestmentValuationSchema.safeParse({ date: initialDate, valueSatang: 0 }).success) {
      notifyLoadFailed('วันที่ลงทุน', new Error('วันที่ลงทุนไม่ถูกต้อง'));
    } else {
      setEditor({ kind: 'contribution', plan, initialDate });
    }
  }, [loading, loadError, plans]);

  async function addSamples() {
    if (busy || !window.confirm('เพิ่มแผนลงทุนตัวอย่าง 2 แผนและรายจ่ายตัวอย่าง 3 รายการ? ยอดตัวอย่างจะรวมในการคำนวณรายจ่ายและงบ')) return;
    setBusy(true);
    setSampleError('');
    try {
      const result = await createSampleInvestments();
      setPlans(result.plans);
      setTransactions(result.transactions);
      notifySaved(true, 'เพิ่มข้อมูลตัวอย่างแล้ว');
    } catch (error: unknown) {
      setSampleError(error instanceof Error ? error.message : 'เพิ่มข้อมูลตัวอย่างไม่สำเร็จ กรุณารีเฟรชและตรวจสอบ');
    } finally {
      setBusy(false);
    }
  }

  async function removeSamples() {
    if (busy || !window.confirm('ลบแผนและรายจ่ายตัวอย่างทั้งหมด? รายจ่ายที่เพิ่มเองจะยังคงอยู่')) return;
    setBusy(true);
    setSampleError('');
    try {
      const result = await removeSampleInvestments();
      setPlans(result.plans);
      setTransactions(result.transactions);
      notifySaved(true, 'ลบข้อมูลตัวอย่างแล้ว');
    } catch (error: unknown) {
      setSampleError(error instanceof Error ? error.message : 'ลบข้อมูลตัวอย่างไม่สำเร็จ กรุณารีเฟรชและตรวจสอบ');
    } finally {
      setBusy(false);
    }
  }

  async function save(plan: InvestmentPlan | undefined, amount: number | undefined, date: string) {
    if (!editor || busy) return;
    setBusy(true);
    try {
      const currentPlans = await loadInvestmentPlans();
      const current = editor.plan && currentPlans.find((item) => item.id === editor.plan?.id);
      if (editor.plan && !current) throw new Error('ไม่พบแผนลงทุน อาจถูกลบจากหน้าอื่นแล้ว');
      if (editor.kind === 'contribution' && current && amount !== undefined) {
        const currentTransactions = await loadTransactions();
        const transaction: Transaction = {
          id: crypto.randomUUID(),
          name: `ลงทุน ${current.name}`,
          category: 'ลงทุน',
          date,
          amountSatang: -amount,
          investmentPlanId: current.id,
        };
        calculateInvestmentSummary([...currentTransactions.filter((tx) => tx.investmentPlanId === current.id), transaction]);
        const updated = [transaction, ...currentTransactions];
        if (!await saveTransactions(updated)) {
          notifySaved(false, '');
          return;
        }
        setTransactions(updated);
      } else {
        let updated: InvestmentPlan[];
        if (editor.kind === 'plan' && plan) {
          updated = current
            ? currentPlans.map((item) => item.id === current.id ? { ...plan, valuations: current.valuations } : item)
            : [...currentPlans, plan];
        } else if (editor.kind === 'valuation' && current && amount !== undefined) {
          updated = currentPlans.map((item) => item.id === current.id
            ? { ...item, valuations: [...item.valuations.filter((value) => value.date !== date), { date, valueSatang: amount }] }
            : item);
        } else {
          throw new Error('ข้อมูลที่จะบันทึกไม่ถูกต้อง');
        }
        if (!await saveInvestmentPlans(updated)) {
          notifySaved(false, '');
          return;
        }
        setPlans(updated);
      }
      setEditor(null);
      notifySaved(true, 'บันทึกสำเร็จ');
    } catch (error: unknown) {
      notifyLoadFailed('หรือบันทึกแผนลงทุน', error);
    } finally {
      setBusy(false);
    }
  }

  async function remove(plan: InvestmentPlan) {
    if (busy || !window.confirm(`ลบแผน "${plan.name}" และประวัติมูลค่าประเมินทั้งหมด? รายจ่ายที่บันทึกไว้จะยังคงอยู่`)) return;
    setBusy(true);
    try {
      const current = await loadInvestmentPlans();
      if (!current.some((item) => item.id === plan.id)) throw new Error('ไม่พบแผนลงทุน อาจถูกลบจากหน้าอื่นแล้ว');
      const updated = current.filter((item) => item.id !== plan.id);
      if (!await saveInvestmentPlans(updated)) {
        notifySaved(false, '');
        return;
      }
      setPlans(updated);
      notifySaved(true, 'ลบแผนลงทุนแล้ว', 'รายจ่ายที่บันทึกไว้ยังคงอยู่');
    } catch (error: unknown) {
      notifyLoadFailed('หรือบันทึกแผนลงทุน', error);
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return <p role="alert" className="text-sm text-danger">โหลดแผนลงทุนไม่สำเร็จ กรุณารีเฟรชเพื่อลองอีกครั้ง</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <BackLink href="/planning" label="วางแผน" />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">แผนลงทุน</h1>
        <Button color="primary" className="min-h-11" isDisabled={loading || busy} onPress={() => setEditor({ kind: 'plan' })}>สร้างแผน</Button>
      </div>
      <p className="text-xs text-muted">ข้อมูลจำลองเก็บในเบราว์เซอร์นี้ หลีกเลี่ยงการแก้ไขพร้อมกันหลายแท็บ</p>
      {sampleError && <p role="alert" className="text-sm text-danger">{sampleError} กรุณารีเฟรชก่อนลองอีกครั้ง</p>}
      {!loading && hasSampleInvestments(plans, transactions) && (
        <Button variant="light" color="danger" className="min-h-11 self-start" isDisabled={busy || Boolean(sampleError)} onPress={removeSamples}>ลบข้อมูลตัวอย่าง</Button>
      )}
      {loading ? <p role="status" className="text-sm text-muted">กำลังโหลดแผนลงทุน...</p> : plans.length === 0 && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted">
            {isMockup ? 'ยังไม่มีแผนลงทุน เริ่มต้นด้วยการสร้างแผนหรือเพิ่มข้อมูลตัวอย่าง' : 'ยังไม่มีแผนลงทุน เริ่มต้นด้วยการสร้างแผน'}
          </p>
          {isMockup && <Button variant="flat" className="min-h-11" isDisabled={busy || Boolean(sampleError) || hasSampleInvestments(plans, transactions)} onPress={addSamples}>เพิ่มข้อมูลตัวอย่าง</Button>}
        </div>
      )}
      {plans.map((plan) => {
        const contributions = transactions.filter((tx) => tx.investmentPlanId === plan.id);
        const valuations = [...plan.valuations].sort((a, b) => b.date.localeCompare(a.date));
        const latest = valuations[0];
        const summary = calculateInvestmentSummary(contributions, latest);
        const monthTotal = calculateInvestmentSummary(contributions.filter((tx) => tx.date.startsWith(todayISO().slice(0, 7)))).investedSatang;
        const newerContributions = latest && contributions.some((tx) => tx.date > latest.date);
        return (
          <Card key={plan.id} id={`investment-${plan.id}`} shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
            <CardBody className="gap-4 p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                <Button size="sm" variant="light" className="min-h-11" isDisabled={busy} onPress={() => setEditor({ kind: 'plan', plan })}>แก้ไข</Button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-muted">ลงทุนสะสม</p><p className="font-medium tabular-nums">{formatTHB(summary.investedSatang)}</p></div>
                <div><p className="text-muted">เป้าหมายลงทุน</p><p className="tabular-nums">{plan.goalSatang ? formatTHB(plan.goalSatang) : 'ไม่ได้ตั้ง'}</p></div>
                <div><p className="text-muted">ลงทุนเดือนนี้</p><p className="tabular-nums">{formatTHB(monthTotal)}</p></div>
                <div><p className="text-muted">เป้าหมายต่อเดือน</p><p className="tabular-nums">{plan.monthlySatang ? formatTHB(plan.monthlySatang) : 'ไม่ได้ตั้ง'}</p></div>
                <div><p className="text-muted">วันที่ลงทุนประจำ</p><p>{plan.monthlyDay ? `วันที่ ${plan.monthlyDay} ของเดือน` : 'ยังไม่ได้ตั้ง'}</p></div>
              </div>
              <div className="rounded-lg bg-default-100 p-3 text-sm">
                {latest ? (
                  <>
                    <p className="text-muted">มูลค่าประเมิน ณ {formatFullDate(latest.date)}</p>
                    <p className="font-medium tabular-nums">{formatTHB(latest.valueSatang)}</p>
                    {summary.returnSatang !== undefined && <p className="text-muted">กำไร/ขาดทุน ณ วันประเมิน: {formatTHB(summary.returnSatang)}</p>}
                    {newerContributions && <p className="text-muted">มีเงินลงทุนหลังวันประเมิน มูลค่าล่าสุดอาจไม่เป็นปัจจุบัน</p>}
                    <p className="text-xs text-muted">เทียบเงินลงทุนถึงวันประเมิน รวมรายการในวันเดียวกัน</p>
                  </>
                ) : <p className="text-muted">ยังไม่มีการประเมินมูลค่า</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button color="primary" variant="flat" className="min-h-11" isDisabled={busy} onPress={() => setEditor({ kind: 'contribution', plan })}>บันทึกเงินลงทุน</Button>
                <Button variant="flat" className="min-h-11" isDisabled={busy} onPress={() => setEditor({ kind: 'valuation', plan })}>ประเมินมูลค่า</Button>
              </div>
              <details className="text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-medium">ประวัติเงินลงทุนและมูลค่า</summary>
                <ul className="divide-y divide-border">
                  {[...contributions.map((tx) => ({ id: tx.id, date: tx.date, text: `ลงทุน ${formatTHB(-tx.amountSatang)}` })),
                    ...valuations.map((value) => ({ id: `valuation-${value.date}`, date: value.date, text: `ประเมิน ${formatTHB(value.valueSatang)}` }))]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((item) => <li key={item.id} className="flex justify-between gap-2 py-2"><span>{formatFullDate(item.date)}</span><span className="tabular-nums">{item.text}</span></li>)}
                </ul>
                {contributions.length + valuations.length === 0 && <p className="text-muted">ยังไม่มีประวัติ</p>}
              </details>
              <Button variant="light" color="danger" className="min-h-11 self-start" isDisabled={busy} onPress={() => remove(plan)}>ลบแผน</Button>
            </CardBody>
          </Card>
        );
      })}
      {editor && <InvestmentForm key={`${editor.kind}-${editor.plan?.id ?? 'new'}`} editor={editor} busy={busy} onClose={() => setEditor(null)} onSave={save} />}
    </div>
  );
}
