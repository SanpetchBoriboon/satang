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
  SelectSection,
} from '@heroui/react';
import { formatPercentBps, parsePercentBps, parseTHB, THAI_BANKS } from '@expense-planner/shared';
import type { Debt, DebtKind, InterestMethod } from '@expense-planner/shared';
import {
  DEBT_KIND_LABEL,
  INSTALLMENT_PROVIDERS,
  PAY_LATER,
  PAY_TO_BY_CODE,
} from '@/lib/finance';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { CategoryFields, useExpenseCategories } from '@/components/category-fields';
import { displayName, t } from '@/i18n';

const KINDS: DebtKind[] = ['credit-card', 'loan', 'installment'];

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

/** satang -> ข้อความบาทสำหรับ prefill — แยกจำนวนเต็ม/ทศนิยม ไม่ผ่านทศนิยมลอยตัว */
function bahtText(satang: number): string {
  const abs = Math.abs(Math.trunc(satang));
  const baht = Math.trunc(abs / 100);
  const cents = abs % 100;
  return cents === 0 ? String(baht) : `${baht}.${String(cents).padStart(2, '0')}`;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (debt: Debt) => Promise<boolean>;
  /** ส่งมาเมื่อเป็นการแก้ไขหนี้เดิม */
  initial?: Debt | null;
}

export function DebtSheet({ isOpen, onClose, onSubmit, initial }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<DebtKind>(initial?.kind ?? 'credit-card');
  const [interestMethod, setInterestMethod] = useState<InterestMethod>(
    initial?.interestMethod ?? 'reducing',
  );
  const [outstanding, setOutstanding] = useState(initial ? bahtText(initial.outstandingSatang) : '');
  const [limit, setLimit] = useState(initial ? bahtText(initial.totalSatang) : '');
  const [installment, setInstallment] = useState(initial ? bahtText(initial.minPaymentSatang) : '');
  const [annualRate, setAnnualRate] = useState(
    formatPercentBps(initial?.annualInterestRateBps ?? 0),
  );
  const [installmentsTotal, setInstallmentsTotal] = useState(
    initial?.installmentsTotal === undefined ? '' : String(initial.installmentsTotal),
  );
  const [installmentsPaid, setInstallmentsPaid] = useState(
    initial?.installmentsPaid === undefined
      ? initial
        ? ''
        : '0'
      : String(initial.installmentsPaid),
  );
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? todayISO());
  const [bankCode, setBankCode] = useState(initial?.bankCode ?? THAI_BANKS[0].code);
  const expenseCategories = useExpenseCategories(isOpen);
  // ฟอร์มใหม่เริ่มที่ "ผ่อนชำระ"; หนี้เดิมที่ไม่มีหมวดแสดง "อื่น ๆ" ตามที่ระบบลงให้ตอนชำระ
  const [picked, setPicked] = useState({ category: initial?.category, subcategory: initial?.subcategory });
  const category = picked.category ?? (!initial && expenseCategories.categories.some((item) => item.name === 'ผ่อนชำระ' && !item.parent) ? 'ผ่อนชำระ' : 'อื่น ๆ');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const outstandingSatang = parseTHB(outstanding);
  const limitSatang = parseTHB(limit);
  const installmentSatang = parseTHB(installment);
  const annualInterestRateBps = parsePercentBps(annualRate);
  const installmentsTotalCount = /^\d+$/.test(installmentsTotal) ? Number(installmentsTotal) : null;
  const installmentsPaidCount = /^\d+$/.test(installmentsPaid) ? Number(installmentsPaid) : null;
  const tracksInstallments =
    !initial ||
    kind === 'installment' ||
    installmentsTotal.trim() !== '' ||
    installmentsPaid.trim() !== '';

  const amountError = (value: string, satang: number | null) =>
    !value.trim()
      ? t('กรอกจำนวนเงิน', 'Enter an amount')
      : satang === null
        ? t('ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง', 'Numbers only, up to 2 decimal places')
        : satang <= 0
          ? t('จำนวนเงินต้องมากกว่า 0', 'Amount must be greater than 0')
          : undefined;

  const outstandingError =
    amountError(outstanding, outstandingSatang) ??
    (outstandingSatang !== null && limitSatang !== null && outstandingSatang > limitSatang
      ? t('ยอดคงเหลือต้องไม่เกินวงเงิน/ยอดตั้งต้น', 'Balance cannot exceed the limit/original amount')
      : undefined);
  const limitError = amountError(limit, limitSatang);
  const installmentError = amountError(installment, installmentSatang);
  const annualRateError =
    annualInterestRateBps === null
      ? t('ใส่เปอร์เซ็นต์ไม่เกิน 2 ตำแหน่ง', 'Percentage with up to 2 decimal places')
      : annualInterestRateBps > 100_000
        ? t('อัตราดอกเบี้ยต้องไม่เกิน 1,000%', 'Interest rate cannot exceed 1,000%')
        : undefined;
  const installmentProgressError =
    !tracksInstallments
      ? undefined
      : installmentsTotalCount === null ||
          installmentsTotalCount < 1 ||
          installmentsTotalCount > 600
        ? t('ระบุจำนวนงวดทั้งหมดตั้งแต่ 1 ถึง 600', 'Enter total payments from 1 to 600')
        : installmentsPaid.trim() !== '' &&
            (installmentsPaidCount === null ||
              installmentsPaidCount < 0 ||
              installmentsPaidCount > installmentsTotalCount)
          ? t('งวดที่ชำระแล้วต้องเป็นจำนวนเต็มและไม่เกินจำนวนงวดทั้งหมด', 'Paid must be a whole number, no more than the total')
        : undefined;
  const nameError = name.trim() ? undefined : t('กรอกชื่อหนี้', 'Enter a debt name');
  const dateError = dueDate ? undefined : t('เลือกวันครบกำหนด', 'Choose a due date');

  function close() {
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (
      outstandingError ||
      limitError ||
      installmentError ||
      annualRateError ||
      installmentProgressError ||
      nameError ||
      dateError ||
      expenseCategories.status !== 'ready'
    ) return;
    if (
      outstandingSatang === null ||
      limitSatang === null ||
      installmentSatang === null ||
      annualInterestRateBps === null ||
      saving
    ) return;

    setSaving(true);
    const saved = await onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      kind,
      outstandingSatang,
      totalSatang: limitSatang,
      minPaymentSatang: installmentSatang,
      annualInterestRateBps,
      interestMethod,
      ...(initial?.interestCalibration &&
      initial.annualInterestRateBps === annualInterestRateBps &&
      initial.interestMethod === interestMethod &&
      initial.totalSatang === limitSatang
        ? { interestCalibration: initial.interestCalibration }
        : {}),
      ...(installmentsTotalCount !== null ? { installmentsTotal: installmentsTotalCount } : {}),
      ...(installmentsPaidCount !== null ? { installmentsPaid: installmentsPaidCount } : {}),
      dueDate,
      bankCode,
      category,
      subcategory: picked.subcategory,
    });
    setSaving(false);
    if (saved) close();
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg" scrollBehavior="inside">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="text-lg">{initial ? t('แก้ไขหนี้', 'Edit debt') : t('เพิ่มหนี้', 'Add debt')}</ModalHeader>
          <ModalBody className="gap-5">
            <Input
              label={t('ชื่อหนี้', 'Debt name')}
              isRequired
              autoComplete="off"
              value={name}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />

            <CategoryFields
              {...expenseCategories}
              category={category}
              subcategory={picked.subcategory}
              submitted={submitted}
              onChange={(next, sub) => setPicked({ category: next, subcategory: sub })}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={t('ประเภทหนี้', 'Debt type')}
              selectedKeys={[kind]}
              onSelectionChange={(keys) => {
                const next = Array.from(keys)[0] as DebtKind;
                setKind(next);
                if (next === 'installment' && !installmentsTotal) {
                  setInstallmentsTotal('12');
                  setInstallmentsPaid('0');
                }
              }}
            >
              {KINDS.map((k) => (
                <SelectItem key={k}>{DEBT_KIND_LABEL[k]}</SelectItem>
              ))}
            </Select>

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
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
              label={t('ยอดคงเหลือ', 'Balance')}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={outstanding}
              onValueChange={setOutstanding}
              isInvalid={submitted && Boolean(outstandingError)}
              errorMessage={submitted ? outstandingError : undefined}
            />

            <Input
              label={t('วงเงิน / ยอดตั้งต้น', 'Limit / original amount')}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={limit}
              onValueChange={setLimit}
              isInvalid={submitted && Boolean(limitError)}
              errorMessage={submitted ? limitError : undefined}
            />

            <Input
              label={t('ผ่อนต่องวด', 'Installment amount')}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={installment}
              onValueChange={setInstallment}
              isInvalid={submitted && Boolean(installmentError)}
              errorMessage={submitted ? installmentError : undefined}
            />

            <Input
              label={t('ดอกเบี้ยต่อปี', 'Annual interest')}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              endContent={<span className="text-muted">%</span>}
              value={annualRate}
              onValueChange={setAnnualRate}
              isInvalid={submitted && Boolean(annualRateError)}
              errorMessage={submitted ? annualRateError : undefined}
              description={
                interestMethod === 'flat'
                  ? t('คิดดอกเบี้ยจากเงินต้นตั้งต้นตลอดระยะเวลาผ่อน', 'Interest on the original principal for the whole term')
                  : t('คิดดอกเบี้ยรายเดือนจากยอดเงินต้นคงเหลือ', 'Monthly interest on the remaining principal')
              }
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label={t('ระยะเวลาทั้งหมด', 'Total term')}
                isRequired={tracksInstallments}
                inputMode="numeric"
                endContent={<span className="text-muted">{t('เดือน', 'mo')}</span>}
                value={installmentsTotal}
                onValueChange={setInstallmentsTotal}
                isInvalid={submitted && Boolean(installmentProgressError)}
                errorMessage={submitted ? installmentProgressError : undefined}
                description={t('ระยะเวลาตามสัญญา', 'Contract term')}
              />
              <Input
                label={t('ชำระแล้ว', 'Paid')}
                inputMode="numeric"
                endContent={<span className="text-muted">{t('เดือน', 'mo')}</span>}
                value={installmentsPaid}
                onValueChange={setInstallmentsPaid}
                isInvalid={submitted && Boolean(installmentProgressError)}
                errorMessage={submitted ? installmentProgressError : undefined}
                description={t('เว้นว่างได้หากไม่ทราบจำนวนงวดที่ชำระแล้ว', 'Leave blank if unknown')}
              />
            </div>

            <Input
              label={t('วันครบกำหนดครั้งถัดไป', 'Next due date')}
              isRequired
              type="date"
              value={dueDate}
              onValueChange={setDueDate}
              isInvalid={submitted && Boolean(dateError)}
              errorMessage={submitted ? dateError : undefined}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={t('ชำระด้วย', 'Pay with')}
              isRequired
              selectedKeys={[bankCode]}
              onSelectionChange={(keys) => setBankCode(String(Array.from(keys)[0]))}
              renderValue={(items) =>
                items.map((item) => {
                  const payTo = PAY_TO_BY_CODE.get(String(item.key));
                  return (
                    <span key={item.key} className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: payTo?.color }} />
                      {displayName(payTo?.name ?? '')}
                    </span>
                  );
                })
              }
            >
              {/* ปลายทางแบ่งเป็น 2 กลุ่ม: ธนาคาร กับผู้ให้บริการจ่ายทีหลัง */}
              <SelectSection title={t('ธนาคาร', 'Banks')}>
                {THAI_BANKS.map((bank) => (
                  <SelectItem key={bank.code} textValue={displayName(bank.name)}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: bank.color }} />
                      {displayName(bank.name)}
                    </span>
                  </SelectItem>
                ))}
              </SelectSection>
              <SelectSection title={t('จ่ายทีหลัง', 'Pay later')}>
                {PAY_LATER.map((provider) => (
                  <SelectItem key={provider.code} textValue={displayName(provider.name)}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: provider.color }} />
                      {displayName(provider.name)}
                    </span>
                  </SelectItem>
                ))}
              </SelectSection>
              <SelectSection title={t('ผู้ให้บริการผ่อนชำระ', 'Installment providers')}>
                {INSTALLMENT_PROVIDERS.map((provider) => (
                  <SelectItem key={provider.code} textValue={displayName(provider.name)}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: provider.color }} />
                      {displayName(provider.name)}
                    </span>
                  </SelectItem>
                ))}
              </SelectSection>
            </Select>
          </ModalBody>
          <ModalFooter>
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
