'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  CardBody,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
} from '@heroui/react';
import { FinanceManagementBackLink } from '@/components/back-link';
import { ProviderBadge } from '@/components/provider-badge';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { THAI_BANKS } from '@expense-planner/shared';
import type { PaymentMethod, PayTo } from '@expense-planner/shared';
import {
  PAYMENT_KIND_LABEL,
  PAYMENT_KIND_ORDER,
  PAY_LATER,
  PAY_TO_BY_CODE,
  maskDetail,
  paymentProviderName,
} from '@/lib/finance';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { deletePaymentMethod, fetchPaymentMethods, savePaymentMethod, type Stored } from '@/lib/finance-api';
import { displayName, t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

/** ปลายทางที่ต้องเลือกตามชนิด — เงินสด/พร้อมเพย์ไม่มี (เลือกเองไม่ได้) */
const PROVIDERS: Record<PaymentMethod['kind'], PayTo[]> = {
  card: THAI_BANKS,
  account: THAI_BANKS,
  paylater: PAY_LATER,
  cash: [],
  transfer: [],
};

/** ชื่อเริ่มต้นที่บันทึกลงระบบเมื่อไม่มีธนาคาร — คงเป็นภาษาไทยเสมอ ไม่ตามภาษาหน้าจอ */
const STORED_KIND_NAME: Record<PaymentMethod['kind'], string> = {
  card: 'บัตรเครดิต',
  account: 'ธนาคาร',
  cash: 'เงินสด',
  transfer: 'พร้อมเพย์',
  paylater: 'Pay Later',
};

const methodName = ({ name }: PaymentMethod) => displayName(name);

export default function PaymentMethodsPage() {
  const [sources, setSources] = useState<Stored<PaymentMethod>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Stored<PaymentMethod> | null>(null);
  /** เปลี่ยนทุกครั้งที่เปิด เพื่อให้ฟอร์มเริ่มจากค่าล่าสุด ไม่ค้างของเดิม */
  const [formId, setFormId] = useState(0);

  const load = () =>
    fetchPaymentMethods()
      .then(setSources)
      .catch((error: unknown) => notifyLoadFailed(t('วิธีจ่าย', 'payment methods'), error));

  useEffect(() => {
    void load().finally(() => setIsLoading(false));
  }, []);

  function open(method: Stored<PaymentMethod> | null) {
    setEditing(method);
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  async function upsert(method: PaymentMethod) {
    try {
      const saved = await savePaymentMethod(method, editing?.version);
      setSources((current) => editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]);
      notifySaved(editing ? t('บันทึกการแก้ไขแล้ว', 'Changes saved') : t('เพิ่มวิธีจ่ายแล้ว', 'Payment method added'), methodName(saved));
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
      return false;
    }
  }

  async function remove(method: Stored<PaymentMethod>) {
    try {
      await deletePaymentMethod(method);
      setSources((current) => current.filter((item) => item.id !== method.id));
      notifySaved(t('ลบวิธีจ่ายแล้ว', 'Payment method deleted'), methodName(method));
      setIsOpen(false);
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <FinanceManagementBackLink />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('วิธีจ่าย', 'Payment methods')}</h1>
        <Button color="primary" radius="full" className="min-h-11 px-6 font-medium" isDisabled={isLoading} onPress={() => open(null)}>
          + {t('เพิ่มวิธีจ่าย', 'Add payment method')}
        </Button>
      </header>
      {isLoading && <p role="status" className="text-sm text-muted">{t('กำลังโหลดวิธีจ่าย...', 'Loading payment methods...')}</p>}

      {!isLoading && sources.length === 0 && (
        <p className={`px-4 py-12 text-center text-sm text-muted ${CARD}`}>
          {t('ยังไม่มีวิธีจ่าย เพิ่มบัตรหรือบัญชีที่ใช้บ่อยไว้เลือกตอนบันทึกรายการ', 'No payment methods yet. Add the cards or accounts you use often')}
        </p>
      )}

      {/* แยกกลุ่มตามชนิด — ชนิดที่ไม่มีรายการไม่ต้องแสดงหัวข้อ */}
      <div className="gap-6 lg:columns-2">
      {PAYMENT_KIND_ORDER.map((kind) => {
        const group = sources.filter((s) => s.kind === kind);
        if (group.length === 0) return null;
        return (
          <section key={kind} className="mb-6 flex break-inside-avoid flex-col gap-2">
            <h2 className="text-base font-semibold">{PAYMENT_KIND_LABEL[kind]} · {group.length}</h2>
            <Card shadow="none" className={CARD}>
              <CardBody className="divide-y divide-border p-0">
                {group.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => open(method)}
                    aria-label={`${t('แก้ไข', 'Edit')} ${methodName(method)}${method.bankCode ? `, ${paymentProviderName(method.bankCode)}` : ''}${method.detail ? `, ${maskDetail(method.detail)}` : ''}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    {method.bankCode && <ProviderBadge code={method.bankCode} />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="break-words text-sm font-medium">{methodName(method)}</span>
                      {method.bankCode && <span className="text-xs text-muted">{paymentProviderName(method.bankCode)}</span>}
                      {method.detail && <span className="text-xs text-muted">{maskDetail(method.detail)}</span>}
                      {method.statementDay !== undefined && (
                        <span className="text-xs text-muted">
                          {t(`ตัดยอดวันที่ ${method.statementDay} · เรียกเก็บวันที่ ${method.dueDay}`, `Statement day ${method.statementDay} · Billing day ${method.dueDay}`)}
                          {method.paymentDeadlineDay !== undefined && t(` · ชำระได้ถึงวันที่ ${method.paymentDeadlineDay}`, ` · Pay by day ${method.paymentDeadlineDay}`)}
                        </span>
                      )}
                    </span>
                    <span aria-hidden="true" className="shrink-0 text-xl leading-none text-muted">›</span>
                  </button>
                ))}
              </CardBody>
            </Card>
          </section>
        );
      })}
      </div>

      <MethodSheet
        key={formId}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={upsert}
        onDelete={editing ? () => remove(editing) : undefined}
        initial={editing}
      />
    </div>
  );
}

interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (method: PaymentMethod) => Promise<boolean>;
  /** ส่งมาเมื่อเป็นการแก้ไขรายการเดิม */
  initial?: PaymentMethod | null;
  /** ส่งมาเมื่อแก้ไขอยู่ — แสดงปุ่มลบพร้อมขั้นยืนยัน */
  onDelete?: () => void;
}

/** ชื่อที่ใช้เมื่อผู้ใช้ไม่ตั้งชื่อเอง */
const defaultName = (kind: PaymentMethod['kind'], bankCode?: string) =>
  (bankCode && PAY_TO_BY_CODE.get(bankCode)?.name) || STORED_KIND_NAME[kind];

function MethodSheet({ isOpen, onClose, onSubmit, initial, onDelete }: SheetProps) {
  // ชื่อที่ตั้งให้อัตโนมัติแสดงเป็นช่องว่าง เพื่อให้เปลี่ยนตามธนาคาร/ประเภทที่เลือกใหม่
  const [name, setName] = useState(
    initial && initial.name !== defaultName(initial.kind, initial.bankCode) ? initial.name : '',
  );
  const [detail, setDetail] = useState(initial?.detail ?? '');
  const [kind, setKind] = useState<PaymentMethod['kind']>(initial?.kind ?? 'card');
  const [bankCode, setBankCode] = useState(initial?.bankCode ?? THAI_BANKS[0].code);
  const [statementDay, setStatementDay] = useState(initial?.statementDay?.toString() ?? '');
  const [dueDay, setDueDay] = useState(initial?.dueDay?.toString() ?? '');
  const [paymentDeadlineDay, setPaymentDeadlineDay] = useState(initial?.paymentDeadlineDay?.toString() ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  /** true = กำลังโชว์ขั้นยืนยันลบ */
  const [confirming, setConfirming] = useState(false);

  /** ปลายทางที่เลือกได้ของชนิดนี้ — ว่าง = ไม่ต้องมีช่องให้เลือก */
  const providers = PROVIDERS[kind];

  const isDay = (value: string) => /^([1-9]|[12]\d|3[01])$/.test(value);
  const dayError = (value: string, other: string) =>
    (value || other) && !isDay(value) ? t('กรอกวันที่ 1–31', 'Enter a day from 1 to 31') : undefined;
  const statementDayError = kind === 'card' ? dayError(statementDay, dueDay || paymentDeadlineDay) : undefined;
  const dueDayError = kind === 'card' ? dayError(dueDay, statementDay || paymentDeadlineDay) : undefined;
  const paymentDeadlineDayError = kind === 'card' && paymentDeadlineDay && !isDay(paymentDeadlineDay)
    ? t('กรอกวันที่ 1–31', 'Enter a day from 1 to 31') : undefined;
  function close() {
    setConfirming(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (statementDayError || dueDayError || paymentDeadlineDayError || saving) return;

    setSaving(true);
    const provider = providers.length > 0 ? bankCode : undefined;
    const saved = await onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim() || defaultName(kind, provider),
      detail: detail.trim() || undefined,
      kind,
      bankCode: provider,
      statementDay: kind === 'card' && statementDay ? Number(statementDay) : undefined,
      dueDay: kind === 'card' && dueDay ? Number(dueDay) : undefined,
      paymentDeadlineDay: kind === 'card' && paymentDeadlineDay ? Number(paymentDeadlineDay) : undefined,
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
            {t('ลบวิธีจ่ายนี้?', 'Delete this payment method?')}
            <span className="text-sm font-normal text-muted">{methodName(initial)}</span>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              {t(
                'หากมีรายการประจำใช้วิธีจ่ายนี้อยู่ ต้องเปลี่ยนวิธีจ่ายของรายการนั้นก่อน — ประวัติการชำระยังอยู่',
                'If a recurring item uses this method, change that item first. Payment history is kept',
              )}
            </p>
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
              {t('ลบวิธีจ่าย', 'Delete method')}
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
          <ModalHeader className="text-lg">{initial ? t('แก้ไขวิธีจ่าย', 'Edit payment method') : t('เพิ่มวิธีจ่าย', 'Add payment method')}</ModalHeader>
          <ModalBody className="gap-4">
            <Input
              label={t('ชื่อ (ไม่บังคับ)', 'Name (optional)')}
              autoComplete="off"
              value={name}
              onValueChange={setName}
            />

            <Input
              label={t('รายละเอียด (ไม่บังคับ)', 'Details (optional)')}
              autoComplete="off"
              value={detail}
              onValueChange={setDetail}
              description={t('เลขบัญชีหรือบัตรจะเก็บเฉพาะ 4 ตัวท้าย ห้ามใส่ CVV', 'Only the last 4 account/card digits are kept. Never enter a CVV')}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={t('ประเภท', 'Type')}
              selectedKeys={[kind]}
              onSelectionChange={(keys) => {
                const next = Array.from(keys)[0] as PaymentMethod['kind'];
                setKind(next);
                // เปลี่ยนชนิดแล้ว ปลายทางที่ค้างอยู่ต้องเป็นของชนิดใหม่ด้วย
                if (PROVIDERS[next].length > 0) setBankCode(PROVIDERS[next][0].code);
              }}
            >
              {PAYMENT_KIND_ORDER.map((k) => (
                <SelectItem key={k}>{PAYMENT_KIND_LABEL[k]}</SelectItem>
              ))}
            </Select>

            {providers.length > 0 && (
              <Select
                popoverProps={MODAL_SELECT_POPOVER}
                label={kind === 'paylater' ? t('ผู้ให้บริการ', 'Provider') : t('ธนาคาร', 'Bank')}
                isRequired
                selectedKeys={[bankCode]}
                onSelectionChange={(keys) => setBankCode(String(Array.from(keys)[0]))}
                renderValue={(items) =>
                  items.map((item) => (
                    <span key={item.key} className="flex items-center gap-2">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: PAY_TO_BY_CODE.get(String(item.key))?.color }}
                      />
                      {displayName(PAY_TO_BY_CODE.get(String(item.key))?.name ?? '')}
                    </span>
                  ))
                }
              >
                {providers.map((provider) => (
                  <SelectItem key={provider.code} textValue={displayName(provider.name)}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: provider.color }} />
                      {displayName(provider.name)}
                    </span>
                  </SelectItem>
                ))}
              </Select>
            )}

            {kind === 'card' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={t('ตัดยอดวันที่', 'Statement day')}
                  inputMode="numeric"
                  autoComplete="off"
                  value={statementDay}
                  onValueChange={setStatementDay}
                  isInvalid={submitted && Boolean(statementDayError)}
                  errorMessage={submitted ? statementDayError : undefined}
                />
                <Input
                  label={t('เรียกเก็บวันที่', 'Billing day')}
                  inputMode="numeric"
                  autoComplete="off"
                  value={dueDay}
                  onValueChange={setDueDay}
                  isInvalid={submitted && Boolean(dueDayError)}
                  errorMessage={submitted ? dueDayError : undefined}
                />
                <Input
                  className="sm:col-span-2"
                  label={t('ชำระได้ถึงวันที่', 'Pay by day')}
                  inputMode="numeric"
                  autoComplete="off"
                  value={paymentDeadlineDay}
                  onValueChange={setPaymentDeadlineDay}
                  description={t('ไม่บังคับ · ถ้าไม่ระบุจะใช้วันเรียกเก็บ', 'Optional · uses the billing day if unset')}
                  isInvalid={submitted && Boolean(paymentDeadlineDayError)}
                  errorMessage={submitted ? paymentDeadlineDayError : undefined}
                />
              </div>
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
