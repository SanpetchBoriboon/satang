'use client';

import { useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import { inspectLocalFinance, previewLocalFinanceImport } from '@/local/finance-inspection';

export function LocalFinanceInspection() {
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof inspectLocalFinance>>>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);

  async function inspect() {
    setBusy(true);
    setError('');
    setSummary(undefined);
    setChecked(false);
    try {
      setSummary(await inspectLocalFinance());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ไม่สามารถตรวจข้อมูลในเครื่องได้');
    } finally {
      setBusy(false);
    }
  }

  async function checkServer() {
    setBusy(true);
    setError('');
    setChecked(false);
    try {
      setSummary(await previewLocalFinanceImport());
      setChecked(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ไม่สามารถตรวจข้อมูลกับระบบได้');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
      <CardBody className="gap-3 p-4">
        <div>
          <h3 className="font-medium">ตรวจข้อมูลในเครื่อง</h3>
          <p className="mt-1 text-sm text-muted">ตรวจรูปแบบข้อมูลก่อนเตรียมนำเข้า โดยไม่ส่ง แก้ไข หรือลบข้อมูล</p>
        </div>
        <Button className="min-h-11 self-start" variant="flat" isLoading={busy} onPress={inspect}>ตรวจข้อมูล</Button>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {summary && (
          <div aria-live="polite" className="space-y-2 text-sm">
            <p>ตรวจรูปแบบข้อมูลในเครื่องแล้ว ยังไม่ได้ตรวจความขัดแย้งกับข้อมูลในระบบหรือนำเข้าข้อมูล</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
              <dt>หมวดหมู่{summary.defaultCategories ? ' (ค่าเริ่มต้น)' : ''}</dt><dd>{summary.categories}</dd>
              <dt>วิธีจ่าย</dt><dd>{summary.sources}</dd>
              <dt>รายการ</dt><dd>{summary.transactions}</dd>
              <dt>งบประมาณ</dt><dd>{summary.budgets}</dd>
              <dt>รายรับ</dt><dd>{summary.income ? 'ตั้งค่าแล้ว' : 'ยังไม่ได้ตั้งค่า'}</dd>
              <dt>รายการประจำ</dt><dd>{summary.recurring}</dd>
              <dt>หนี้</dt><dd>{summary.debts}</dd>
              <dt>ใบแจ้งยอด</dt><dd>{summary.statements}</dd>
              <dt>แผนลงทุน</dt><dd>{summary.investments}</dd>
              <dt>ประวัติชำระ</dt><dd>{summary.payments}</dd>
            </dl>
            <p className="text-muted">การตรวจความขัดแย้งจะส่งข้อมูลไปยังระบบ โดยปิดเลขวิธีจ่ายให้เหลือไม่เกิน 4 หลัก ห้ามใส่ CVV หรือรหัสหลังบัตร และจะไม่บันทึกข้อมูล</p>
            <Button className="min-h-11" variant="flat" isLoading={busy} onPress={checkServer}>ตรวจความขัดแย้งกับระบบ</Button>
            {checked && <p role="status">ไม่พบความขัดแย้ง ณ เวลาที่ตรวจ ยังไม่ได้นำเข้าข้อมูล</p>}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
