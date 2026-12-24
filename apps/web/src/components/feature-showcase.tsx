'use client';

import { useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';

const FEATURES = [
  { number: '01', title: 'ภาพรวมการเงิน', description: 'เห็นภาพรวมรายรับ รายจ่าย และเงินคงเหลือในที่เดียว', color: 'from-[#365d55] to-[#152d2c]' },
  { number: '02', title: 'รายรับรายจ่าย', description: 'บันทึกทุกความเคลื่อนไหว เพื่อเข้าใจการใช้เงินของคุณ', color: 'from-[#977359] to-[#473b35]' },
  { number: '03', title: 'วางแผนงบประมาณ', description: 'จัดสรรงบในแบบของคุณ และติดตามได้ทุกเดือน', color: 'from-[#9aa88a] to-[#405a4f]' },
  { number: '04', title: 'จัดการหนี้', description: 'ติดตามยอดหนี้และวางแผนชำระอย่างเป็นขั้นตอน', color: 'from-[#808b9d] to-[#354554]' },
  { number: '05', title: 'แผนการลงทุน', description: 'เก็บทุกแผนลงทุนไว้ด้วยกัน เพื่อมองไปข้างหน้า', color: 'from-[#b29a7d] to-[#584c43]' },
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
          <p className="text-xs text-white/80">คงเหลือจากรายการ</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{formatTHB(1_755_000)}</p>
          <p className="mt-2 text-xs text-white/80">ภาพรวมเดือนนี้</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">รายรับรวม</p>
            <p className="mt-2 text-lg font-semibold tabular-nums">{formatTHB(5_000_000)}</p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">รายจ่ายรวม</p>
            <p className="mt-2 text-lg font-semibold tabular-nums">{formatTHB(3_245_000)}</p>
          </div>
        </div>
      </div>
    );
  }

  if (number === '02') {
    const items = [
      { name: 'เงินเดือน', detail: 'รายรับ · 25 ธ.ค.', amount: 4_500_000 },
      { name: 'อาหารกลางวัน', detail: 'อาหาร · 24 ธ.ค.', amount: -12_000 },
      { name: 'เดินทาง', detail: 'เดินทาง · 24 ธ.ค.', amount: -4_400 },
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
        <p className="mb-5 text-sm font-semibold">งบประมาณเดือนนี้</p>
        <ProgressExamples items={[
          { name: 'อาหาร', current: 650_000, target: 1_000_000 },
          { name: 'เดินทาง', current: 220_000, target: 400_000 },
          { name: 'ช้อปปิ้ง', current: 120_000, target: 300_000 },
        ]} />
      </div>
    );
  }

  if (number === '04') {
    const debts = [
      { name: 'สินเชื่อส่วนบุคคล', balance: 4_500_000, monthly: 150_000, due: '15 ของเดือน' },
      { name: 'ผ่อนรถ', balance: 12_000_000, monthly: 400_000, due: '25 ของเดือน' },
    ];
    return (
      <div className="space-y-3">
        {debts.map((debt) => (
          <div key={debt.name} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">{debt.name}</p>
              <p className="text-xs text-muted">ครบกำหนด {debt.due}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div><p className="text-xs text-muted">ยอดคงเหลือ</p><p className="mt-1 font-semibold tabular-nums">{formatTHB(debt.balance)}</p></div>
              <div><p className="text-xs text-muted">ชำระต่อเดือน</p><p className="mt-1 font-semibold tabular-nums">{formatTHB(debt.monthly)}</p></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <p className="mb-5 text-sm font-semibold">เงินลงทุนเทียบเป้าหมาย</p>
      <ProgressExamples items={[
        { name: 'ลงทุนระยะยาว', current: 15_000_000, target: 50_000_000 },
        { name: 'กองทุนสำรอง', current: 8_000_000, target: 20_000_000 },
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
              <button type="button" aria-label={`ดูรายละเอียด${feature.title}`} onClick={() => setSelected(feature)} className="mt-5 flex min-h-11 w-full items-center justify-between rounded-full bg-white px-5 text-sm font-medium text-[#173b3b] transition-colors hover:bg-[#e6eee8]">
                ดูรายละเอียด <span aria-hidden="true">↗</span>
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
                <span className="text-xs font-medium text-muted">ตัวอย่างข้อมูล · {selected.number} / 05</span>
                <span className="text-xl font-semibold">{selected.title}</span>
              </ModalHeader>
              <ModalBody className="gap-4">
                <p className="text-sm leading-6 text-muted">{selected.description}</p>
                <FeatureExample number={selected.number} />
                <p className="text-xs leading-5 text-muted">ข้อมูลนี้ใช้เพื่อแสดงตัวอย่างเท่านั้น ไม่ใช่ข้อมูลบัญชีของคุณ</p>
              </ModalBody>
              <ModalFooter>
                <Button variant="flat" className="min-h-11" onPress={onClose}>ปิด</Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
