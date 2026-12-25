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
import { BackLink } from '@/components/back-link';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { THAI_BANKS } from '@expense-planner/shared';
import type { PaymentMethod, PayTo } from '@expense-planner/shared';
import {
  PAYMENT_KIND_LABEL,
  PAYMENT_KIND_ORDER,
  PAY_LATER,
  PAY_TO_BY_CODE,
  maskDetail,
} from '@/lib/finance';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { deletePaymentMethod, fetchPaymentMethods, savePaymentMethod, type Stored } from '@/lib/finance-api';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

/** ปลายทางที่ต้องเลือกตามชนิด — เงินสด/พร้อมเพย์ไม่มี (เลือกเองไม่ได้) */
const PROVIDERS: Record<PaymentMethod['kind'], PayTo[]> = {
  card: THAI_BANKS,
  account: THAI_BANKS,
  paylater: PAY_LATER,
  cash: [],
  transfer: [],
};

export default function PaymentMethodsPage() {
  const [sources, setSources] = useState<Stored<PaymentMethod>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Stored<PaymentMethod> | null>(null);

  const load = () =>
    fetchPaymentMethods()
      .then(setSources)
      .catch((error: unknown) => notifyLoadFailed('วิธีจ่าย', error));

  useEffect(() => {
    void load().finally(() => setIsLoading(false));
  }, []);

  function open(method: Stored<PaymentMethod> | null) {
    setEditing(method);
    setIsOpen(true);
  }

  async function upsert(method: PaymentMethod) {
    try {
      const saved = await savePaymentMethod(method, editing?.version);
      setSources((current) => editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]);
      notifySaved(editing ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มวิธีจ่ายแล้ว', saved.name);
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
      notifySaved('ลบวิธีจ่ายแล้ว', method.name);
      setIsOpen(false);
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label="โปรไฟล์" />
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">วิธีจ่าย</h1>
      {isLoading && <p role="status" className="text-sm text-muted">กำลังโหลดวิธีจ่าย...</p>}

      {/* แยกกลุ่มตามชนิด — ชนิดที่ไม่มีรายการไม่ต้องแสดงหัวข้อ */}
      {PAYMENT_KIND_ORDER.map((kind) => {
        const group = sources.filter((s) => s.kind === kind);
        if (group.length === 0) return null;
        return (
          <section key={kind} className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted">{PAYMENT_KIND_LABEL[kind]}</h2>
            <Card shadow="none" className={CARD}>
              <CardBody className="divide-y divide-border p-0">
                {group.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => open(method)}
                    aria-label={`แก้ไข ${method.name}`}
                    className="flex min-h-11 items-center gap-2 px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    {method.bankCode && (
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: PAY_TO_BY_CODE.get(method.bankCode)?.color }}
                      />
                    )}
                    <span className="flex flex-col">
                      <span className="text-sm font-medium">{method.name}</span>
                      {method.detail && <span className="text-xs text-muted">{maskDetail(method.detail)}</span>}
                    </span>
                  </button>
                ))}
              </CardBody>
            </Card>
          </section>
        );
      })}

      <Button color="primary" className="min-h-11" isDisabled={isLoading} onPress={() => open(null)}>
        เพิ่มวิธีจ่าย
      </Button>

      <MethodSheet
        key={editing?.id ?? 'new'}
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
  (bankCode && PAY_TO_BY_CODE.get(bankCode)?.name) || PAYMENT_KIND_LABEL[kind];

function MethodSheet({ isOpen, onClose, onSubmit, initial, onDelete }: SheetProps) {
  // ชื่อที่ตั้งให้อัตโนมัติแสดงเป็นช่องว่าง เพื่อให้เปลี่ยนตามธนาคาร/ประเภทที่เลือกใหม่
  const [name, setName] = useState(
    initial && initial.name !== defaultName(initial.kind, initial.bankCode) ? initial.name : '',
  );
  const [detail, setDetail] = useState(initial?.detail ?? '');
  const [kind, setKind] = useState<PaymentMethod['kind']>(initial?.kind ?? 'card');
  const [bankCode, setBankCode] = useState(initial?.bankCode ?? THAI_BANKS[0].code);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  /** true = กำลังโชว์ขั้นยืนยันลบ */
  const [confirming, setConfirming] = useState(false);

  const detailError = detail.trim() ? undefined : 'กรอกรายละเอียด เช่น เลขท้ายบัญชี';

  /** ปลายทางที่เลือกได้ของชนิดนี้ — ว่าง = ไม่ต้องมีช่องให้เลือก */
  const providers = PROVIDERS[kind];

  function close() {
    setConfirming(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (detailError || saving) return;

    setSaving(true);
    const provider = providers.length > 0 ? bankCode : undefined;
    const saved = await onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim() || defaultName(kind, provider),
      detail: detail.trim(),
      kind,
      bankCode: provider,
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
            ลบวิธีจ่ายนี้?
            <span className="text-sm font-normal text-muted">{initial.name}</span>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              หากมีรายการประจำใช้วิธีจ่ายนี้อยู่ ต้องเปลี่ยนวิธีจ่ายของรายการนั้นก่อน — ประวัติการชำระยังอยู่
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
              ลบวิธีจ่าย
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
          <ModalHeader className="text-lg">{initial ? 'แก้ไขวิธีจ่าย' : 'เพิ่มวิธีจ่าย'}</ModalHeader>
          <ModalBody className="gap-4">
            <Input
              label="ชื่อ (ไม่บังคับ)"
              autoComplete="off"
              value={name}
              onValueChange={setName}
            />

            <Input
              label="รายละเอียด"
              isRequired
              autoComplete="off"
              value={detail}
              onValueChange={setDetail}
              description="เลขบัญชีหรือบัตรจะเก็บเฉพาะ 4 ตัวท้าย ห้ามใส่ CVV"
              isInvalid={submitted && Boolean(detailError)}
              errorMessage={submitted ? detailError : undefined}
            />

            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label="ประเภท"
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
                label={kind === 'paylater' ? 'ผู้ให้บริการ' : 'ธนาคาร'}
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
                      {PAY_TO_BY_CODE.get(String(item.key))?.name}
                    </span>
                  ))
                }
              >
                {providers.map((provider) => (
                  <SelectItem key={provider.code} textValue={provider.name}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: provider.color }} />
                      {provider.name}
                    </span>
                  </SelectItem>
                ))}
              </Select>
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
