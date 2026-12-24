'use client';

import { useState, type FormEvent } from 'react';
import { Button, Card, CardBody, Input, Select, SelectItem } from '@heroui/react';
import {
  calculateLoanPlan,
  formatPercentBps,
  formatTHB,
  parsePercentBps,
  parseTHB,
} from '@expense-planner/shared';
import type { InterestMethod, LoanPlan } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export default function LoanCalculatorPage() {
  const [principal, setPrincipal] = useState('');
  const [annualRate, setAnnualRate] = useState('0.00');
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('reducing');
  const [term, setTerm] = useState('12');
  const [submitted, setSubmitted] = useState(false);
  const [plan, setPlan] = useState<LoanPlan | null>(null);
  const [calculatedRate, setCalculatedRate] = useState<number | null>(null);
  const [calculatedMethod, setCalculatedMethod] = useState<InterestMethod | null>(null);
  const [calculationError, setCalculationError] = useState<string | null>(null);

  const principalSatang = parseTHB(principal);
  const annualInterestRateBps = parsePercentBps(annualRate);
  const termMonths = /^\d+$/.test(term) ? Number(term) : null;
  const principalError =
    !principal.trim()
      ? 'กรอกยอดเงินต้น'
      : principalSatang === null || principalSatang <= 0
        ? 'ใส่จำนวนเงินที่มากกว่า 0 และทศนิยมไม่เกิน 2 ตำแหน่ง'
        : principalSatang > 1_000_000_000_000
          ? 'ยอดเงินต้นสูงเกินขอบเขตการคำนวณ'
          : undefined;
  const rateError =
    annualInterestRateBps === null
      ? 'ใส่เปอร์เซ็นต์ไม่เกิน 2 ตำแหน่ง'
      : annualInterestRateBps > 100_000
        ? 'อัตราดอกเบี้ยต้องไม่เกิน 1,000%'
        : undefined;
  const termError =
    termMonths === null || termMonths < 1 || termMonths > 600
      ? 'ระยะเวลาต้องอยู่ระหว่าง 1 ถึง 600 เดือน'
      : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setPlan(null);
    setCalculatedRate(null);
    setCalculatedMethod(null);
    setCalculationError(null);
    if (
      principalError ||
      rateError ||
      termError ||
      principalSatang === null ||
      annualInterestRateBps === null ||
      termMonths === null
    ) return;

    const result = calculateLoanPlan({
      principalSatang,
      annualInterestRateBps,
      interestMethod,
      termMonths,
    });
    if (!result) {
      setCalculationError('คำนวณไม่สำเร็จ กรุณาตรวจสอบข้อมูลที่กรอก');
      return;
    }
    setPlan(result);
    setCalculatedRate(annualInterestRateBps);
    setCalculatedMethod(interestMethod);
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/transactions/debts" label="หนี้" />
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">เครื่องคำนวณสินเชื่อ</h1>
        <p className="text-sm text-muted">
          ประมาณค่างวดรายเดือนจากเงินต้น ดอกเบี้ยต่อปี วิธีคิดดอกเบี้ย และระยะเวลาที่ต้องการปิดหนี้
        </p>
      </header>

      <Card shadow="none" className={CARD}>
        <CardBody className="p-4">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <Input
              label="ยอดเงินต้น"
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={principal}
              onValueChange={setPrincipal}
              isInvalid={submitted && Boolean(principalError)}
              errorMessage={submitted ? principalError : undefined}
            />
            <Input
              label="ดอกเบี้ยต่อปี"
              isRequired
              inputMode="decimal"
              autoComplete="off"
              endContent={<span className="text-muted">%</span>}
              value={annualRate}
              onValueChange={setAnnualRate}
              isInvalid={submitted && Boolean(rateError)}
              errorMessage={submitted ? rateError : undefined}
            />
            <Select
              label="วิธีคิดดอกเบี้ย"
              selectedKeys={[interestMethod]}
              onSelectionChange={(keys) =>
                setInterestMethod(String(Array.from(keys)[0]) as InterestMethod)
              }
            >
              <SelectItem key="flat">อัตราคงที่ (Flat rate)</SelectItem>
              <SelectItem key="reducing">ลดต้นลดดอก</SelectItem>
            </Select>
            <Input
              label="ระยะเวลาผ่อน"
              isRequired
              inputMode="numeric"
              autoComplete="off"
              endContent={<span className="text-muted">เดือน</span>}
              value={term}
              onValueChange={setTerm}
              isInvalid={submitted && Boolean(termError)}
              errorMessage={submitted ? termError : undefined}
            />
            <Button type="submit" color="primary" className="min-h-11">
              คำนวณค่างวด
            </Button>
          </form>
        </CardBody>
      </Card>

      {plan && calculatedRate !== null && calculatedMethod !== null && (
        <>
          <section aria-label="ผลการคำนวณ" className="flex flex-col gap-3">
            <Card shadow="none" className={CARD}>
              <CardBody className="gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted">ค่างวดต่อเดือน</span>
                  <span className="text-lg font-semibold tabular-nums">
                    {formatTHB(plan.monthlyPaymentSatang)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">จ่ายทั้งหมด</span>
                  <span className="tabular-nums">{formatTHB(plan.totalPaidSatang)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">ดอกเบี้ยรวมโดยประมาณ</span>
                  <span className="tabular-nums text-rose-600 dark:text-rose-400">
                    {formatTHB(plan.totalInterestSatang)}
                  </span>
                </div>
                <p className="border-t border-border pt-3 text-xs text-muted">
                  {calculatedMethod === 'flat' ? 'อัตราคงที่ (Flat rate)' : 'ลดต้นลดดอก'} ·{' '}
                  {formatPercentBps(calculatedRate)}% ต่อปี · ปิดหนี้ใน{' '}
                  {plan.schedule.length} เดือน (งวดสุดท้ายอาจน้อยกว่าค่างวดปกติ)
                </p>
              </CardBody>
            </Card>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted">ตารางผ่อนชำระ</h2>
            <Card shadow="none" className={CARD}>
              <CardBody className="overflow-x-auto p-0">
                <table className="w-full min-w-[28rem] text-right text-xs">
                  <caption className="sr-only">ประมาณการเงินต้น ดอกเบี้ย และยอดคงเหลือรายงวด</caption>
                  <thead>
                    <tr className="border-b border-border text-muted">
                      <th scope="col" className="px-3 py-3 text-left font-normal">งวด</th>
                      <th scope="col" className="px-3 py-3 font-normal">เงินต้น</th>
                      <th scope="col" className="px-3 py-3 font-normal">ดอกเบี้ย</th>
                      <th scope="col" className="px-3 py-3 font-normal">ค่างวด</th>
                      <th scope="col" className="px-3 py-3 font-normal">คงเหลือ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.schedule.slice(0, 12).map((row) => (
                      <tr key={row.month} className="border-b border-border last:border-0">
                        <th scope="row" className="px-3 py-3 text-left font-normal">{row.month}</th>
                        <td className="px-3 py-3 tabular-nums">
                          {formatTHB(row.paymentSatang - row.interestSatang)}
                        </td>
                        <td className="px-3 py-3 tabular-nums">{formatTHB(row.interestSatang)}</td>
                        <td className="px-3 py-3 tabular-nums">{formatTHB(row.paymentSatang)}</td>
                        <td className="px-3 py-3 tabular-nums">{formatTHB(row.endingBalanceSatang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {plan.schedule.length > 12 && (
                  <p className="px-3 py-3 text-xs text-muted">
                    แสดง 12 งวดแรกจากทั้งหมด {plan.schedule.length} งวด
                  </p>
                )}
              </CardBody>
            </Card>
          </section>
          <p className="text-xs text-muted">
            {calculatedMethod === 'flat'
              ? 'Flat rate คิดดอกเบี้ยจากเงินต้นตั้งต้นตามระยะเวลาผ่อน แล้วแบ่งยอดชำระเป็นรายเดือน.'
              : 'ลดต้นลดดอกคิดดอกเบี้ยรายเดือนจากยอดเงินต้นคงเหลือ (อัตราต่อปี ÷ 12).'}{' '}
            ปัดเป็นสตางค์ เงื่อนไขจริงอาจต่างตามวิธีคิดของผู้ให้กู้
          </p>
        </>
      )}
      {calculationError && <p role="alert" className="text-sm text-danger">{calculationError}</p>}
    </div>
  );
}
