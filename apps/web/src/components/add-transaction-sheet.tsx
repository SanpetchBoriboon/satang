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
import type { Transaction } from '@/mock/transactions';

type Kind = 'expense' | 'income';

const CATEGORIES: Record<Kind, string[]> = {
  expense: ['อาหาร', 'เดินทาง', 'ที่อยู่อาศัย', 'สาธารณูปโภค', 'ช้อปปิ้ง', 'สุขภาพ', 'สมาชิกรายเดือน', 'อื่น ๆ'],
  income: ['เงินเดือน', 'โบนัส', 'ดอกเบี้ย', 'รายได้อื่น'],
};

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
  const [category, setCategory] = useState(CATEGORIES.expense[0]);
  const [date, setDate] = useState(todayISO);
  const [submitted, setSubmitted] = useState(false);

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
    setCategory(CATEGORIES.expense[0]);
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
                setCategory(CATEGORIES[next][0]);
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
              onSelectionChange={(keys) => setCategory(String(Array.from(keys)[0]))}
            >
              {CATEGORIES[kind].map((item) => (
                <SelectItem key={item}>{item}</SelectItem>
              ))}
            </Select>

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
