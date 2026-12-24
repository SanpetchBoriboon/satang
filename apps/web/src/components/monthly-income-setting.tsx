'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, CardBody, Input } from '@heroui/react';
import { bahtText, parseTHB } from '@expense-planner/shared';
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import { loadMonthlyIncomeSatang, saveMonthlyIncomeSatang } from '@/local/profile-settings';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export function MonthlyIncomeSetting() {
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    loadMonthlyIncomeSatang()
      .then((income) => setAmount(income === null ? '' : bahtText(income)))
      .catch((error: unknown) => notifyLoadFailed('รายรับในโปรไฟล์', error))
      .finally(() => setIsLoading(false));
  }, []);

  const amountSatang = parseTHB(amount);
  const amountError = !amount.trim()
    ? 'กรอกรายรับต่อเดือน'
    : amountSatang === null
      ? 'ใส่จำนวนเงินที่ไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง'
      : undefined;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || amountSatang === null || isSaving) return;

    setIsSaving(true);
    const saved = await saveMonthlyIncomeSatang(amountSatang);
    notifySaved(saved, 'บันทึกรายรับแล้ว', 'Planning จะใช้รายรับนี้เป็นงบรวมรายเดือน');
    setIsSaving(false);
  }

  return (
    <Card shadow="none" className={CARD}>
      <CardBody className="gap-3 p-4">
        <form className="flex flex-col gap-3" onSubmit={handleSubmit} noValidate>
          <Input
            label="รายรับต่อเดือน"
            isRequired
            inputMode="decimal"
            autoComplete="off"
            startContent={<span className="text-muted">฿</span>}
            value={amount}
            onValueChange={setAmount}
            isDisabled={isLoading || isSaving}
            isInvalid={submitted && Boolean(amountError)}
            errorMessage={submitted ? amountError : undefined}
          />
          <p className="text-xs text-muted">
            Planning ใช้ยอดนี้เป็นงบรวมต่อเดือน และคำนวณยอดคงเหลือที่ยกไปเดือนถัดไป
          </p>
          <Button
            type="submit"
            color="primary"
            className="min-h-11"
            isDisabled={isLoading || isSaving}
            isLoading={isSaving}
          >
            บันทึกรายรับ
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
