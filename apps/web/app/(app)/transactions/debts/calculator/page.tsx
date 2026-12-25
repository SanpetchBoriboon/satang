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
import { t } from '@/i18n';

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
      ? t('กรอกยอดเงินต้น', 'Enter the principal')
      : principalSatang === null || principalSatang <= 0
        ? t('ใส่จำนวนเงินที่มากกว่า 0 และทศนิยมไม่เกิน 2 ตำแหน่ง', 'Enter an amount above 0, up to 2 decimal places')
        : principalSatang > 1_000_000_000_000
          ? t('ยอดเงินต้นสูงเกินขอบเขตการคำนวณ', 'Principal is too large to calculate')
          : undefined;
  const rateError =
    annualInterestRateBps === null
      ? t('ใส่เปอร์เซ็นต์ไม่เกิน 2 ตำแหน่ง', 'Percentage with up to 2 decimal places')
      : annualInterestRateBps > 100_000
        ? t('อัตราดอกเบี้ยต้องไม่เกิน 1,000%', 'Interest rate cannot exceed 1,000%')
        : undefined;
  const termError =
    termMonths === null || termMonths < 1 || termMonths > 600
      ? t('ระยะเวลาต้องอยู่ระหว่าง 1 ถึง 600 เดือน', 'Term must be 1 to 600 months')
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
      setCalculationError(t('คำนวณไม่สำเร็จ กรุณาตรวจสอบข้อมูลที่กรอก', 'Could not calculate. Please check your inputs'));
      return;
    }
    setPlan(result);
    setCalculatedRate(annualInterestRateBps);
    setCalculatedMethod(interestMethod);
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/transactions/debts" label={t('หนี้', 'Debts')} />
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('เครื่องคำนวณสินเชื่อ', 'Loan calculator')}</h1>
        <p className="text-sm text-muted">
          {t(
            'ประมาณค่างวดรายเดือนจากเงินต้น ดอกเบี้ยต่อปี วิธีคิดดอกเบี้ย และระยะเวลาที่ต้องการปิดหนี้',
            'Estimate monthly payments from principal, annual rate, interest method and payoff term',
          )}
        </p>
      </header>

      <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
      <Card shadow="none" className={CARD}>
        <CardBody className="p-4">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <Input
              label={t('ยอดเงินต้น', 'Principal')}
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
              label={t('ดอกเบี้ยต่อปี', 'Annual interest')}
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
              label={t('วิธีคิดดอกเบี้ย', 'Interest method')}
              selectedKeys={[interestMethod]}
              onSelectionChange={(keys) =>
                setInterestMethod(String(Array.from(keys)[0]) as InterestMethod)
              }
            >
              <SelectItem key="flat">{t('อัตราคงที่ (Flat rate)', 'Flat rate')}</SelectItem>
              <SelectItem key="reducing">{t('ลดต้นลดดอก', 'Reducing balance')}</SelectItem>
            </Select>
            <Input
              label={t('ระยะเวลาผ่อน', 'Loan term')}
              isRequired
              inputMode="numeric"
              autoComplete="off"
              endContent={<span className="text-muted">{t('เดือน', 'months')}</span>}
              value={term}
              onValueChange={setTerm}
              isInvalid={submitted && Boolean(termError)}
              errorMessage={submitted ? termError : undefined}
            />
            <Button type="submit" color="primary" className="min-h-11">
              {t('คำนวณค่างวด', 'Calculate payment')}
            </Button>
          </form>
        </CardBody>
      </Card>

      <div className="flex min-w-0 flex-col gap-6">
      {plan && calculatedRate !== null && calculatedMethod !== null && (
        <>
          <section aria-label={t('ผลการคำนวณ', 'Calculation results')} className="flex flex-col gap-3">
            <Card shadow="none" className={CARD}>
              <CardBody className="gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted">{t('ค่างวดต่อเดือน', 'Monthly payment')}</span>
                  <span className="text-lg font-semibold tabular-nums">
                    {formatTHB(plan.monthlyPaymentSatang)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">{t('จ่ายทั้งหมด', 'Total paid')}</span>
                  <span className="tabular-nums">{formatTHB(plan.totalPaidSatang)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">{t('ดอกเบี้ยรวมโดยประมาณ', 'Estimated total interest')}</span>
                  <span className="tabular-nums text-rose-600 dark:text-rose-400">
                    {formatTHB(plan.totalInterestSatang)}
                  </span>
                </div>
                <p className="border-t border-border pt-3 text-xs text-muted">
                  {calculatedMethod === 'flat' ? t('อัตราคงที่ (Flat rate)', 'Flat rate') : t('ลดต้นลดดอก', 'Reducing balance')} ·{' '}
                  {t(
                    `${formatPercentBps(calculatedRate)}% ต่อปี · ปิดหนี้ใน ${plan.schedule.length} เดือน (งวดสุดท้ายอาจน้อยกว่าค่างวดปกติ)`,
                    `${formatPercentBps(calculatedRate)}% a year · paid off in ${plan.schedule.length} months (the last payment may be smaller)`,
                  )}
                </p>
              </CardBody>
            </Card>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted">{t('ตารางผ่อนชำระ', 'Payment schedule')}</h2>
            <Card shadow="none" className={CARD}>
              <CardBody className="overflow-x-auto p-0">
                <table className="w-full min-w-[28rem] text-right text-xs">
                  <caption className="sr-only">{t('ประมาณการเงินต้น ดอกเบี้ย และยอดคงเหลือรายงวด', 'Estimated principal, interest and balance per payment')}</caption>
                  <thead>
                    <tr className="border-b border-border text-muted">
                      <th scope="col" className="px-3 py-3 text-left font-normal">{t('งวด', 'No.')}</th>
                      <th scope="col" className="px-3 py-3 font-normal">{t('เงินต้น', 'Principal')}</th>
                      <th scope="col" className="px-3 py-3 font-normal">{t('ดอกเบี้ย', 'Interest')}</th>
                      <th scope="col" className="px-3 py-3 font-normal">{t('ค่างวด', 'Payment')}</th>
                      <th scope="col" className="px-3 py-3 font-normal">{t('คงเหลือ', 'Balance')}</th>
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
                    {t(`แสดง 12 งวดแรกจากทั้งหมด ${plan.schedule.length} งวด`, `Showing the first 12 of ${plan.schedule.length} payments`)}
                  </p>
                )}
              </CardBody>
            </Card>
          </section>
          <p className="text-xs text-muted">
            {calculatedMethod === 'flat'
              ? t(
                  'Flat rate คิดดอกเบี้ยจากเงินต้นตั้งต้นตามระยะเวลาผ่อน แล้วแบ่งยอดชำระเป็นรายเดือน.',
                  'Flat rate charges interest on the original principal for the whole term, split into monthly payments.',
                )
              : t(
                  'ลดต้นลดดอกคิดดอกเบี้ยรายเดือนจากยอดเงินต้นคงเหลือ (อัตราต่อปี ÷ 12).',
                  'Reducing balance charges monthly interest on the remaining principal (annual rate ÷ 12).',
                )}{' '}
            {t('ปัดเป็นสตางค์ เงื่อนไขจริงอาจต่างตามวิธีคิดของผู้ให้กู้', 'Rounded to the satang. Your lender’s actual terms may differ')}
          </p>
        </>
      )}
      {calculationError && <p role="alert" className="text-sm text-danger">{calculationError}</p>}
      </div>
      </div>
    </div>
  );
}
