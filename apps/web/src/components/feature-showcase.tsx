'use client';

import { useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import { t } from '@/i18n';

const FEATURES = [
  { number: '01', get title() { return t('ภาพรวมการเงิน', 'Financial overview'); }, get description() { return t('เห็นภาพรวมรายรับ รายจ่าย และเงินคงเหลือในที่เดียว', 'See income, expenses and balance in one place'); }, color: 'from-[#365d55] to-[#152d2c]' },
  { number: '02', get title() { return t('รายรับรายจ่าย', 'Income and expenses'); }, get description() { return t('บันทึกทุกความเคลื่อนไหว เพื่อเข้าใจการใช้เงินของคุณ', 'Record every movement to understand your spending'); }, color: 'from-[#977359] to-[#473b35]' },
  { number: '03', get title() { return t('วางแผนงบประมาณ', 'Budget planning'); }, get description() { return t('จัดสรรงบในแบบของคุณ และติดตามได้ทุกเดือน', 'Set budgets your way and track them monthly'); }, color: 'from-[#9aa88a] to-[#405a4f]' },
  { number: '04', get title() { return t('จัดการหนี้', 'Debt management'); }, get description() { return t('ติดตามยอดหนี้และวางแผนชำระอย่างเป็นขั้นตอน', 'Track balances and plan repayments step by step'); }, color: 'from-[#808b9d] to-[#354554]' },
  { number: '05', get title() { return t('แผนการลงทุน', 'Investment plans'); }, get description() { return t('เก็บทุกแผนลงทุนไว้ด้วยกัน เพื่อมองไปข้างหน้า', 'Keep every investment plan together and look ahead'); }, color: 'from-[#b29a7d] to-[#584c43]' },
] as const;

type Feature = (typeof FEATURES)[number];

function ProgressExamples({ items }: { items: { name: string; current: number; target: number }[] }) {
  return (
    <div className="space-y-5">
      {items.map((item) => (
        <div key={item.name} className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="text-sm font-medium">{item.name}</span>
            <span className="text-xs tabular-nums text-muted">{formatTHB(item.current)} / {formatTHB(item.target)}</span>
          </div>
          <progress aria-label={item.name} value={item.current} max={item.target} className="h-2 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-[#719473] [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-black/10 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#719473] dark:[&::-webkit-progress-bar]:bg-white/10" />
        </div>
      ))}
    </div>
  );
}

function FeatureExample({ number }: { number: Feature['number'] }) {
  if (number === '01') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#274c43] p-5 text-white">
          <p className="text-xs text-white/80">{t('คงเหลือจากรายการ', 'Balance from transactions')}</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{formatTHB(1_755_000)}</p>
          <p className="mt-2 text-xs text-white/80">{t('ภาพรวมเดือนนี้', 'This month')}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">{t('รายรับรวม', 'Total income')}</p>
            <p className="mt-2 text-lg font-semibold tabular-nums">{formatTHB(5_000_000)}</p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">{t('รายจ่ายรวม', 'Total expenses')}</p>
            <p className="mt-2 text-lg font-semibold tabular-nums">{formatTHB(3_245_000)}</p>
          </div>
        </div>
      </div>
    );
  }

  if (number === '02') {
    const items = [
      { name: t('เงินเดือน', 'Salary'), detail: t('รายรับ · 25 ธ.ค.', 'Income · 25 Dec'), amount: 4_500_000 },
      { name: t('อาหารกลางวัน', 'Lunch'), detail: t('อาหาร · 24 ธ.ค.', 'Food · 24 Dec'), amount: -12_000 },
      { name: t('เดินทาง', 'Transport'), detail: t('เดินทาง · 24 ธ.ค.', 'Transport · 24 Dec'), amount: -4_400 },
    ];
    return (
      <div className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
        {items.map((item) => (
          <div key={item.name} className="flex items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="font-medium">{item.name}</p>
              <p className="mt-1 text-xs text-muted">{item.detail}</p>
            </div>
            <span className={`shrink-0 text-sm font-semibold tabular-nums ${item.amount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              {item.amount > 0 ? '+' : '−'}{formatTHB(Math.abs(item.amount))}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (number === '03') {
    return (
      <div className="rounded-2xl border border-border bg-surface p-5">
        <p className="mb-5 text-sm font-semibold">{t('งบประมาณเดือนนี้', 'Budget this month')}</p>
        <ProgressExamples items={[
          { name: t('อาหาร', 'Food'), current: 650_000, target: 1_000_000 },
          { name: t('เดินทาง', 'Transport'), current: 220_000, target: 400_000 },
          { name: t('ช้อปปิ้ง', 'Shopping'), current: 120_000, target: 300_000 },
        ]} />
      </div>
    );
  }

  if (number === '04') {
    const debts = [
      { name: t('สินเชื่อส่วนบุคคล', 'Personal loan'), balance: 4_500_000, monthly: 150_000, due: t('15 ของเดือน', 'on the 15th') },
      { name: t('ผ่อนรถ', 'Car loan'), balance: 12_000_000, monthly: 400_000, due: t('25 ของเดือน', 'on the 25th') },
    ];
    return (
      <div className="space-y-3">
        {debts.map((debt) => (
          <div key={debt.name} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">{debt.name}</p>
              <p className="text-xs text-muted">{t('ครบกำหนด', 'Due')} {debt.due}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div><p className="text-xs text-muted">{t('ยอดคงเหลือ', 'Balance')}</p><p className="mt-1 font-semibold tabular-nums">{formatTHB(debt.balance)}</p></div>
              <div><p className="text-xs text-muted">{t('ชำระต่อเดือน', 'Monthly payment')}</p><p className="mt-1 font-semibold tabular-nums">{formatTHB(debt.monthly)}</p></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <p className="mb-5 text-sm font-semibold">{t('เงินลงทุนเทียบเป้าหมาย', 'Investments vs. goals')}</p>
      <ProgressExamples items={[
        { name: t('ลงทุนระยะยาว', 'Long-term investing'), current: 15_000_000, target: 50_000_000 },
        { name: t('กองทุนสำรอง', 'Emergency fund'), current: 8_000_000, target: 20_000_000 },
      ]} />
    </div>
  );
}

export function FeatureShowcase() {
  const [selected, setSelected] = useState<Feature | null>(null);

  return (
    <>
      <div className="mx-auto mt-12 grid max-w-screen-2xl gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        {FEATURES.map((feature, index) => (
          <article key={feature.number} className={`relative flex min-h-72 flex-col overflow-hidden rounded-3xl bg-gradient-to-br ${feature.color} p-6 text-white ${index === 2 ? 'lg:min-h-[23rem]' : 'lg:min-h-80'}`}>
            <svg aria-hidden="true" className="pointer-events-none absolute right-4 top-4 h-24 w-32 text-white/25" viewBox="0 0 128 96" fill="none">
              <path d="M8 80h112M8 52h112M8 24h112" stroke="currentColor" strokeWidth="1" />
              <path d="m12 70 21-18 19 8 21-30 20 9 23-25" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="116" cy="14" r="4" fill="currentColor" />
            </svg>
            <span className="relative text-xs font-medium tracking-widest text-white/80">{feature.number} / 05</span>
            <div className="relative mt-auto pt-16">
              <h3 className="text-xl font-semibold">{feature.title}</h3>
              <p className="mt-2 min-h-12 text-sm leading-6 text-white/90">{feature.description}</p>
              <button type="button" aria-label={t(`ดูรายละเอียด${feature.title}`, `View details: ${feature.title}`)} onClick={() => setSelected(feature)} className="mt-5 flex min-h-11 w-full items-center justify-between rounded-full bg-white px-5 text-sm font-medium text-[#173b3b] transition-colors hover:bg-[#e6eee8]">
                {t('ดูรายละเอียด', 'View details')} <span aria-hidden="true">↗</span>
              </button>
            </div>
          </article>
        ))}
      </div>
      <Modal isOpen={selected !== null} onOpenChange={(open) => !open && setSelected(null)} size="xl" scrollBehavior="inside" classNames={{ base: 'bg-canvas text-ink', closeButton: 'min-h-11 min-w-11' }}>
        <ModalContent>
          {(onClose) => selected && (
            <>
              <ModalHeader className="flex-col gap-1 pr-16">
                <span className="text-xs font-medium text-muted">{t('ตัวอย่างข้อมูล', 'Sample data')} · {selected.number} / 05</span>
                <span className="text-xl font-semibold">{selected.title}</span>
              </ModalHeader>
              <ModalBody className="gap-4">
                <p className="text-sm leading-6 text-muted">{selected.description}</p>
                <FeatureExample number={selected.number} />
                <p className="text-xs leading-5 text-muted">{t('ข้อมูลนี้ใช้เพื่อแสดงตัวอย่างเท่านั้น ไม่ใช่ข้อมูลบัญชีของคุณ', 'This is sample data for illustration only, not your account data')}</p>
              </ModalBody>
              <ModalFooter>
                <Button variant="flat" className="min-h-11" onPress={onClose}>{t('ปิด', 'Close')}</Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
