'use client';

import { useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import { t } from '@/i18n';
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
      setError(reason instanceof Error ? reason.message : t('ดำเนินการไม่สำเร็จ กรุณาลองใหม่', 'Something went wrong. Please try again'));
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
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('เตรียมข้อมูลการเงิน', 'Set up your financial data')}</h1>
          <p className="text-sm text-muted">{t('ข้อมูลการเงินจะเก็บไว้กับบัญชีของคุณ และเปิดดูได้จากทุกอุปกรณ์ที่เข้าสู่ระบบ', 'Your financial data is stored with your account and available on every device you sign in to')}</p>
        </header>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}

        {hasLocal && (
          <Card shadow="none" className={CARD}>
            <CardBody className="gap-3 p-4">
              <h2 className="text-base font-semibold">{t('พบข้อมูลเดิมในเบราว์เซอร์นี้', 'Old data found in this browser')}</h2>
              {preview ? (
                <div role="status" className="flex flex-col gap-3 text-sm">
                  <p>{t('ตรวจแล้วไม่พบความขัดแย้ง ข้อมูลที่จะนำเข้า:', 'No conflicts found. Data to be imported:')}</p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <dt>{t('รายการ', 'Transactions')}</dt><dd className="text-right">{preview.data.transactions.length}</dd>
                    <dt>{t('หมวดหมู่', 'Categories')}</dt><dd className="text-right">{preview.data.categories.length}</dd>
                    <dt>{t('งบประมาณ', 'Budgets')}</dt><dd className="text-right">{preview.data.budgets.length}</dd>
                    <dt>{t('วิธีจ่าย', 'Payment methods')}</dt><dd className="text-right">{preview.data.paymentMethods.length}</dd>
                    <dt>{t('รายการประจำ', 'Recurring items')}</dt><dd className="text-right">{preview.data.recurringItems.length}</dd>
                    <dt>{t('ภาระหนี้', 'Debts')}</dt><dd className="text-right">{preview.data.debts.length}</dd>
                    <dt>{t('ใบแจ้งยอด', 'Statements')}</dt><dd className="text-right">{preview.data.statements.length}</dd>
                    <dt>{t('แผนลงทุน', 'Investment plans')}</dt><dd className="text-right">{preview.data.investmentPlans.length}</dd>
                    <dt>{t('ประวัติชำระ', 'Payment history')}</dt><dd className="text-right">{preview.data.payments.length}</dd>
                  </dl>
                  {preview.missingMethods > 0 && (
                    <p>{t(
                      `รายการประจำ ${preview.missingMethods} รายการใช้วิธีจ่ายที่ลบไปแล้ว จะนำเข้าโดยไม่ระบุวิธีจ่าย`,
                      `Recurring items using a deleted payment method: ${preview.missingMethods}. They will be imported without one.`,
                    )}</p>
                  )}
                  <Button color="primary" className="min-h-11" isLoading={busy} onPress={confirmImport}>{t('ยืนยันนำเข้า', 'Confirm import')}</Button>
                </div>
              ) : (
                <Button color="primary" className="min-h-11" isLoading={busy && !confirmingFresh} isDisabled={busy} onPress={check}>
                  {t('ตรวจข้อมูลเดิม', 'Check old data')}
                </Button>
              )}
              <p className="text-xs text-muted">
                {t('เลขบัญชีและบัตรจะเก็บเฉพาะ 4 ตัวท้าย ข้อมูลเดิมในเบราว์เซอร์จะไม่ถูกแก้ไขหรือลบ', 'Only the last 4 digits of accounts and cards are stored. The old data in this browser is not changed or deleted')}
              </p>
            </CardBody>
          </Card>
        )}

        <Card shadow="none" className={CARD}>
          <CardBody className="gap-3 p-4">
            <h2 className="text-base font-semibold">{t('เริ่มใหม่', 'Start fresh')}</h2>
            <p className="text-sm text-muted">
              {hasLocal
                ? t('เริ่มด้วยหมวดหมู่และวิธีจ่ายมาตรฐาน หลังจากนี้จะนำเข้าข้อมูลเดิมไม่ได้อีก', 'Start with default categories and payment methods. You will not be able to import the old data afterwards')
                : t('เริ่มด้วยหมวดหมู่และวิธีจ่ายมาตรฐาน หากเคยบันทึกข้อมูลไว้ในเบราว์เซอร์อื่น ให้เข้าสู่ระบบจากเบราว์เซอร์นั้นก่อนเพื่อนำเข้า เพราะเลือกได้ครั้งเดียว', 'Start with default categories and payment methods. If you saved data in another browser, sign in there first to import it, because you can only choose once')}
            </p>
            {hasLocal && !confirmingFresh ? (
              <Button variant="flat" className="min-h-11" isDisabled={busy} onPress={() => setConfirmingFresh(true)}>
                {t('เริ่มใหม่โดยไม่นำเข้า', 'Start fresh without importing')}
              </Button>
            ) : (
              <div className="flex flex-wrap gap-2">
                {hasLocal && (
                  <Button variant="light" className="min-h-11" isDisabled={busy} onPress={() => setConfirmingFresh(false)}>{t('ยกเลิก', 'Cancel')}</Button>
                )}
                <Button color={hasLocal ? 'danger' : 'primary'} className="min-h-11 flex-1" isDisabled={busy} onPress={begin}>
                  {hasLocal ? t('ยืนยันเริ่มใหม่ ไม่นำเข้าข้อมูลเดิม', 'Confirm: start fresh without old data') : t('เริ่มใช้งาน', 'Get started')}
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
