'use client';

import { useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import { startFresh } from '@/lib/finance-api';
import { hasLocalFinance, importLocalFinance, previewLocalFinanceImport } from '@/local/finance-import';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

/** เข้าใช้ครั้งแรก: เลือกนำเข้าข้อมูลเดิมของเบราว์เซอร์ หรือเริ่มใหม่ — เลือกได้ครั้งเดียวต่อบัญชี */
export function FinanceSetup({ onDone }: { onDone: () => void }) {
  const [hasLocal] = useState(hasLocalFinance);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewLocalFinanceImport>>>();
  const [confirmingFresh, setConfirmingFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (reason) {
      setPreview(undefined);
      setError(reason instanceof Error ? reason.message : 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  const check = () => run(async () => setPreview(await previewLocalFinanceImport()));
  const confirmImport = () => run(async () => {
    if (!preview) return;
    await importLocalFinance(preview);
    onDone();
  });
  const begin = () => run(async () => {
    await startFresh();
    onDone();
  });

  return (
    <main className="app-theme min-h-dvh bg-canvas px-5 py-10">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">เตรียมข้อมูลการเงิน</h1>
          <p className="text-sm text-muted">ข้อมูลการเงินจะเก็บไว้กับบัญชีของคุณ และเปิดดูได้จากทุกอุปกรณ์ที่เข้าสู่ระบบ</p>
        </header>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}

        {hasLocal && (
          <Card shadow="none" className={CARD}>
            <CardBody className="gap-3 p-4">
              <h2 className="font-medium">พบข้อมูลเดิมในเบราว์เซอร์นี้</h2>
              {preview ? (
                <div role="status" className="flex flex-col gap-3 text-sm">
                  <p>ตรวจแล้วไม่พบความขัดแย้ง ข้อมูลที่จะนำเข้า:</p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <dt>รายการ</dt><dd className="text-right">{preview.data.transactions.length}</dd>
                    <dt>หมวดหมู่</dt><dd className="text-right">{preview.data.categories.length}</dd>
                    <dt>งบประมาณ</dt><dd className="text-right">{preview.data.budgets.length}</dd>
                    <dt>รายรับต่อเดือน</dt><dd className="text-right">{preview.data.profileSettings ? 'ตั้งไว้แล้ว' : 'ยังไม่ได้ตั้ง'}</dd>
                    <dt>วิธีจ่าย</dt><dd className="text-right">{preview.data.paymentMethods.length}</dd>
                    <dt>รายการประจำ</dt><dd className="text-right">{preview.data.recurringItems.length}</dd>
                    <dt>หนี้</dt><dd className="text-right">{preview.data.debts.length}</dd>
                    <dt>ใบแจ้งยอด</dt><dd className="text-right">{preview.data.statements.length}</dd>
                    <dt>แผนลงทุน</dt><dd className="text-right">{preview.data.investmentPlans.length}</dd>
                    <dt>ประวัติชำระ</dt><dd className="text-right">{preview.data.payments.length}</dd>
                  </dl>
                  {preview.missingMethods > 0 && (
                    <p>รายการประจำ {preview.missingMethods} รายการใช้วิธีจ่ายที่ลบไปแล้ว จะนำเข้าโดยไม่ระบุวิธีจ่าย</p>
                  )}
                  <Button color="primary" className="min-h-11" isLoading={busy} onPress={confirmImport}>ยืนยันนำเข้า</Button>
                </div>
              ) : (
                <Button color="primary" className="min-h-11" isLoading={busy && !confirmingFresh} isDisabled={busy} onPress={check}>
                  ตรวจข้อมูลเดิม
                </Button>
              )}
              <p className="text-xs text-muted">
                เลขบัญชีและบัตรจะเก็บเฉพาะ 4 ตัวท้าย ข้อมูลเดิมในเบราว์เซอร์จะไม่ถูกแก้ไขหรือลบ
              </p>
            </CardBody>
          </Card>
        )}

        <Card shadow="none" className={CARD}>
          <CardBody className="gap-3 p-4">
            <h2 className="font-medium">เริ่มใหม่</h2>
            <p className="text-sm text-muted">
              {hasLocal
                ? 'เริ่มด้วยบัญชีว่างและหมวดหมู่มาตรฐาน หลังจากนี้จะนำเข้าข้อมูลเดิมไม่ได้อีก'
                : 'เริ่มด้วยหมวดหมู่มาตรฐาน หากเคยบันทึกข้อมูลไว้ในเบราว์เซอร์อื่น ให้เข้าสู่ระบบจากเบราว์เซอร์นั้นก่อนเพื่อนำเข้า เพราะเลือกได้ครั้งเดียว'}
            </p>
            {hasLocal && !confirmingFresh ? (
              <Button variant="flat" className="min-h-11" isDisabled={busy} onPress={() => setConfirmingFresh(true)}>
                เริ่มใหม่โดยไม่นำเข้า
              </Button>
            ) : (
              <div className="flex flex-wrap gap-2">
                {hasLocal && (
                  <Button variant="light" className="min-h-11" isDisabled={busy} onPress={() => setConfirmingFresh(false)}>ยกเลิก</Button>
                )}
                <Button color={hasLocal ? 'danger' : 'primary'} className="min-h-11 flex-1" isDisabled={busy} onPress={begin}>
                  {hasLocal ? 'ยืนยันเริ่มใหม่ ไม่นำเข้าข้อมูลเดิม' : 'เริ่มใช้งาน'}
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
