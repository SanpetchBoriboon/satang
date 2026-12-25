'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, CardBody, Select, SelectItem } from '@heroui/react';
import { budgetPeriodForSchedule, type BudgetCycle } from '@expense-planner/shared';
import { formatFullDate, formatPeriod, todayISO } from '@/lib/date';
import { fetchBudgetCycle, saveBudgetCycle, type Stored } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';
const DAYS = Array.from({ length: 31 }, (_, index) => String(index + 1));

export function BudgetCycleSetting() {
  const [cycle, setCycle] = useState<Stored<BudgetCycle> | null>(null);
  const [day, setDay] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  function load() {
    return fetchBudgetCycle()
      .then((loaded) => {
        setCycle(loaded);
        setDay(loaded ? String(loaded.changes[loaded.changes.length - 1].startDay) : '');
        setLoadFailed(false);
      })
      .catch((error: unknown) => {
        setLoadFailed(true);
        notifyLoadFailed('วันเงินเดือนเข้า', error);
      });
  }

  useEffect(() => {
    void load().finally(() => setIsLoading(false));
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!day || isSaving) return;
    setIsSaving(true);
    try {
      setCycle(await saveBudgetCycle(Number(day), cycle?.version));
      notifySaved('บันทึกวันเงินเดือนเข้าแล้ว', `เริ่มรอบใหม่ทุกวันที่ ${day}`);
    } catch (error: unknown) {
      notifySaveFailed(error);
      await load();
    } finally {
      setIsSaving(false);
    }
  }

  const today = todayISO();
  const latest = cycle?.changes[cycle.changes.length - 1];

  return (
    <Card shadow="none" className={CARD}>
      <CardBody className="gap-3 p-4">
        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
          <Select
            label="วันเงินเดือนเข้า"
            placeholder="เลือกวันที่"
            selectedKeys={day ? [day] : []}
            onSelectionChange={(keys) => setDay(String(Array.from(keys)[0] ?? ''))}
            isDisabled={isLoading || isSaving || loadFailed}
          >
            {DAYS.map((value) => (
              <SelectItem key={value} textValue={`วันที่ ${value}`} className="min-h-11">
                วันที่ {value}
              </SelectItem>
            ))}
          </Select>
          <p className="text-xs text-muted">
            งบจะเริ่มรอบใหม่ทุกวันนี้ เดือนที่ไม่มีวันที่ 29–31 ใช้วันสุดท้ายของเดือน
            การเปลี่ยนวันมีผลกับรอบถัดไป รอบปัจจุบันจะยาวไปจนถึงวันใหม่
          </p>
          {cycle && (
            <p className="text-xs text-muted">
              รอบปัจจุบัน {formatPeriod(budgetPeriodForSchedule(today, cycle))}
              {latest && latest.effectiveDate > today && ` · เริ่มใช้วันที่ ${latest.startDay} ตั้งแต่ ${formatFullDate(latest.effectiveDate)}`}
            </p>
          )}
          <Button
            type="submit"
            color="primary"
            className="min-h-11"
            isDisabled={!day || isLoading || isSaving || loadFailed}
            isLoading={isSaving}
          >
            บันทึกวันเงินเดือนเข้า
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
