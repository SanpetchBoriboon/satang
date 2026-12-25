'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Switch } from '@heroui/react';
import {
  calculateDebtInterestSatang,
  calculateDebtPayment,
  calculateDebtPaymentFromBalance,
  formatTHB,
  parseTHB,
} from '@expense-planner/shared';
import type { Debt } from '@expense-planner/shared';
import { t } from '@/i18n';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** ยอดที่จ่ายทั้งหมด (satang) — ผ่านการตรวจแล้ว; true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onConfirm: (payment: {
    paidSatang: number;
    interestSatang: number;
    principalSatang: number;
    remainingBalanceSatang: number;
    manuallyAdjusted: boolean;
  }) => Promise<boolean>;
  debt: Debt;
}

function bahtText(satang: number): string {
  const abs = Math.abs(Math.trunc(satang));
  const baht = Math.trunc(abs / 100);
  const cents = abs % 100;
  return cents === 0 ? String(baht) : `${baht}.${String(cents).padStart(2, '0')}`;
}

/** Payment starts at the minimum installment; users can increase it to make an extra payment. */
export function DebtPaymentModal({
  isOpen,
  onClose,
  onConfirm,
  debt,
}: Props) {
  const interestSatang = calculateDebtInterestSatang(debt);
  const maxPayment = BigInt(debt.outstandingSatang) + BigInt(interestSatang);
  const maxPaymentSatang = Number(
    maxPayment > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : maxPayment,
  );
  const due = Math.min(debt.minPaymentSatang, maxPaymentSatang);
  const [amount, setAmount] = useState(() => bahtText(due));
  const [manualEdit, setManualEdit] = useState(false);
  const [autoCalculate, setAutoCalculate] = useState(true);
  const [manualInterest, setManualInterest] = useState(() => bahtText(interestSatang));
  const [manualPrincipal, setManualPrincipal] = useState(() =>
    bahtText(Math.max(0, due - interestSatang)),
  );
  const [manualRemaining, setManualRemaining] = useState(() =>
    bahtText(Math.max(0, debt.outstandingSatang - Math.max(0, due - interestSatang))),
  );
  const [lastEdited, setLastEdited] = useState<'interest' | 'principal' | 'remaining'>('remaining');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const paid = parseTHB(amount);
  const calculatedPayment = paid === null ? null : calculateDebtPayment(debt, paid);
  const editedInterest = parseTHB(manualInterest);
  const editedPrincipal = parseTHB(manualPrincipal);
  const editedRemaining = parseTHB(manualRemaining);
  const payment = manualEdit
    ? paid !== null &&
      editedInterest !== null &&
      editedPrincipal !== null &&
      editedRemaining !== null &&
      BigInt(editedInterest) + BigInt(editedPrincipal) === BigInt(paid) &&
      editedPrincipal <= debt.outstandingSatang &&
      editedRemaining === debt.outstandingSatang - editedPrincipal
      ? {
          paidSatang: paid,
          interestSatang: editedInterest,
          principalSatang: editedPrincipal,
          remainingBalanceSatang: editedRemaining,
        }
      : null
    : calculatedPayment;

  const error = !amount.trim()
    ? t('กรอกจำนวนเงินที่ชำระ', 'Enter the payment amount')
    : paid === null
      ? t('ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง', 'Numbers only, up to 2 decimal places')
      : manualEdit
        ? editedInterest === null || editedPrincipal === null || editedRemaining === null
          ? t('กรอกดอกเบี้ย เงินต้น และยอดคงเหลือเป็นตัวเลขไม่เกิน 2 ตำแหน่ง', 'Enter interest, principal and balance with up to 2 decimals')
          : paid < editedInterest
            ? t('ยอดชำระต้องครอบคลุมดอกเบี้ยที่กรอก', 'Payment must cover the entered interest')
            : paid < due
              ? t(`ต้องไม่น้อยกว่าค่างวด ${formatTHB(due)}`, `Must be at least the installment ${formatTHB(due)}`)
              : editedPrincipal > debt.outstandingSatang
                ? t('เงินต้นที่ตัดต้องไม่เกินยอดหนี้ก่อนชำระ', 'Principal cannot exceed the current balance')
                : editedRemaining !== debt.outstandingSatang - editedPrincipal
                  ? t('ยอดคงเหลือหลังชำระต้องเท่ากับยอดก่อนชำระหักเงินต้น', 'New balance must equal current balance minus principal')
                  : BigInt(editedInterest) + BigInt(editedPrincipal) !== BigInt(paid)
                    ? t('ยอดชำระต้องเท่ากับดอกเบี้ยรวมเงินต้น', 'Payment must equal interest plus principal')
                    : undefined
        : paid < interestSatang
          ? t(`ยอดชำระต้องครอบคลุมดอกเบี้ยงวดนี้ ${formatTHB(interestSatang)}`, `Payment must cover this period’s interest ${formatTHB(interestSatang)}`)
          : paid < due
            ? t(`ต้องไม่น้อยกว่าค่างวด ${formatTHB(due)}`, `Must be at least the installment ${formatTHB(due)}`)
            : paid > maxPaymentSatang
              ? t(`ต้องไม่เกินยอดคงเหลือรวมดอกเบี้ย ${formatTHB(maxPaymentSatang)}`, `Cannot exceed balance plus interest ${formatTHB(maxPaymentSatang)}`)
              : undefined;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (error || paid === null || !payment || saving) return;
    setSaving(true);
    const saved = await onConfirm({ ...payment, manuallyAdjusted: manualEdit });
    setSaving(false);
    if (saved) onClose();
  }

  function updateBreakdown(field: 'interest' | 'principal' | 'remaining', text: string) {
    setLastEdited(field);
    if (!autoCalculate) {
      if (field === 'interest') setManualInterest(text);
      if (field === 'principal') setManualPrincipal(text);
      if (field === 'remaining') setManualRemaining(text);
      return;
    }
    const value = parseTHB(text);
    const principal = value === null || paid === null
      ? null
      : field === 'interest'
        ? paid - value
        : field === 'principal'
          ? value
          : debt.outstandingSatang - value;
    const breakdown = principal === null || paid === null || principal < 0 || principal > debt.outstandingSatang
      ? null
      : calculateDebtPaymentFromBalance(debt.outstandingSatang, paid, debt.outstandingSatang - principal);

    setManualInterest(field === 'interest' ? text : breakdown ? bahtText(breakdown.interestSatang) : '');
    setManualPrincipal(field === 'principal' ? text : breakdown ? bahtText(breakdown.principalSatang) : '');
    setManualRemaining(field === 'remaining' ? text : breakdown ? bahtText(breakdown.remainingBalanceSatang) : '');
  }

  const rows: [string, number][] = payment && !error
    ? [
        [t('ดอกเบี้ยงวดนี้', 'Interest this period'), payment.interestSatang],
        [t('ตัดเงินต้น', 'Principal paid'), payment.principalSatang],
        [t('ยอดชำระรวม', 'Total payment'), payment.paidSatang],
        [t('ยอดคงเหลือหลังชำระ', 'Balance after payment'), payment.remainingBalanceSatang],
      ]
    : [];

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && onClose()} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('ชำระหนี้', 'Pay debt')}
            <span className="text-sm font-normal text-muted">{debt.name}</span>
          </ModalHeader>
          <ModalBody className="gap-5">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted">{t('ค่างวด', 'Installment')}</dt>
              <dd className="text-right tabular-nums">{formatTHB(debt.minPaymentSatang)}</dd>
              <dt className="text-muted">{t('ยอดคงเหลือ', 'Balance')}</dt>
              <dd className="text-right tabular-nums">{formatTHB(debt.outstandingSatang)}</dd>
            </dl>
            {debt.interestCalibration && (
              <p className="text-xs text-muted">
                {t('ประมาณดอกเบี้ยจากข้อมูลจริงที่แก้ไว้ในการชำระครั้งก่อน', 'Interest is estimated from your last manual correction')}
              </p>
            )}

            <Input
              label={t('จำนวนเงินที่ชำระ', 'Payment amount')}
              isRequired
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              onValueChange={setAmount}
              isDisabled={manualEdit}
              isInvalid={submitted && !manualEdit && Boolean(error)}
              errorMessage={submitted && !manualEdit ? error : undefined}
            />

            <Switch
              isSelected={manualEdit}
              onValueChange={(selected) => {
                setManualEdit(selected);
                if (selected && calculatedPayment) {
                  setManualInterest(bahtText(calculatedPayment.interestSatang));
                  setManualPrincipal(bahtText(calculatedPayment.principalSatang));
                  setManualRemaining(bahtText(calculatedPayment.remainingBalanceSatang));
                }
              }}
            >
              {t('แก้ไขยอดดอกเบี้ยและเงินต้น', 'Edit interest and principal')}
            </Switch>

            {manualEdit ? (
              <section aria-label={t('ปรับยอดการชำระ', 'Adjust payment')} className="flex flex-col gap-3 rounded-lg border border-border p-4">
                <Switch isSelected={autoCalculate} onValueChange={setAutoCalculate}>
                  {t('คำนวณช่องอื่นอัตโนมัติ', 'Auto-fill other fields')}
                </Switch>
                <p className="text-xs text-muted">
                  {autoCalculate
                    ? t(
                        'แก้ไขช่องใดช่องหนึ่งเพื่อคำนวณช่องอื่น โดยสมมติว่าไม่มีค่าธรรมเนียมรวมในยอดจ่าย',
                        'Edit one field to calculate the others, assuming the payment includes no fees',
                      )
                    : t(
                        'กรอกทุกช่องเอง โดยดอกเบี้ยรวมเงินต้นต้องเท่ากับยอดจ่าย และยอดคงเหลือต้องตรงกับเงินต้นที่ตัด',
                        'Fill in every field: interest plus principal must equal the payment, and the balance must match the principal paid',
                      )}
                </p>
                <Input
                  label={t('ดอกเบี้ยงวดนี้', 'Interest this period')}
                  inputMode="decimal"
                  startContent={<span className="text-muted">฿</span>}
                  value={manualInterest}
                  onValueChange={(value) => updateBreakdown('interest', value)}
                  isInvalid={submitted && (editedInterest === null || editedInterest > (paid ?? 0))}
                />
                <Input
                  label={t('เงินต้นที่ตัด', 'Principal paid')}
                  inputMode="decimal"
                  startContent={<span className="text-muted">฿</span>}
                  value={manualPrincipal}
                  onValueChange={(value) => updateBreakdown('principal', value)}
                  isInvalid={submitted && (editedPrincipal === null || editedPrincipal > debt.outstandingSatang)}
                />
                <Input
                  label={t('ยอดคงเหลือหลังชำระ', 'Balance after payment')}
                  inputMode="decimal"
                  startContent={<span className="text-muted">฿</span>}
                  value={manualRemaining}
                  onValueChange={(value) => updateBreakdown('remaining', value)}
                  isInvalid={submitted && (editedRemaining === null || editedRemaining !== debt.outstandingSatang - (editedPrincipal ?? 0))}
                />
                {submitted && error && (
                  <p role="alert" className="text-sm text-danger">
                    {(autoCalculate && lastEdited === 'remaining' && editedRemaining !== null && !payment)
                      ? t('ยอดหลังชำระต้องไม่เกินยอดก่อนชำระ และเงินต้นที่ลดลงต้องไม่เกินยอดจ่าย', 'New balance cannot exceed the current one, and the reduction cannot exceed the payment')
                      : error}
                  </p>
                )}
              </section>
            ) : rows.length > 0 && (
              <section aria-label={t('สรุปการชำระ', 'Payment summary')} aria-live="polite" className="rounded-lg border border-border p-4">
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
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={onClose}>
              {t('ยกเลิก', 'Cancel')}
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              {t('ยืนยันชำระ', 'Confirm payment')}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
