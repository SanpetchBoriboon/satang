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
import { parseTHB, paymentOf, THAI_BANKS } from '@expense-planner/shared';
import type { Category, PaymentMethod, Transaction } from '@expense-planner/shared';
import { deleteTransaction, fetchCategories, fetchPaymentMethods, updateTransaction, type TransactionRow } from '@/lib/finance-api';
import { DEBT_CATEGORY, maskDetail, PAYMENT_KIND_LABEL, PAY_TO_BY_CODE, paymentProviderName, paymentSuffix } from '@/lib/finance';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { displayName, t } from '@/i18n';
import { messages } from '@/i18n/messages';

type Kind = 'expense' | 'income';
type Payment = Pick<Transaction, 'paymentKind' | 'bankCode' | 'paymentMethodId'>;

/** ตัวเลือกแทนค่าเดิมของรายการที่ไม่มีในโปรไฟล์ */
const CURRENT = '__current';

/** เช่น `บัตรเครดิต · ธนาคารกสิกรไทย •••• 4455` — ชื่อที่ซ้ำกับชนิดหรือธนาคารแสดงครั้งเดียว */
const methodLabel = ({ kind, name, bankCode, detail }: PaymentMethod) =>
  [
    [...new Set([PAYMENT_KIND_LABEL[kind], displayName(name), bankCode && paymentProviderName(bankCode)].filter(Boolean))].join(' · '),
    detail && maskDetail(detail),
  ].filter(Boolean).join(' ');

/** ตัวเลือก "ไม่ระบุหมวดย่อย" — ตั้งใจไม่ให้ชนกับชื่อหมวดย่อย */
const NO_SUB = 'ไม่ระบุ';

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (tx: Transaction) => Promise<boolean>;
  /** ส่งมาเมื่อแก้ไขรายการเดิม — ต้อง mount ใหม่ต่อรายการ (ใช้ key) */
  initial?: TransactionRow;
  onDelete?: () => Promise<boolean>;
}

/** ฟอร์มแก้ไข/ลบรายการที่บันทึกแล้ว ใช้ร่วมกันทั้งหน้าภาพรวมและหน้ารายการ */
export function EditTransactionSheet({ transaction, onClose, onChanged }: {
  transaction: TransactionRow | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  if (!transaction) return null;

  /** โหลดใหม่แม้ล้มเหลว เพราะรายการอาจถูกแก้จากที่อื่นไปแล้ว */
  async function write(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      notifySaved(message);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      return false;
    } finally {
      onChanged();
    }
  }

  return (
    <AddTransactionSheet
      key={transaction.id}
      isOpen
      initial={transaction}
      onClose={onClose}
      onSubmit={(tx) => write(() => updateTransaction(tx, transaction.version), t('บันทึกการแก้ไขแล้ว', 'Changes saved'))}
      onDelete={transaction.editable ? () => write(() => deleteTransaction(transaction), t('ลบรายการแล้ว', 'Transaction deleted')) : undefined}
    />
  );
}

export function AddTransactionSheet({ isOpen, onClose, onSubmit, initial, onDelete }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [kind, setKind] = useState<Kind>(initial && initial.amountSatang > 0 ? 'income' : 'expense');
  const [amount, setAmount] = useState(initial ? (Math.abs(initial.amountSatang) / 100).toFixed(2) : '');
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? '');
  const [subcategory, setSubcategory] = useState(initial?.subcategory ?? NO_SUB);
  const [date, setDate] = useState(initial?.date ?? todayISO);
  const [payment, setPayment] = useState<Payment>(() => ({
    paymentKind: initial?.paymentKind,
    bankCode: initial?.bankCode,
    paymentMethodId: initial?.paymentMethodId,
  }));
  const [methods, setMethods] = useState<PaymentMethod[]>();
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /** รายการจากการชำระ/ลงทุน: ยอดกับวันที่ผูกกับหนี้/แผน แก้ได้แค่หมวดหมู่ */
  const locked = initial?.editable === false;

  const topLevel = useMemo(
    () => ({
      // รายการเดิมที่อยู่ในหมวดหนี้ (เช่น จากการชำระหนี้) ยังต้องแสดงหมวดของตัวเอง
      expense: categories.filter((cat) => cat.kind === 'expense' && !cat.parent && (cat.name !== DEBT_CATEGORY || cat.name === initial?.category)).map((cat) => cat.name),
      income: categories.filter((cat) => cat.kind === 'income' && !cat.parent).map((cat) => cat.name),
    }),
    [categories, initial?.category],
  );

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch((error: unknown) => notifyLoadFailed(messages.transaction.category, error));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchPaymentMethods()
      .then(setMethods)
      .catch((error: unknown) => notifyLoadFailed(t('วิธีจ่าย', 'payment methods'), error));
  }, [isOpen]);

  // บัตรเครดิตและจ่ายทีหลังใช้รับเงินไม่ได้
  const usable = (methods ?? []).filter((method) => kind === 'expense' || (method.kind !== 'card' && method.kind !== 'paylater'));
  const selected = usable.find((method) => method.id === payment.paymentMethodId);
  const options = usable.map((method) => ({
    key: method.id,
    label: methodLabel(method),
    color: method.bankCode ? PAY_TO_BY_CODE.get(method.bankCode)?.color : undefined,
  }));
  // รายการที่วิธีจ่ายถูกลบไปแล้ว (หรือยังโหลดไม่เสร็จ) ยังต้องเห็นค่าเดิม
  if (!selected && payment.paymentKind) {
    options.push({
      key: CURRENT,
      label: paymentSuffix(payment).slice(' · '.length),
      color: payment.bankCode ? PAY_TO_BY_CODE.get(payment.bankCode)?.color : undefined,
    });
  }
  const selectedKey = selected?.id ?? (payment.paymentKind ? CURRENT : undefined);

  useEffect(() => {
    if (!category && topLevel[kind][0]) setCategory(topLevel[kind][0]);
  }, [category, kind, topLevel]);

  /** หมวดย่อยของหมวดที่เลือก — หมวดที่ไม่มีหมวดย่อยจะไม่แสดงช่องนี้ */
  const subs = categories.filter((cat) => cat.parent === category);

  const amountSatang = parseTHB(amount);
  const amountError = !amount.trim()
    ? messages.transaction.amountRequired
    : amountSatang === null
      ? messages.transaction.amountInvalid
      : amountSatang <= 0
        ? messages.transaction.amountPositive
        : undefined;
  const nameError = name.trim() ? undefined : messages.transaction.nameRequired;

  function close() {
    setKind('expense');
    setAmount('');
    setName('');
    setCategory(topLevel.expense[0] ?? '');
    setSubcategory(NO_SUB);
    setDate(todayISO());
    setPayment({});
    setSubmitted(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || nameError || !amountSatang || !category || saving) return;

    setSaving(true);
    const saved = await onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      // ช่องที่ล็อกส่งค่าเดิมกลับไปตรง ๆ
      name: locked ? initial.name : name.trim(),
      category,
      // "ไม่ระบุ" = ไม่มีหมวดย่อย นับเข้างบหมวดหลักอย่างเดียว
      subcategory: subcategory === NO_SUB ? undefined : subcategory,
      date,
      amountSatang: locked ? initial.amountSatang : kind === 'expense' ? -amountSatang : amountSatang,
      ...payment,
    });
    setSaving(false);
    if (saved) close();
  }

  async function handleDelete() {
    setSaving(true);
    const deleted = await onDelete?.();
    setSaving(false);
    if (deleted) close();
    else setConfirming(false);
  }

  // ขั้นยืนยันลบ: แทนที่ฟอร์มทั้งใบเพื่อไม่ให้ซ้อน Modal
  if (confirming && initial) {
    return (
      <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
        <ModalContent>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('ลบรายการนี้?', 'Delete this transaction?')}
            <span className="text-sm font-normal text-muted">{initial.name}</span>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">{t('ลบแล้วกู้คืนไม่ได้', 'This cannot be undone')}</p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={() => setConfirming(false)}>
              {messages.common.cancel}
            </Button>
            <Button color="danger" className="min-h-11" isLoading={saving} onPress={() => void handleDelete()}>
              {t('ลบรายการ', 'Delete')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg" scrollBehavior="inside" hideCloseButton>
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <Button isIconOnly type="button" variant="light" className="absolute right-2 top-2 z-10 min-h-11 min-w-11" aria-label={messages.common.close} isDisabled={saving} onPress={close}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </Button>
          <ModalHeader className="pr-16 text-lg">{initial ? t('แก้ไขรายการ', 'Edit transaction') : messages.transaction.add}</ModalHeader>
          <ModalBody className="gap-5">
            {locked && <p className="text-sm text-muted">{t('รายการนี้มาจากการชำระหรือลงทุน แก้ได้เฉพาะหมวดหมู่และวิธีจ่าย', 'From a payment or investment: only the category and payment method can be changed')}</p>}
            <Input
              label={messages.transaction.name}
              isRequired
              autoComplete="off"
              value={name}
              isDisabled={locked}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />

            <RadioGroup
              label={messages.transaction.type}
              orientation="horizontal"
              value={kind}
              isDisabled={locked}
              onValueChange={(value) => {
                const next = value as Kind;
                setKind(next);
                setCategory(topLevel[next][0] ?? '');
                setSubcategory(NO_SUB);
                if (next === 'income' && (payment.paymentKind === 'card' || payment.paymentKind === 'paylater')) setPayment({});
              }}
            >
              <Radio value="expense">{messages.transaction.expense}</Radio>
              <Radio value="income">{messages.transaction.income}</Radio>
            </RadioGroup>

            <Input
              label={messages.transaction.amount}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              isDisabled={locked}
              onValueChange={setAmount}
              isInvalid={submitted && Boolean(amountError)}
              errorMessage={submitted ? amountError : undefined}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={messages.transaction.category}
              isInvalid={submitted && !category}
              errorMessage={submitted && !category ? messages.transaction.noCategories : undefined}
              description={categories.length === 0 ? messages.transaction.loadingCategories : undefined}
              selectedKeys={category ? [category] : []}
              isDisabled={topLevel[kind].length === 0}
              onSelectionChange={(keys) => {
                setCategory(String(Array.from(keys)[0]));
                // เปลี่ยนหมวดแล้ว หมวดย่อยที่ค้างอยู่ต้องเป็นของหมวดใหม่ด้วย
                setSubcategory(NO_SUB);
              }}
            >
              {topLevel[kind].map((item) => (
                <SelectItem key={item} textValue={displayName(item)}>{displayName(item)}</SelectItem>
              ))}
            </Select>

            {/* หมวดที่ไม่มีหมวดย่อย (เช่น "อื่น ๆ" หรือหมวดรายรับ) ไม่ต้องมีช่องนี้ */}
            {subs.length > 0 && (
              <Select
                popoverProps={MODAL_SELECT_POPOVER}
                label={messages.transaction.subcategory}
                selectedKeys={[subcategory]}
                onSelectionChange={(keys) => setSubcategory(String(Array.from(keys)[0]))}
              >
                {[NO_SUB, ...subs.map((sub) => sub.name)].map((item) => {
                  const label = item === NO_SUB ? messages.transaction.noSubcategory : displayName(item);
                  return <SelectItem key={item} textValue={label}>{label}</SelectItem>;
                })}
              </Select>
            )}

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={kind === 'expense' ? t('วิธีจ่าย', 'Paid by') : t('วิธีรับเงิน', 'Received by')}
              description={methods && options.length === 0
                ? t('เพิ่มวิธีจ่ายได้ที่ โปรไฟล์ > วิธีจ่าย', 'Add methods in Profile > Payment methods')
                : undefined}
              selectedKeys={selectedKey ? [selectedKey] : []}
              renderValue={(items) => items.map((item) => {
                const option = options.find((entry) => entry.key === item.key);
                return (
                  <span key={item.key} className="flex min-w-0 items-center gap-2">
                    {option?.color && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: option.color }} />}
                    <span className="truncate">{option?.label}</span>
                  </span>
                );
              })}
              onSelectionChange={(keys) => {
                const key = Array.from(keys)[0];
                if (key === CURRENT) return;
                const method = methods?.find((item) => item.id === key);
                setPayment(method ? paymentOf(method) : {});
              }}
            >
              {options.map((option) => (
                <SelectItem key={option.key} textValue={option.label}>
                  <span className="flex items-center gap-2">
                    {option.color && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: option.color }} />}
                    <span>{option.label}</span>
                  </span>
                </SelectItem>
              ))}
            </Select>

            {/* พร้อมเพย์ไม่ผูกธนาคารในโปรไฟล์ จึงเลือกตอนบันทึก */}
            {selected?.kind === 'transfer' && (
              <Select
                popoverProps={MODAL_SELECT_POPOVER}
                label={kind === 'income' ? t('รับเข้าธนาคาร', 'Received into bank') : t('จ่ายจากธนาคาร', 'Paid from bank')}
                selectedKeys={payment.bankCode ? [payment.bankCode] : []}
                onSelectionChange={(keys) => {
                  const bankCode = Array.from(keys)[0];
                  setPayment({ ...payment, bankCode: bankCode ? String(bankCode) : undefined });
                }}
              >
                {THAI_BANKS.map((bank) => (
                  <SelectItem key={bank.code} textValue={displayName(bank.name)}>{displayName(bank.name)}</SelectItem>
                ))}
              </Select>
            )}

            <Input label={messages.transaction.date} isRequired type="date" value={date} isDisabled={locked} onValueChange={setDate} />
          </ModalBody>
          <ModalFooter>
            {onDelete && (
              <Button color="danger" variant="light" className="mr-auto min-h-11" isDisabled={saving} onPress={() => setConfirming(true)}>
                {t('ลบ', 'Delete')}
              </Button>
            )}
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={close}>
              {messages.common.cancel}
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              {messages.common.save}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
