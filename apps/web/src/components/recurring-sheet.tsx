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
  Switch,
} from '@heroui/react';
import { parseTHB } from '@expense-planner/shared';
import { PAYMENT_SOURCES, THAI_BANKS } from '@/mock/finance';
import { CYCLE_LABEL, type Cycle, type RecurringItem } from '@/mock/recurring';

const CYCLES: Cycle[] = ['monthly', 'yearly'];

/** `<input type="date">` needs YYYY-MM-DD, and the app runs on Bangkok time. */
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

/** satang -> ข้อความบาทสำหรับ prefill ในฟอร์ม — แยกจำนวนเต็ม/ทศนิยม ไม่ผ่านทศนิยมลอยตัว */
function bahtText(satang: number): string {
  const abs = Math.abs(Math.trunc(satang));
  const baht = Math.trunc(abs / 100);
  const cents = abs % 100;
  return cents === 0 ? String(baht) : `${baht}.${String(cents).padStart(2, '0')}`;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (item: RecurringItem) => void;
  /** ส่งมาเมื่อเป็นการแก้ไขรายการเดิม */
  initial?: RecurringItem | null;
}

export function RecurringSheet({ isOpen, onClose, onSubmit, initial }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? bahtText(initial.amountSatang) : '');
  const [cycle, setCycle] = useState<Cycle>(initial?.cycle ?? 'monthly');
  const [nextDueDate, setNextDueDate] = useState(initial?.nextDueDate ?? todayISO());
  const [paymentMethodId, setPaymentMethodId] = useState(
    initial?.paymentMethodId ?? PAYMENT_SOURCES[1].id,
  );
  const [autoPay, setAutoPay] = useState(initial?.autoPay ?? false);
  const [submitted, setSubmitted] = useState(false);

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
    onClose();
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
      paymentMethodId,
      autoPay,
    });
    close();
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

          <Select
              label="ตัดจาก"
              isRequired
              selectedKeys={[paymentMethodId]}
              onSelectionChange={(keys) => setPaymentMethodId(String(Array.from(keys)[0]))}
              renderValue={(items) =>
                items.map((item) => {
                  const source = PAYMENT_SOURCES.find((s) => s.id === item.key);
                  return (
                    <span key={item.key} className="flex items-center gap-2">
                      {source?.bankCode && (
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: THAI_BANKS.find((b) => b.code === source.bankCode)?.color }}
                        />
                      )}
                      {source?.name} {source ? `(${source.detail})` : ''}
                    </span>
                  );
                })
              }
            >
              {PAYMENT_SOURCES.map((source) => (
                <SelectItem key={source.id} textValue={`${source.name} ${source.detail}`}>
                  <span className="flex items-center gap-2">
                    {source.bankCode && (
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: THAI_BANKS.find((b) => b.code === source.bankCode)?.color }}
                      />
                    )}
                    <span className="flex flex-col">
                      <span>{source.name}</span>
                      <span className="text-xs text-muted">{source.detail}</span>
                    </span>
                  </span>
                </SelectItem>
              ))}
            </Select>

            <Switch isSelected={autoPay} onValueChange={setAutoPay}>
              ตัดชำระอัตโนมัติ
            </Switch>
          </ModalBody>
          <ModalFooter>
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
