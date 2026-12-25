'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { bahtText, formatTHB, parseTHB } from '@expense-planner/shared';
import type { Budget } from '@expense-planner/shared';
import { displayName, t } from '@/i18n';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (budget: Budget) => Promise<boolean>;
  /** ลบงบของหมวดนี้ออก — ส่งมาเฉพาะเมื่อหมวดนี้มีงบอยู่แล้ว */
  onDelete?: () => void;
  /** ชื่อหมวดย่อยหรือหมวด (ใบสุดท้าย) ที่กำลังตั้งงบ — หมวดถูกเลือกมาจากแถวที่แตะแล้ว */
  category: string;
  /** หมวดหลักของ `category` — มีค่าเมื่อตั้งงบให้หมวดย่อย ใช้โชว์เป็นบริบท */
  parent?: string;
  /**
   * เพดานที่ตั้งได้ (satang) — งบย่อยส่งค่า "งบหลักที่เหลืออยู่" มาเพื่อไม่ให้รวมแล้วเกินงบหลัก
   * undefined = ไม่มีเพดาน (งบหลักยังไม่ถูกตั้ง)
   */
  maxSatang?: number;
  /** พื้นที่ตั้งได้ (satang) — งบหลักส่งผลรวมงบย่อยมาเพื่อไม่ให้เพดานต่ำกว่าลูก */
  minSatang?: number;
  /** งบเดิม — ใช้ prefill ช่องจำนวนเงิน */
  initial: Budget | null;
}

/** ตั้ง/แก้งบของหมวดหนึ่งในรอบปัจจุบัน */
export function BudgetSheet({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  category,
  parent,
  maxSatang,
  minSatang,
  initial,
}: Props) {
  const [amount, setAmount] = useState(initial ? bahtText(initial.limitSatang) : '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  /** true = กำลังโชว์ขั้นยืนยันลบ */
  const [confirming, setConfirming] = useState(false);

  /** "อาหาร · กาแฟ" เมื่อตั้งงบให้หมวดย่อย, ไม่งั้นเป็นชื่อหมวดเดียว */
  const label = parent ? `${displayName(parent)} · ${displayName(category)}` : displayName(category);

  const amountSatang = parseTHB(amount);
  /** คำใบ้เพดาน/พื้นที่ — โชว์ตลอดเพื่อให้รู้ก่อนพิมพ์ */
  const hint =
    maxSatang !== undefined
      ? t(`งบหลักเหลือให้ตั้งได้อีก ${formatTHB(maxSatang)}`, `${formatTHB(maxSatang)} left in main budget`)
      : minSatang !== undefined
        ? t(`ต้องไม่ต่ำกว่าผลรวมงบย่อย ${formatTHB(minSatang)}`, `At least the subcategory total, ${formatTHB(minSatang)}`)
        : undefined;
  const amountError = !amount.trim()
    ? t('กรอกจำนวนเงิน', 'Enter an amount')
    : amountSatang === null
      ? t('ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง', 'Numbers only, up to 2 decimal places')
      : amountSatang <= 0
        ? t('จำนวนเงินต้องมากกว่า 0', 'Amount must be greater than 0')
        : maxSatang !== undefined && amountSatang > maxSatang
          ? t(`เกินงบหลัก — ตั้งได้ไม่เกิน ${formatTHB(maxSatang)}`, `Over main budget. Max ${formatTHB(maxSatang)}`)
          : minSatang !== undefined && amountSatang < minSatang
            ? t(`ต่ำกว่าผลรวมงบย่อย ${formatTHB(minSatang)}`, `Below subcategory total ${formatTHB(minSatang)}`)
            : undefined;

  function close() {
    setConfirming(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || !amountSatang || saving) return;
    setSaving(true);
    const saved = await onSubmit({ category, limitSatang: amountSatang });
    setSaving(false);
    if (saved) close();
  }

  // ขั้นยืนยันลบ: แทนที่ฟอร์มทั้งใบเพื่อไม่ให้ซ้อน Modal
  if (confirming && onDelete) {
    return (
      <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
        <ModalContent>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('ลบงบหมวดนี้?', 'Delete this budget?')}
            <span className="text-sm font-normal text-muted">{label}</span>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">{t('ลบแล้วหมวดนี้จะกลับไปเป็น “ยังไม่ตั้งงบ” — รายการที่บันทึกไว้ไม่หาย', 'This category will have no budget. Recorded transactions are kept.')}</p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" onPress={() => setConfirming(false)}>
              {t('ยกเลิก', 'Cancel')}
            </Button>
            <Button
              color="danger"
              className="min-h-11"
              onPress={() => {
                setConfirming(false);
                onDelete();
              }}
            >
              {t('ลบงบ', 'Delete budget')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('ตั้งงบรอบนี้', 'Set this period’s budget')}
            <span className="text-sm font-normal text-muted">{label}</span>
          </ModalHeader>
          <ModalBody className="gap-5">
            <Input
              label={t('งบรอบนี้', 'Budget this period')}
              isRequired
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              onValueChange={setAmount}
              description={hint}
              isInvalid={submitted && Boolean(amountError)}
              errorMessage={submitted ? amountError : undefined}
            />
          </ModalBody>
          <ModalFooter>
            {onDelete && (
              <Button variant="light" color="danger" className="mr-auto min-h-11" onPress={() => setConfirming(true)}>
                {t('ลบงบ', 'Delete budget')}
              </Button>
            )}
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={close}>
              {t('ยกเลิก', 'Cancel')}
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              {t('บันทึก', 'Save')}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
