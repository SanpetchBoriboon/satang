'use client';

import { useEffect, useState, type FormEvent } from 'react';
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
import type { Category, PaymentMethod, RecurringItem } from '@expense-planner/shared';
import { CYCLE_LABEL, PAYMENT_KIND_LABEL, PAYMENT_KIND_ORDER, PAY_TO_BY_CODE, maskDetail } from '@/lib/finance';
import { fetchCategories } from '@/lib/finance-api';
import { notifyLoadFailed } from '@/lib/toast';
import { th } from '@/i18n/th';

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
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [category, setCategory] = useState(initial?.category ?? '');
  const [cycle, setCycle] = useState<Cycle>(initial?.cycle ?? 'monthly');
  const [nextDueDate, setNextDueDate] = useState(initial?.nextDueDate ?? todayISO());
  const [paymentMethodId, setPaymentMethodId] = useState(initial?.paymentMethodId ?? sources[1]?.id ?? '');
  const [autoPay, setAutoPay] = useState(initial?.autoPay ?? false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  /** true = กำลังโชว์ขั้นยืนยันลบ */
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCategoriesLoading(true);
    setCategoriesError(false);
    fetchCategories()
      .then((loaded) => {
        if (!active) return;
        const expenseCategories = loaded.filter((item) => item.kind === 'expense' && !item.parent);
        setCategories(expenseCategories);
        setCategory((current) => {
          if (current && (current === initial?.category || expenseCategories.some((item) => item.name === current))) return current;
          return expenseCategories.some((item) => item.name === 'สมาชิกรายเดือน') ? 'สมาชิกรายเดือน' : '';
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCategoriesError(true);
        notifyLoadFailed(th.transaction.category, error);
      })
      .finally(() => {
        if (active) setCategoriesLoading(false);
      });
    return () => { active = false; };
  }, [initial?.category, isOpen]);

  const categoryOptions = categories.map((item) => item.name);
  if (initial?.category && !categoryOptions.includes(initial.category)) categoryOptions.unshift(initial.category);

  const amountSatang = parseTHB(amount);
  const amountError = !amount.trim()
    ? 'กรอกจำนวนเงิน'
    : amountSatang === null
      ? 'ใส่ตัวเลขเท่านั้น ทศนิยมไม่เกิน 2 ตำแหน่ง'
      : amountSatang <= 0
        ? 'จำนวนเงินต้องมากกว่า 0'
        : undefined;
  const nameError = name.trim() ? undefined : 'กรอกชื่อรายการ';
  const dateError = nextDueDate ? undefined : 'เลือกวันครบกำหนด';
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
    if (amountError || nameError || dateError || !amountSatang || !category || categoriesLoading || categoriesError || saving ||
      (autoPay && (sourcesStatus !== 'ready' || paymentMethodError))) return;

    setSaving(true);
    const saved = await onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      amountSatang,
      cycle,
      category,
      nextDueDate,
      // ไม่ตัดอัตโนมัติ = ไม่มีบัญชีให้ตัด
      paymentMethodId: autoPay && paymentMethodId ? paymentMethodId : undefined,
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
            ลบรายการนี้?
            <span className="text-sm font-normal text-muted">{initial.name}</span>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">ลบแล้วกู้คืนไม่ได้ — ประวัติการชำระที่บันทึกไว้จะยังอยู่</p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" onPress={() => setConfirming(false)}>
              ยกเลิก
            </Button>
            <Button color="danger" className="min-h-11" onPress={handleDelete}>
              ลบรายการ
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
          <ModalHeader className="text-lg">{initial ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำ'}</ModalHeader>
          <ModalBody className="gap-5">
            <Input
              label="ชื่อรายการ"
              isRequired
              autoComplete="off"
              value={name}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />

            <Input
              label="จำนวนเงินต่อรอบ"
              isRequired
              inputMode="decimal"
              autoComplete="off"
              startContent={<span className="text-muted">฿</span>}
              value={amount}
              onValueChange={setAmount}
              isInvalid={submitted && Boolean(amountError)}
              errorMessage={submitted ? amountError : undefined}
            />

            <Select
              label={th.transaction.category}
              isRequired
              isDisabled={categoriesLoading || categoriesError || categoryOptions.length === 0}
              isInvalid={submitted && !category}
              errorMessage={submitted && !category ? 'เลือกหมวดหมู่' : undefined}
              description={categoriesLoading ? th.transaction.loadingCategories : undefined}
              selectedKeys={category ? [category] : []}
              onSelectionChange={(keys) => setCategory(String(Array.from(keys)[0] ?? ''))}
            >
              {categoryOptions.map((item) => (
                <SelectItem key={item}>{item}</SelectItem>
              ))}
            </Select>
            {categoriesError && <p role="alert" className="text-sm text-danger">โหลดหมวดหมู่ไม่สำเร็จ กรุณาปิดและเปิดฟอร์มอีกครั้ง</p>}
            {!categoriesLoading && !categoriesError && categoryOptions.length === 0 && (
              <p role="alert" className="text-sm text-danger">{th.transaction.noCategories}</p>
            )}

            <Select
              label="รอบการชำระ"
              selectedKeys={[cycle]}
              onSelectionChange={(keys) => setCycle(Array.from(keys)[0] as Cycle)}
            >
              {CYCLES.map((c) => (
                <SelectItem key={c}>{CYCLE_LABEL[c]}</SelectItem>
              ))}
            </Select>

            <Input
              label="วันครบกำหนดครั้งถัดไป"
              isRequired
              type="date"
              value={nextDueDate}
              onValueChange={setNextDueDate}
              isInvalid={submitted && Boolean(dateError)}
              errorMessage={submitted ? dateError : undefined}
            />

            <Switch isSelected={autoPay} onValueChange={setAutoPay}>
              ตัดชำระอัตโนมัติ
            </Switch>
            {autoPay && (
              <p className="text-sm text-muted">
                ใช้บันทึกว่าวิธีจ่ายตั้งตัดอัตโนมัติไว้ แอปไม่ตัดเงินจริงและต้องกดชำระแล้วเอง
              </p>
            )}

            {/* เปิดตัดชำระอัตโนมัติก่อน จึงเลือกบัญชี/บัตรที่ให้ตัดได้ */}
            <Select
              label="ตัดจาก"
              isRequired={autoPay}
              isDisabled={!autoPay || sourcesStatus !== 'ready' || sources.length === 0}
              isInvalid={submitted && sourcesStatus === 'ready' && paymentMethodError}
              errorMessage={submitted && paymentMethodError ? 'เลือกวิธีจ่าย' : undefined}
              selectedKeys={paymentMethodId ? [paymentMethodId] : []}
              onSelectionChange={(keys) => setPaymentMethodId(String(Array.from(keys)[0] ?? ''))}
              renderValue={(items) =>
                items.map((item) => {
                  const source = sources.find((s) => s.id === item.key);
                  return (
                    <span key={item.key} className="flex items-center gap-2">
                      {source?.bankCode && (
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: PAY_TO_BY_CODE.get(source.bankCode)?.color }}
                        />
                      )}
                      {source?.name} {source ? `(${maskDetail(source.detail)})` : ''}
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
                        textValue={`${source.name} ${maskDetail(source.detail)}`}
                      >
                        <span className="flex items-center gap-2">
                          {source.bankCode && (
                            <span
                              className="size-2.5 rounded-full"
                              style={{
                                backgroundColor: PAY_TO_BY_CODE.get(source.bankCode)?.color,
                              }}
                            />
                          )}
                          <span className="flex flex-col">
                            <span>{source.name}</span>
                            <span className="text-xs text-muted">{maskDetail(source.detail)}</span>
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectSection>
                );
              })}
            </Select>
            {autoPay && sourcesStatus === 'loading' && <p role="status" className="text-sm text-muted">กำลังโหลดวิธีจ่าย...</p>}
            {autoPay && sourcesStatus === 'error' && <p role="alert" className="text-sm text-danger">โหลดวิธีจ่ายไม่สำเร็จ กรุณาโหลดหน้าใหม่</p>}
            {autoPay && sourcesStatus === 'ready' && sources.length === 0 && (
              <p className="text-sm text-muted">
                ยังไม่มีวิธีจ่าย กรุณาเพิ่มที่{' '}
                <Link href="/profile/payment-methods" className="text-ink underline underline-offset-2">โปรไฟล์ → วิธีจ่าย</Link>
                {' '}แล้วกลับมาสร้างรายการอีกครั้ง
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
                ลบ
              </Button>
            ) : null}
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
