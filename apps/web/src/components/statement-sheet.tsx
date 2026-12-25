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
  Select,
  SelectItem,
} from '@heroui/react';
import { formatTHB, parseTHB, StatementSchema } from '@expense-planner/shared';
import type { Debt, Statement } from '@expense-planner/shared';
import { addMonths, todayISO } from '@/lib/date';
import { MODAL_SELECT_POPOVER } from '@/lib/select';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (statement: Statement) => Promise<boolean>;
  onDelete?: () => void;
  debts: Debt[];
  initial?: Statement | null;
}

function bahtText(satang: number): string {
  const abs = Math.abs(Math.trunc(satang));
  const baht = Math.trunc(abs / 100);
  const cents = abs % 100;
  return cents === 0 ? String(baht) : `${baht}.${String(cents).padStart(2, '0')}`;
}

function amountError(value: string, satang: number | null, label: string) {
  if (!value.trim()) return `กรอก${label}`;
  if (satang === null) return 'ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง';
  if (satang <= 0) return `ยอด${label}ต้องมากกว่า 0`;
  return undefined;
}

export function StatementSheet({ isOpen, onClose, onSubmit, onDelete, debts, initial }: Props) {
  const today = todayISO();
  const [debtId, setDebtId] = useState(initial?.debtId ?? debts[0]?.id ?? '');
  const [closingDate, setClosingDate] = useState(initial?.closingDate ?? today);
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? addMonths(today, 1));
  const [balance, setBalance] = useState(initial ? bahtText(initial.balanceSatang) : '');
  const [minimum, setMinimum] = useState(initial ? bahtText(initial.minimumPaymentSatang) : '');
  const [paid, setPaid] = useState(initial ? bahtText(initial.paidSatang) : '0');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const balanceSatang = parseTHB(balance);
  const minimumPaymentSatang = parseTHB(minimum);
  const paidSatang = parseTHB(paid);
  const balanceError = amountError(balance, balanceSatang, 'ยอดใบแจ้งยอด');
  const minimumError = amountError(minimum, minimumPaymentSatang, 'ยอดขั้นต่ำ');
  const paidError = !paid.trim()
    ? 'กรอกยอดที่ชำระแล้ว (ใส่ 0 หากยังไม่ได้ชำระ)'
    : paidSatang === null
      ? 'ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง'
      : paidSatang < 0
        ? 'ยอดชำระแล้วต้องไม่ติดลบ'
        : undefined;
  const dateError = !closingDate || !dueDate
    ? 'เลือกวันปิดยอดและวันครบกำหนด'
    : dueDate < closingDate
      ? 'วันครบกำหนดต้องไม่ก่อนวันปิดยอด'
      : undefined;
  const amountRelationError =
    balanceSatang !== null && minimumPaymentSatang !== null && minimumPaymentSatang > balanceSatang
      ? 'ยอดขั้นต่ำต้องไม่เกินยอดใบแจ้งยอด'
      : balanceSatang !== null && paidSatang !== null && paidSatang > balanceSatang
        ? 'ยอดที่ชำระแล้วต้องไม่เกินยอดใบแจ้งยอด'
        : undefined;

  function close() {
    setConfirming(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (
      !debtId ||
      balanceError ||
      minimumError ||
      paidError ||
      dateError ||
      amountRelationError ||
      balanceSatang === null ||
      minimumPaymentSatang === null ||
      paidSatang === null
    ) return;

    const parsed = StatementSchema.safeParse({
      id: initial?.id ?? crypto.randomUUID(),
      debtId,
      cycleMonth: closingDate.slice(0, 7),
      closingDate,
      dueDate,
      balanceSatang,
      minimumPaymentSatang,
      paidSatang,
    });
    if (!parsed.success || saving) return;
    setSaving(true);
    const saved = await onSubmit(parsed.data);
    setSaving(false);
    if (saved) close();
  }

  if (confirming && initial && onDelete) {
    return (
      <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()}>
        <ModalContent>
          <ModalHeader>ลบใบแจ้งยอดนี้?</ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              ยอด {formatTHB(initial.balanceSatang)} ของรอบ {initial.cycleMonth} จะถูกลบถาวร
            </p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" onPress={() => setConfirming(false)}>
              ยกเลิก
            </Button>
            <Button
              color="danger"
              className="min-h-11"
              onPress={() => {
                setConfirming(false);
                onDelete();
              }}
            >
              ลบใบแจ้งยอด
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg" scrollBehavior="inside">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader>{initial ? 'แก้ไขใบแจ้งยอด' : 'เพิ่มใบแจ้งยอด'}</ModalHeader>
          <ModalBody className="gap-4">
            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label="หนี้ / บัตร"
              isRequired
              selectedKeys={debtId ? [debtId] : []}
              onSelectionChange={(keys) => setDebtId(String(Array.from(keys)[0] ?? ''))}
            >
              {debts.map((debt) => (
                <SelectItem key={debt.id}>{debt.name}</SelectItem>
              ))}
            </Select>

            <Input
              label="วันปิดยอด"
              isRequired
              type="date"
              value={closingDate}
              onValueChange={setClosingDate}
              isInvalid={submitted && Boolean(dateError)}
              errorMessage={submitted ? dateError : undefined}
            />
            <Input
              label="วันครบกำหนดชำระ"
              isRequired
              type="date"
              value={dueDate}
              onValueChange={setDueDate}
              isInvalid={submitted && Boolean(dateError)}
              errorMessage={submitted ? dateError : undefined}
            />
            <Input
              label="ยอดใบแจ้งยอด"
              isRequired
              inputMode="decimal"
              startContent={<span className="text-muted">฿</span>}
              value={balance}
              onValueChange={setBalance}
              isInvalid={submitted && Boolean(balanceError || amountRelationError)}
              errorMessage={submitted ? balanceError ?? amountRelationError : undefined}
            />
            <Input
              label="ยอดชำระขั้นต่ำ"
              isRequired
              inputMode="decimal"
              startContent={<span className="text-muted">฿</span>}
              value={minimum}
              onValueChange={setMinimum}
              isInvalid={submitted && Boolean(minimumError || amountRelationError)}
              errorMessage={submitted ? minimumError ?? amountRelationError : undefined}
            />
            <Input
              label="ยอดที่ชำระแล้ว"
              isRequired
              inputMode="decimal"
              startContent={<span className="text-muted">฿</span>}
              value={paid}
              onValueChange={setPaid}
              isInvalid={submitted && Boolean(paidError || amountRelationError)}
              errorMessage={submitted ? paidError ?? amountRelationError : undefined}
              description="ใส่ 0 หากยังไม่ได้ชำระ"
            />
          </ModalBody>
          <ModalFooter>
            {initial && onDelete && (
              <Button
                variant="light"
                color="danger"
                className="mr-auto min-h-11"
                onPress={() => setConfirming(true)}
              >
                ลบ
              </Button>
            )}
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={close}>
              ยกเลิก
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              บันทึก
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
