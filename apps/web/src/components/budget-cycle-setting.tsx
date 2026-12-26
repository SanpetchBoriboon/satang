'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, CardBody, Select, SelectItem } from '@heroui/react';
import { budgetPeriodForSchedule, type BudgetCycle } from '@expense-planner/shared';
import { formatFullDate, formatPeriod, todayISO } from '@/lib/date';
import { fetchBudgetCycle, saveBudgetCycle, type Stored } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { t } from '@/i18n';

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
        setDay(loaded ? String(loaded.changes[loaded.changes.length - 1].startDay) : '1');
        setLoadFailed(false);
      })
      .catch((error: unknown) => {
        setLoadFailed(true);
        notifyLoadFailed(t('วันเงินเดือนเข้า', 'payday'), error);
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
      notifySaved(t('บันทึกวันเงินเดือนเข้าแล้ว', 'Payday saved'), t(`เริ่มรอบใหม่ทุกวันที่ ${day}`, `New period starts on day ${day}`));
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
    <Card shadow="none" className={`flex-1 ${CARD}`}>
      <CardBody className="p-4 lg:p-6">
        <form className="flex flex-1 flex-col gap-3" onSubmit={handleSubmit}>
          <Select
            label={t('วันเงินเดือนเข้า', 'Payday')}
            placeholder={t('เลือกวันที่', 'Choose a day')}
            selectedKeys={day ? [day] : []}
            onSelectionChange={(keys) => setDay(String(Array.from(keys)[0] ?? ''))}
            isDisabled={isLoading || isSaving || loadFailed}
          >
            {DAYS.map((value) => (
              <SelectItem key={value} textValue={t(`วันที่ ${value}`, `Day ${value}`)} className="min-h-11">
                {t(`วันที่ ${value}`, `Day ${value}`)}
              </SelectItem>
            ))}
          </Select>
          <p className="text-xs text-muted">
            {t(
              'งบจะเริ่มรอบใหม่ทุกวันนี้ เดือนที่ไม่มีวันที่ 29–31 ใช้วันสุดท้ายของเดือน การเปลี่ยนวันมีผลกับรอบถัดไป รอบปัจจุบันจะยาวไปจนถึงวันใหม่',
              'Budgets restart on this day, or the month’s last day if it lacks days 29–31. Changes apply from the next period; the current one runs until the new day.',
            )}
          </p>
          {!cycle && !isLoading && !loadFailed && (
            <p className="text-xs text-muted">{t('ยังไม่ได้ตั้งค่า ใช้วันที่ 1 เป็นค่าเริ่มต้น', 'Not set; the default is day 1')}</p>
          )}
          {cycle && (
            <p className="text-xs text-muted">
              {t('รอบปัจจุบัน', 'Current period')} {formatPeriod(budgetPeriodForSchedule(today, cycle))}
              {latest && latest.effectiveDate > today && t(` · เริ่มใช้วันที่ ${latest.startDay} ตั้งแต่ ${formatFullDate(latest.effectiveDate)}`, ` · Day ${latest.startDay} applies from ${formatFullDate(latest.effectiveDate)}`)}
            </p>
          )}
          <Button
            type="submit"
            color="primary"
            radius="full"
            className="min-h-11 lg:mt-auto lg:self-start lg:px-8"
            isDisabled={!day || day === String(latest?.startDay ?? 1) || isLoading || isSaving || loadFailed}
            isLoading={isSaving}
          >
            {t('บันทึกวันเงินเดือนเข้า', 'Save payday')}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
