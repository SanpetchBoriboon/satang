'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { formatTHB, parseTHB, remainingAfterPayment, splitExtraPayment } from '@expense-planner/shared';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** ยอดที่จ่ายทั้งหมด (satang) — ผ่านการตรวจแล้ว */
  onConfirm: (paidSatang: number) => void;
  name: string;
  installmentSatang: number;
  outstandingSatang: number;
}

/** ชำระแบบโป๊ะ: กรอกยอดที่จ่ายจริง แล้วโชว์ว่าเป็นค่างวดเท่าไหร่ ชำระเพิ่มเติมเท่าไหร่ */
export function ExtraPaymentModal({ isOpen, onClose, onConfirm, name, installmentSatang, outstandingSatang }: Props) {
  const [amount, setAmount] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const paid = parseTHB(amount);
  const split = paid === null ? null : splitExtraPayment(outstandingSatang, installmentSatang, paid);
  const due = Math.min(installmentSatang, outstandingSatang);

  const error = !amount.trim()
    ? 'กรอกจำนวนเงินที่ชำระ'
    : paid === null
      ? 'ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง'
      : paid < due
        ? `ต้องไม่น้อยกว่าค่างวด ${formatTHB(due)}`
        : paid > outstandingSatang
          ? `ต้องไม่เกินยอดคงเหลือ ${formatTHB(outstandingSatang)}`
          : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (error || paid === null || !split) return;
    onConfirm(paid);
    onClose();
  }

  const rows: [string, number][] = split
    ? [
        ['ชำระต่องวด', split.installmentSatang],
        ['ชำระเพิ่มเติม', split.extraSatang],
        ['ยอดคงเหลือหลังชำระ', remainingAfterPayment(outstandingSatang, paid ?? 0)],
      ]
    : [];

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="flex-col gap-1 text-lg">
            ชำระโป๊ะ
            <span className="text-sm font-normal text-muted">{name}</span>
          </ModalHeader>
          <ModalBody className="gap-5">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted">ค่างวด</dt>
              <dd className="text-right tabular-nums">{formatTHB(installmentSatang)}</dd>
              <dt className="text-muted">ยอดคงเหลือ</dt>
              <dd className="text-right tabular-nums">{formatTHB(outstandingSatang)}</dd>
            </dl>

            <Input
              label="จำนวนเงินที่ชำระ"
              isRequired
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              onValueChange={setAmount}
              isInvalid={submitted && Boolean(error)}
              errorMessage={submitted ? error : undefined}
            />

            {split && (
              <section aria-label="สรุปการชำระ" aria-live="polite" className="rounded-lg border border-border p-4">
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  {rows.map(([label, satang]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted">{label}</dt>
                      <dd className="text-right font-medium tabular-nums">{formatTHB(satang)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" onPress={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" color="primary" className="min-h-11">
              ยืนยันชำระ
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
