'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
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
  Switch,
} from '@heroui/react';
import { bahtText, parseTHB } from '@expense-planner/shared';
import type { PaymentMethod, RecurringItem } from '@expense-planner/shared';
import { CYCLE_LABEL, DEBT_CATEGORY, PAYMENT_KIND_LABEL, PAYMENT_KIND_ORDER, maskDetail, PAY_TO_BY_CODE, paymentProviderName } from '@/lib/finance';
import { CategoryFields, useExpenseCategories } from '@/components/category-fields';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { displayName, t } from '@/i18n';

type Cycle = RecurringItem['cycle'];
const CYCLES: Cycle[] = ['monthly', 'yearly'];

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (item: RecurringItem) => Promise<boolean>;
  /** ส่งมาเมื่อเป็นการแก้ไขรายการเดิม */
  initial?: RecurringItem | null;
  /** ส่งมาเมื่อแก้ไขอยู่ — แสดงปุ่มลบพร้อมขั้นยืนยัน */
  onDelete?: () => void;
  /** วิธีจ่ายที่ผู้ใช้จัดการไว้ (จากหน้าโปรไฟล์) */
  sources: PaymentMethod[];
  sourcesStatus: 'loading' | 'ready' | 'error';
}

export function RecurringSheet({ isOpen, onClose, onSubmit, initial, onDelete, sources, sourcesStatus }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? bahtText(initial.amountSatang) : '');
  const expenseCategories = useExpenseCategories(isOpen);
  // รายการใหม่เริ่มที่ "สมาชิกรายเดือน" ถ้ายังมีหมวดนี้อยู่
  const [picked, setPicked] = useState({ category: initial?.category, subcategory: initial?.subcategory });
  const category = picked.category ??
    (expenseCategories.categories.some((item) => item.name === 'สมาชิกรายเดือน' && !item.parent) ? 'สมาชิกรายเดือน' : '');
  const [cycle, setCycle] = useState<Cycle>(initial?.cycle ?? 'monthly');
  const [nextDueDate, setNextDueDate] = useState(initial?.nextDueDate ?? todayISO());
  const [paymentMethodId, setPaymentMethodId] = useState(initial?.paymentMethodId ?? '');
  const [autoPay, setAutoPay] = useState(initial?.autoPay ?? false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  /** true = กำลังโชว์ขั้นยืนยันลบ */
  const [confirming, setConfirming] = useState(false);

  const amountSatang = parseTHB(amount);
  const amountError = !amount.trim()
    ? t('กรอกจำนวนเงิน', 'Enter an amount')
    : amountSatang === null
      ? t('ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง', 'Numbers only, up to 2 decimal places')
      : amountSatang <= 0
        ? t('จำนวนเงินต้องมากกว่า 0', 'Amount must be greater than 0')
        : undefined;
  const nameError = name.trim() ? undefined : t('กรอกชื่อรายการ', 'Enter a name');
  const dateError = nextDueDate ? undefined : t('เลือกวันครบกำหนด', 'Choose a due date');
  const usesCard = sources.some((source) => source.id === paymentMethodId && source.kind === 'card');
  const paymentMethodError = autoPay && !sources.some((source) => source.id === paymentMethodId);

  function close() {
    setConfirming(false);
    onClose();
  }

  function handleDelete() {
    setConfirming(false);
    onDelete?.();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || nameError || dateError || !amountSatang || !category || expenseCategories.status !== 'ready' || saving ||
      (autoPay && (sourcesStatus !== 'ready' || paymentMethodError))) return;

    setSaving(true);
    const saved = await onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      amountSatang,
      cycle,
      category,
      subcategory: picked.subcategory,
      nextDueDate,
      paymentMethodId: paymentMethodId || undefined,
      autoPay,
    });
    setSaving(false);
    if (saved) close();
  }

  // ขั้นยืนยันลบ: แทนที่ฟอร์มทั้งใบเพื่อไม่ให้ซ้อน Modal
  if (confirming && initial && onDelete) {
    return (
      <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
        <ModalContent>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('ลบรายการนี้?', 'Delete this item?')}
            <span className="text-sm font-normal text-muted">{initial.name}</span>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">{t('ลบแล้วกู้คืนไม่ได้ — ประวัติการชำระที่บันทึกไว้จะยังอยู่', 'This can’t be undone. Recorded payment history is kept.')}</p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" onPress={() => setConfirming(false)}>
              {t('ยกเลิก', 'Cancel')}
            </Button>
            <Button color="danger" className="min-h-11" onPress={handleDelete}>
              {t('ลบรายการ', 'Delete item')}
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
          <ModalHeader className="text-lg">{initial ? t('แก้ไขรายการประจำ', 'Edit recurring item') : t('เพิ่มรายการประจำ', 'Add recurring item')}</ModalHeader>
          <ModalBody className="gap-5">
            <Input
              label={t('ชื่อรายการ', 'Name')}
              isRequired
              autoComplete="off"
              value={name}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />

            <Input
              label={t('จำนวนเงินต่อรอบ', 'Amount per cycle')}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              onValueChange={setAmount}
              isInvalid={submitted && Boolean(amountError)}
              errorMessage={submitted ? amountError : undefined}
            />

            <CategoryFields
              {...expenseCategories}
              categories={expenseCategories.categories.filter((item) => item.name !== DEBT_CATEGORY)}
              category={category}
              subcategory={picked.subcategory}
              submitted={submitted}
              onChange={(next, sub) => setPicked({ category: next, subcategory: sub })}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={t('รอบการชำระ', 'Billing cycle')}
              selectedKeys={[cycle]}
              onSelectionChange={(keys) => setCycle(Array.from(keys)[0] as Cycle)}
            >
              {CYCLES.map((c) => (
                <SelectItem key={c}>{CYCLE_LABEL[c]}</SelectItem>
              ))}
            </Select>

            <Input
              label={t('วันครบกำหนดครั้งถัดไป', 'Next due date')}
              isRequired
              type="date"
              value={nextDueDate}
              onValueChange={setNextDueDate}
              isInvalid={submitted && Boolean(dateError)}
              errorMessage={submitted ? dateError : undefined}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={t('จ่ายด้วย', 'Pay with')}
              labelPlacement="outside"
              isRequired={autoPay}
              isDisabled={sourcesStatus !== 'ready' || sources.length === 0}
              isInvalid={submitted && sourcesStatus === 'ready' && paymentMethodError}
              errorMessage={submitted && paymentMethodError ? t('เลือกวิธีจ่าย', 'Choose a payment method') : undefined}
              selectedKeys={paymentMethodId ? [paymentMethodId] : []}
              onSelectionChange={(keys) => setPaymentMethodId(String(Array.from(keys)[0] ?? ''))}
              renderValue={(items) =>
                items.map((item) => {
                  const source = sources.find((s) => s.id === item.key);
                  return (
                    <span key={item.key} className="flex min-w-0 items-center gap-2">
                      {source?.bankCode && (
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: PAY_TO_BY_CODE.get(source.bankCode)?.color }}
                        />
                      )}
                      {source && (
                        <span className="flex min-w-0 flex-col leading-tight">
                          <span>{displayName(source.name)} {source.detail ? `(${maskDetail(source.detail)})` : ''}</span>
                          {source.bankCode && <span className="text-xs text-muted">{paymentProviderName(source.bankCode)}</span>}
                        </span>
                      )}
                    </span>
                  );
                })
              }
            >
              {PAYMENT_KIND_ORDER.map((kind) => {
                const group = sources.filter((s) => s.kind === kind);
                if (group.length === 0) return null;
                return (
                  <SelectSection key={kind} title={PAYMENT_KIND_LABEL[kind]}>
                    {group.map((source) => (
                      <SelectItem
                        key={source.id}
                        textValue={`${displayName(source.name)} ${source.bankCode ? paymentProviderName(source.bankCode) : ''} ${maskDetail(source.detail ?? '')}`}
                      >
                        <span className="flex items-center gap-2">
                          {source.bankCode && (
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: PAY_TO_BY_CODE.get(source.bankCode)?.color }}
                            />
                          )}
                          <span className="flex flex-col">
                            <span>{displayName(source.name)}</span>
                            {source.bankCode && <span className="text-xs text-muted">{paymentProviderName(source.bankCode)}</span>}
                            {source.detail && <span className="text-xs text-muted">{maskDetail(source.detail)}</span>}
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectSection>
                );
              })}
            </Select>
            {sourcesStatus === 'loading' && <p role="status" className="text-sm text-muted">{t('กำลังโหลดวิธีจ่าย...', 'Loading payment methods...')}</p>}
            {sourcesStatus === 'error' && <p role="alert" className="text-sm text-danger">{t('โหลดวิธีจ่ายไม่สำเร็จ กรุณาโหลดหน้าใหม่', 'Could not load payment methods. Reload the page.')}</p>}
            {sourcesStatus === 'ready' && sources.length === 0 && (
              <p className="text-sm text-muted">
                {t('ยังไม่มีวิธีจ่าย เพิ่มได้ที่', 'No payment methods yet. Add one in')}{' '}
                <Link href="/profile/payment-methods" className="text-ink underline underline-offset-2">{t('วิธีจ่าย', 'Payment methods')}</Link>
              </p>
            )}

            {!usesCard && (
              <Switch isSelected={autoPay} onValueChange={setAutoPay}>
                {t('ตัดชำระอัตโนมัติ', 'Auto-pay')}
              </Switch>
            )}
            {(autoPay || usesCard) && (
              <p className="text-sm text-muted">
                {t('เมื่อถึงวันครบกำหนด แอปจะบันทึกเป็นรายจ่ายให้ตอนเปิดแอป รวมรอบที่ค้าง และลบรายการนั้นไม่ได้ (แอปไม่ได้ตัดเงินจริง)', 'When due, the app records the expense the next time you open it, including missed periods. Those entries can’t be deleted. No money is actually charged.')}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            {initial && onDelete ? (
              <Button
                variant="light"
                color="danger"
                className="mr-auto min-h-11"
                onPress={() => setConfirming(true)}
              >
                {t('ลบ', 'Delete')}
              </Button>
            ) : null}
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
