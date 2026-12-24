'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Chip } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import type { Statement } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { StatementSheet } from '@/components/statement-sheet';
import { formatDay, todayISO } from '@/lib/date';
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import { loadDebts, type Debt } from '@/local/finance';
import { loadStatements, saveStatements } from '@/local/statements';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export default function StatementsPage() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [statements, setStatements] = useState<Statement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editing, setEditing] = useState<Statement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [formId, setFormId] = useState(0);
  const today = todayISO();

  useEffect(() => {
    Promise.all([
      loadDebts()
        .then(setDebts)
        .catch((error: unknown) => notifyLoadFailed('หนี้', error)),
      loadStatements()
        .then(setStatements)
        .catch((error: unknown) => notifyLoadFailed('ใบแจ้งยอด', error)),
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

  function openEdit(statement: Statement) {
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
      notifySaved(false, 'บันทึกใบแจ้งยอดไม่สำเร็จ', 'มีใบแจ้งยอดของหนี้นี้ในรอบบิลเดียวกันแล้ว');
      return;
    }

    const isEdit = statements.some((item) => item.id === statement.id);
    const next = isEdit
      ? statements.map((item) => (item.id === statement.id ? statement : item))
      : [statement, ...statements];
    setStatements(next);
    notifySaved(
      await saveStatements(next),
      isEdit ? 'บันทึกใบแจ้งยอดแล้ว' : 'เพิ่มใบแจ้งยอดแล้ว',
      `${debtById.get(statement.debtId)?.name ?? 'หนี้'} · ${statement.cycleMonth}`,
    );
    setIsOpen(false);
  }

  async function remove(statement: Statement) {
    const next = statements.filter((item) => item.id !== statement.id);
    setStatements(next);
    notifySaved(await saveStatements(next), 'ลบใบแจ้งยอดแล้ว', statement.cycleMonth);
    setIsOpen(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/transactions/debts" label="หนี้" />
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">ใบแจ้งยอด</h1>
        <p className="text-sm text-muted">ยอดค้างจากใบแจ้งยอดทั้งหมด</p>
        <p className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
          {isLoading ? 'กำลังโหลด...' : formatTHB(remainingTotal)}
        </p>
      </header>

      <Link
        href="/transactions/debts/calculator"
        className="flex min-h-11 items-center justify-center rounded-full border border-border bg-surface px-4 text-sm font-medium"
      >
        เปิดเครื่องคำนวณสินเชื่อ
      </Link>

      {isLoading ? (
        <p role="status" className="text-sm text-muted">กำลังโหลดใบแจ้งยอด...</p>
      ) : sorted.length === 0 ? (
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-2 p-4">
            <p className="text-sm font-medium">ยังไม่มีใบแจ้งยอด</p>
            <p className="text-sm text-muted">เพิ่มยอดจากใบแจ้งยอดบัตรหรือสินเชื่อเพื่อบันทึกรอบบิล</p>
          </CardBody>
        </Card>
      ) : (
        <section className="flex flex-col gap-3" aria-label="รายการใบแจ้งยอด">
          {sorted.map((statement) => {
            const debt = debtById.get(statement.debtId);
            const remaining = statement.balanceSatang - statement.paidSatang;
            const isPaid = remaining === 0;
            const isOverdue = !isPaid && statement.dueDate < today;
            const status = isPaid
              ? { label: 'ชำระครบแล้ว', color: 'success' as const }
              : isOverdue
                ? { label: 'เลยกำหนด', color: 'danger' as const }
                : statement.paidSatang > 0
                  ? { label: 'ชำระบางส่วน', color: 'warning' as const }
                  : { label: 'ยังไม่ชำระ', color: 'default' as const };

            return (
              <Card key={statement.id} shadow="none" className={CARD}>
                <CardBody className="gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => openEdit(statement)}
                      aria-label={`แก้ไขใบแจ้งยอด ${debt?.name ?? 'ไม่พบหนี้'} รอบ ${statement.cycleMonth}`}
                      className="flex min-h-11 flex-1 flex-col items-start justify-center gap-1 text-left"
                    >
                      <span className="font-medium">{debt?.name ?? 'ไม่พบข้อมูลหนี้'}</span>
                      <span className="text-xs text-muted">
                        รอบ {statement.cycleMonth} · ปิดยอด {formatDay(statement.closingDate)}
                      </span>
                    </button>
                    <Chip size="sm" color={status.color} variant="flat">
                      {status.label}
                    </Chip>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm">
                    <span className="text-muted">ยอดใบแจ้งยอด</span>
                    <span className="text-right tabular-nums">{formatTHB(statement.balanceSatang)}</span>
                    <span className="text-muted">ชำระแล้ว</span>
                    <span className="text-right tabular-nums">{formatTHB(statement.paidSatang)}</span>
                    <span className="text-muted">คงค้าง</span>
                    <span className="text-right font-medium tabular-nums">{formatTHB(remaining)}</span>
                    <span className="text-muted">ขั้นต่ำ · ครบกำหนด</span>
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
        className="min-h-11"
        isDisabled={isLoading || debts.length === 0}
        onPress={openAdd}
      >
        เพิ่มใบแจ้งยอด
      </Button>
      {debts.length === 0 && (
        <p className="text-center text-sm text-muted">เพิ่มหนี้ก่อน จึงจะสร้างใบแจ้งยอดได้</p>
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
