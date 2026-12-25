'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Radio,
  RadioGroup,
  Select,
  SelectItem,
} from '@heroui/react';
import { parseTHB } from '@expense-planner/shared';
import type { Category, Transaction } from '@expense-planner/shared';
import { fetchCategories } from '@/lib/finance-api';
import { notifyLoadFailed } from '@/lib/toast';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { th } from '@/i18n/th';

type Kind = 'expense' | 'income';

/** ตัวเลือก "ไม่ระบุหมวดย่อย" — ตั้งใจไม่ให้ชนกับชื่อหมวดย่อย */
const NO_SUB = 'ไม่ระบุ';

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (tx: Transaction) => Promise<boolean>;
}

export function AddTransactionSheet({ isOpen, onClose, onSubmit }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [kind, setKind] = useState<Kind>('expense');
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState(NO_SUB);
  const [date, setDate] = useState(todayISO);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const topLevel = useMemo(
    () => ({
      expense: categories.filter((cat) => cat.kind === 'expense' && !cat.parent).map((cat) => cat.name),
      income: categories.filter((cat) => cat.kind === 'income' && !cat.parent).map((cat) => cat.name),
    }),
    [categories],
  );

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch((error: unknown) => notifyLoadFailed(th.transaction.category, error));
  }, []);

  useEffect(() => {
    if (!category && topLevel[kind][0]) setCategory(topLevel[kind][0]);
  }, [category, kind, topLevel]);

  /** หมวดย่อยของหมวดที่เลือก — หมวดที่ไม่มีหมวดย่อยจะไม่แสดงช่องนี้ */
  const subs = categories.filter((cat) => cat.parent === category);

  const amountSatang = parseTHB(amount);
  const amountError = !amount.trim()
    ? th.transaction.amountRequired
    : amountSatang === null
      ? th.transaction.amountInvalid
      : amountSatang <= 0
        ? th.transaction.amountPositive
        : undefined;
  const nameError = name.trim() ? undefined : th.transaction.nameRequired;

  function close() {
    setKind('expense');
    setAmount('');
    setName('');
    setCategory(topLevel.expense[0] ?? '');
    setSubcategory(NO_SUB);
    setDate(todayISO());
    setSubmitted(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || nameError || !amountSatang || !category || saving) return;

    setSaving(true);
    const saved = await onSubmit({
      id: crypto.randomUUID(),
      name: name.trim(),
      category,
      // "ไม่ระบุ" = ไม่มีหมวดย่อย นับเข้างบหมวดหลักอย่างเดียว
      subcategory: subcategory === NO_SUB ? undefined : subcategory,
      date,
      amountSatang: kind === 'expense' ? -amountSatang : amountSatang,
    });
    setSaving(false);
    if (saved) close();
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg" scrollBehavior="inside" hideCloseButton>
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <Button isIconOnly type="button" variant="light" className="absolute right-2 top-2 z-10 min-h-11 min-w-11" aria-label={th.common.close} isDisabled={saving} onPress={close}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </Button>
          <ModalHeader className="pr-16 text-lg">{th.transaction.add}</ModalHeader>
          <ModalBody className="gap-5">
            <RadioGroup
              label={th.transaction.type}
              orientation="horizontal"
              value={kind}
              onValueChange={(value) => {
                const next = value as Kind;
                setKind(next);
                setCategory(topLevel[next][0] ?? '');
                setSubcategory(NO_SUB);
              }}
            >
              <Radio value="expense">{th.transaction.expense}</Radio>
              <Radio value="income">{th.transaction.income}</Radio>
            </RadioGroup>

            <Input
              label={th.transaction.amount}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              onValueChange={setAmount}
              isInvalid={submitted && Boolean(amountError)}
              errorMessage={submitted ? amountError : undefined}
            />

            <Input
              label={th.transaction.name}
              isRequired
              autoComplete="off"
              value={name}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={th.transaction.category}
              isInvalid={submitted && !category}
              errorMessage={submitted && !category ? th.transaction.noCategories : undefined}
              description={categories.length === 0 ? th.transaction.loadingCategories : undefined}
              selectedKeys={category ? [category] : []}
              isDisabled={topLevel[kind].length === 0}
              onSelectionChange={(keys) => {
                setCategory(String(Array.from(keys)[0]));
                // เปลี่ยนหมวดแล้ว หมวดย่อยที่ค้างอยู่ต้องเป็นของหมวดใหม่ด้วย
                setSubcategory(NO_SUB);
              }}
            >
              {topLevel[kind].map((item) => (
                <SelectItem key={item}>{item}</SelectItem>
              ))}
            </Select>

            {/* หมวดที่ไม่มีหมวดย่อย (เช่น "อื่น ๆ" หรือหมวดรายรับ) ไม่ต้องมีช่องนี้ */}
            {subs.length > 0 && (
              <Select
                popoverProps={MODAL_SELECT_POPOVER}
                label={th.transaction.subcategory}
                selectedKeys={[subcategory]}
                onSelectionChange={(keys) => setSubcategory(String(Array.from(keys)[0]))}
              >
                {[NO_SUB, ...subs.map((sub) => sub.name)].map((item) => (
                  <SelectItem key={item}>{item === NO_SUB ? th.transaction.noSubcategory : item}</SelectItem>
                ))}
              </Select>
            )}

            <Input label={th.transaction.date} isRequired type="date" value={date} onValueChange={setDate} />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={close}>
              {th.common.cancel}
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              {th.common.save}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
