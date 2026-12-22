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
  Switch,
} from '@heroui/react';
import { bahtText, parseTHB } from '@expense-planner/shared';
import { PAYMENT_KIND_LABEL, PAYMENT_KIND_ORDER, PAY_TO_BY_CODE, maskDetail, type PaymentMethod } from '@/mock/finance';
import { CYCLE_LABEL, type Cycle, type RecurringItem } from '@/mock/recurring';

const CYCLES: Cycle[] = ['monthly', 'yearly'];

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (item: RecurringItem) => void;
  /** ส่งมาเมื่อเป็นการแก้ไขรายการเดิม */
  initial?: RecurringItem | null;
  /** ส่งมาเมื่อแก้ไขอยู่ — แสดงปุ่มลบพร้อมขั้นยืนยัน */
  onDelete?: () => void;
  /** วิธีจ่ายที่ผู้ใช้จัดการไว้ (จากหน้าโปรไฟล์) */
  sources: PaymentMethod[];
}

export function RecurringSheet({ isOpen, onClose, onSubmit, initial, onDelete, sources }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? bahtText(initial.amountSatang) : '');
  const [cycle, setCycle] = useState<Cycle>(initial?.cycle ?? 'monthly');
  const [nextDueDate, setNextDueDate] = useState(initial?.nextDueDate ?? todayISO());
  const [paymentMethodId, setPaymentMethodId] = useState(initial?.paymentMethodId ?? sources[1]?.id ?? '');
  const [autoPay, setAutoPay] = useState(initial?.autoPay ?? false);
  const [submitted, setSubmitted] = useState(false);
  /** true = กำลังโชว์ขั้นยืนยันลบ */
  const [confirming, setConfirming] = useState(false);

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

  function close() {
    setConfirming(false);
    onClose();
  }

  function handleDelete() {
    setConfirming(false);
    onDelete?.();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || nameError || dateError || !amountSatang) return;

    onSubmit({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      amountSatang,
      cycle,
      nextDueDate,
      // ไม่ตัดอัตโนมัติ = ไม่มีบัญชีให้ตัด
      paymentMethodId: autoPay ? paymentMethodId : undefined,
      autoPay,
    });
    close();
  }

  // ขั้นยืนยันลบ: แทนที่ฟอร์มทั้งใบเพื่อไม่ให้ซ้อน Modal
  if (confirming && initial && onDelete) {
    return (
      <Modal isOpen={isOpen} onOpenChange={(open) => !open && close()} size="lg">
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
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && close()} size="lg" scrollBehavior="inside">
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

            {/* เปิดตัดชำระอัตโนมัติก่อน จึงเลือกบัญชี/บัตรที่ให้ตัดได้ */}
            <Select
              label="ตัดจาก"
              isRequired={autoPay}
              isDisabled={!autoPay}
              selectedKeys={[paymentMethodId]}
              onSelectionChange={(keys) => setPaymentMethodId(String(Array.from(keys)[0]))}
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
            <Button variant="light" className="min-h-11" onPress={close}>
              ยกเลิก
            </Button>
            <Button type="submit" color="primary" className="min-h-11">
              บันทึก
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
