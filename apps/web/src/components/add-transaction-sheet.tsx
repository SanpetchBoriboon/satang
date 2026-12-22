'use client';

import { useState, type FormEvent } from 'react';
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
import { CATEGORIES, subCategoriesOf } from '@/mock/finance';
import type { Transaction } from '@/mock/transactions';

type Kind = 'expense' | 'income';

/** หมวดหลักเท่านั้น (ไม่มี parent) — หมวดย่อยเลือกในช่องถัดไป */
const TOP_LEVEL: Record<Kind, string[]> = {
  expense: CATEGORIES.filter((cat) => cat.kind === 'expense' && !cat.parent).map((cat) => cat.name),
  income: CATEGORIES.filter((cat) => cat.kind === 'income').map((cat) => cat.name),
};

/** ตัวเลือก "ไม่ระบุหมวดย่อย" — ตั้งใจให้ไม่ชนกับชื่อหมวดย่อยจริงใน CATEGORIES */
const NO_SUB = 'ไม่ระบุ';

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (tx: Transaction) => void;
}

export function AddTransactionSheet({ isOpen, onClose, onSubmit }: Props) {
  const [kind, setKind] = useState<Kind>('expense');
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(TOP_LEVEL.expense[0]);
  const [subcategory, setSubcategory] = useState(NO_SUB);
  const [date, setDate] = useState(todayISO);
  const [submitted, setSubmitted] = useState(false);

  /** หมวดย่อยของหมวดที่เลือก — หมวดที่ไม่มีหมวดย่อยจะไม่แสดงช่องนี้ */
  const subs = subCategoriesOf(category);

  const amountSatang = parseTHB(amount);
  const amountError = !amount.trim()
    ? 'กรอกจำนวนเงิน'
    : amountSatang === null
      ? 'ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง'
      : amountSatang <= 0
        ? 'จำนวนเงินต้องมากกว่า 0'
        : undefined;
  const nameError = name.trim() ? undefined : 'กรอกชื่อรายการ';

  function close() {
    setKind('expense');
    setAmount('');
    setName('');
    setCategory(TOP_LEVEL.expense[0]);
    setSubcategory(NO_SUB);
    setDate(todayISO());
    setSubmitted(false);
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || nameError || !amountSatang) return;

    onSubmit({
      id: crypto.randomUUID(),
      name: name.trim(),
      category,
      // "ไม่ระบุ" = ไม่มีหมวดย่อย นับเข้างบหมวดหลักอย่างเดียว
      subcategory: subcategory === NO_SUB ? undefined : subcategory,
      date,
      amountSatang: kind === 'expense' ? -amountSatang : amountSatang,
    });
    close();
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && close()} size="lg" scrollBehavior="inside">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="text-lg">เพิ่มรายการ</ModalHeader>
          <ModalBody className="gap-5">
            <RadioGroup
              label="ประเภท"
              orientation="horizontal"
              value={kind}
              onValueChange={(value) => {
                const next = value as Kind;
                setKind(next);
                setCategory(TOP_LEVEL[next][0]);
                setSubcategory(NO_SUB);
              }}
            >
              <Radio value="expense">รายจ่าย</Radio>
              <Radio value="income">รายรับ</Radio>
            </RadioGroup>

            <Input
              label="จำนวนเงิน"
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
              label="ชื่อรายการ"
              isRequired
              autoComplete="off"
              value={name}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />

            <Select
              label="หมวดหมู่"
              selectedKeys={[category]}
              onSelectionChange={(keys) => {
                setCategory(String(Array.from(keys)[0]));
                // เปลี่ยนหมวดแล้ว หมวดย่อยที่ค้างอยู่ต้องเป็นของหมวดใหม่ด้วย
                setSubcategory(NO_SUB);
              }}
            >
              {TOP_LEVEL[kind].map((item) => (
                <SelectItem key={item}>{item}</SelectItem>
              ))}
            </Select>

            {/* หมวดที่ไม่มีหมวดย่อย (เช่น "อื่น ๆ" หรือหมวดรายรับ) ไม่ต้องมีช่องนี้ */}
            {subs.length > 0 && (
              <Select
                label="หมวดย่อย"
                selectedKeys={[subcategory]}
                onSelectionChange={(keys) => setSubcategory(String(Array.from(keys)[0]))}
              >
                {[NO_SUB, ...subs.map((sub) => sub.name)].map((item) => (
                  <SelectItem key={item}>{item}</SelectItem>
                ))}
              </Select>
            )}

            <Input label="วันที่" isRequired type="date" value={date} onValueChange={setDate} />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" onPress={close}>
              ยกเลิก
            </Button>
            <Button type="submit" color="primary" className="min-h-11">
              บันทึก
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
