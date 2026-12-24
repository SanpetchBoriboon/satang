'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, CardBody, Input } from '@heroui/react';
import { bahtText, parseTHB } from '@expense-planner/shared';
import { fetchMonthlyIncome, saveMonthlyIncome } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export function MonthlyIncomeSetting() {
  const [amount, setAmount] = useState('');
  /** undefined = ยังไม่เคยตั้งรายรับ */
  const [version, setVersion] = useState<number>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function load() {
    return fetchMonthlyIncome()
      .then((income) => {
        setAmount(income ? bahtText(income.monthlyIncomeSatang) : '');
        setVersion(income?.version);
        setLoadFailed(false);
      })
      .catch((error: unknown) => {
        setLoadFailed(true);
        notifyLoadFailed('รายรับในโปรไฟล์', error);
      });
  }

  useEffect(() => {
    void load().finally(() => setIsLoading(false));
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
    try {
      setVersion((await saveMonthlyIncome(amountSatang, version)).version);
      notifySaved('บันทึกรายรับแล้ว', 'Planning จะใช้รายรับนี้เป็นงบรวมรายเดือน');
    } catch (error: unknown) {
      notifySaveFailed(error);
      await load();
    } finally {
      setIsSaving(false);
    }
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
            isDisabled={isLoading || isSaving || loadFailed}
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
            isDisabled={isLoading || isSaving || loadFailed}
            isLoading={isSaving}
          >
            บันทึกรายรับ
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
