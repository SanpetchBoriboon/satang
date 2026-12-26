'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Chip } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import type { Debt, Statement } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { StatementSheet } from '@/components/statement-sheet';
import { formatDay, todayISO } from '@/lib/date';
import { deleteStatement, fetchDebts, fetchStatements, saveStatement, type Stored } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export default function StatementsPage() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [statements, setStatements] = useState<Stored<Statement>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editing, setEditing] = useState<Stored<Statement> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [formId, setFormId] = useState(0);
  const today = todayISO();

  const loadStatements = () =>
    fetchStatements()
      .then(setStatements)
      .catch((error: unknown) => notifyLoadFailed(t('ใบแจ้งยอด', 'statements'), error));

  useEffect(() => {
    Promise.all([
      fetchDebts()
        .then(setDebts)
        .catch((error: unknown) => notifyLoadFailed(t('หนี้', 'debts'), error)),
      loadStatements(),
    ]).finally(() => setIsLoading(false));
  }, []);

  const debtById = useMemo(() => new Map(debts.map((debt) => [debt.id, debt])), [debts]);
  const sorted = useMemo(
    () => [...statements].sort((a, b) => b.cycleMonth.localeCompare(a.cycleMonth)),
    [statements],
  );
  const remainingTotal = statements.reduce(
    (sum, statement) => sum + statement.balanceSatang - statement.paidSatang,
    0,
  );

  function openAdd() {
    setEditing(null);
    setFormId((id) => id + 1);
    setIsOpen(true);
  }

  function openEdit(statement: Stored<Statement>) {
    setEditing(statement);
    setFormId((id) => id + 1);
    setIsOpen(true);
  }

  async function upsert(statement: Statement) {
    const duplicate = statements.some(
      (item) =>
        item.id !== statement.id &&
        item.debtId === statement.debtId &&
        item.cycleMonth === statement.cycleMonth,
    );
    if (duplicate) {
      notifySaveFailed(new Error(t('มีใบแจ้งยอดของหนี้นี้ในรอบบิลเดียวกันแล้ว', 'This debt already has a statement for that billing cycle')));
      return false;
    }

    try {
      const saved = await saveStatement(statement, editing?.version);
      setStatements((current) => editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...current]);
      notifySaved(
        editing ? t('บันทึกใบแจ้งยอดแล้ว', 'Statement saved') : t('เพิ่มใบแจ้งยอดแล้ว', 'Statement added'),
        `${debtById.get(saved.debtId)?.name ?? t('หนี้', 'Debt')} · ${saved.cycleMonth}`,
      );
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void loadStatements();
      return false;
    }
  }

  async function remove(statement: Stored<Statement>) {
    try {
      await deleteStatement(statement);
      setStatements((current) => current.filter((item) => item.id !== statement.id));
      notifySaved(t('ลบใบแจ้งยอดแล้ว', 'Statement deleted'), statement.cycleMonth);
      setIsOpen(false);
    } catch (error: unknown) {
      notifySaveFailed(error);
      void loadStatements();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/transactions/debts" label={t('หนี้', 'Debts')} />
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('ใบแจ้งยอด', 'Statements')}</h1>
        <p className="text-sm text-muted">{t('ยอดค้างจากใบแจ้งยอดทั้งหมด', 'Unpaid across all statements')}</p>
        <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl text-rose-600 dark:text-rose-400">
          {isLoading ? t('กำลังโหลด...', 'Loading...') : formatTHB(remainingTotal)}
        </p>
      </header>

      <Link
        href="/transactions/debts/calculator"
        className="flex min-h-11 items-center justify-center rounded-full border border-border bg-surface px-4 text-sm font-medium lg:self-start lg:px-8"
      >
        {t('เปิดเครื่องคำนวณสินเชื่อ', 'Open loan calculator')}
      </Link>

      {isLoading ? (
        <p role="status" className="text-sm text-muted">{t('กำลังโหลดใบแจ้งยอด...', 'Loading statements...')}</p>
      ) : sorted.length === 0 ? (
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-2 p-4">
            <p className="text-sm font-medium">{t('ยังไม่มีใบแจ้งยอด', 'No statements yet')}</p>
            <p className="text-sm text-muted">{t('เพิ่มยอดจากใบแจ้งยอดบัตรหรือสินเชื่อเพื่อบันทึกรอบบิล', 'Add a card or loan statement to record its billing cycle')}</p>
          </CardBody>
        </Card>
      ) : (
        <section className="flex flex-col gap-3 xl:grid xl:grid-cols-2 xl:items-start" aria-label={t('รายการใบแจ้งยอด', 'Statement list')}>
          {sorted.map((statement) => {
            const debt = debtById.get(statement.debtId);
            const remaining = statement.balanceSatang - statement.paidSatang;
            const isPaid = remaining === 0;
            const isOverdue = !isPaid && statement.dueDate < today;
            const status = isPaid
              ? { label: t('ชำระครบแล้ว', 'Paid'), color: 'success' as const }
              : isOverdue
                ? { label: t('เลยกำหนด', 'Overdue'), color: 'danger' as const }
                : statement.paidSatang > 0
                  ? { label: t('ชำระบางส่วน', 'Partly paid'), color: 'warning' as const }
                  : { label: t('ยังไม่ชำระ', 'Unpaid'), color: 'default' as const };

            return (
              <Card key={statement.id} shadow="none" className={CARD}>
                <CardBody className="gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => openEdit(statement)}
                      aria-label={t(
                        `แก้ไขใบแจ้งยอด ${debt?.name ?? 'ไม่พบหนี้'} รอบ ${statement.cycleMonth}`,
                        `Edit statement for ${debt?.name ?? 'unknown debt'}, cycle ${statement.cycleMonth}`,
                      )}
                      className="flex min-h-11 flex-1 flex-col items-start justify-center gap-1 text-left"
                    >
                      <span className="text-sm font-medium">{debt?.name ?? t('ไม่พบข้อมูลหนี้', 'Debt not found')}</span>
                      <span className="text-xs text-muted">
                        {t('รอบ', 'Cycle')} {statement.cycleMonth} · {t('ปิดยอด', 'Closed')} {formatDay(statement.closingDate)}
                      </span>
                    </button>
                    <Chip size="sm" color={status.color} variant="flat">
                      {status.label}
                    </Chip>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm">
                    <span className="text-muted">{t('ยอดใบแจ้งยอด', 'Statement balance')}</span>
                    <span className="text-right tabular-nums">{formatTHB(statement.balanceSatang)}</span>
                    <span className="text-muted">{t('ชำระแล้ว', 'Paid')}</span>
                    <span className="text-right tabular-nums">{formatTHB(statement.paidSatang)}</span>
                    <span className="text-muted">{t('คงค้าง', 'Remaining')}</span>
                    <span className="text-right font-medium tabular-nums">{formatTHB(remaining)}</span>
                    <span className="text-muted">{t('ขั้นต่ำ · ครบกำหนด', 'Minimum · Due')}</span>
                    <span className="text-right tabular-nums">
                      {formatTHB(statement.minimumPaymentSatang)} · {formatDay(statement.dueDate)}
                    </span>
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </section>
      )}

      <Button
        color="primary"
        className="min-h-11 lg:self-start lg:px-8"
        isDisabled={isLoading || debts.length === 0}
        onPress={openAdd}
      >
        {t('เพิ่มใบแจ้งยอด', 'Add statement')}
      </Button>
      {debts.length === 0 && (
        <p className="text-center text-sm text-muted lg:text-left">{t('เพิ่มหนี้ก่อน จึงจะสร้างใบแจ้งยอดได้', 'Add a debt first to create a statement')}</p>
      )}

      <StatementSheet
        key={formId}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={upsert}
        onDelete={editing ? () => remove(editing) : undefined}
        debts={debts}
        initial={editing}
      />
    </div>
  );
}
