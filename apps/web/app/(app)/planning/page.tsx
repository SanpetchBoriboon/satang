'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Progress } from '@heroui/react';
import Link from 'next/link';
import {
  calculateBudgetCarryoverSatang,
  formatTHB,
  parentBudgetLimit,
  subBudgetCap,
} from '@expense-planner/shared';
import type { Budget, Category, Transaction } from '@expense-planner/shared';
import { formatMonthYear, todayISO } from '@/lib/date';
import { subCategoriesOf } from '@/lib/finance';
import {
  createExpenseCategory, deleteBudget, fetchBudgets, fetchCategories, fetchMonthlyIncome, fetchTransactions, saveBudget, type Stored,
} from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { BudgetSheet } from '@/components/budget-sheet';
import { ExpenseCategorySheet } from '@/components/expense-category-sheet';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

/** คีย์ยอดจ่ายของหมวดย่อยในเดือนหนึ่ง (NUL กันชื่อชนกัน) */
const subKey = (category: string, subcategory: string) => `${category}\u0000${subcategory}`;
const monthIndex = (month: string) => {
  const [year, month1] = month.split('-').map(Number);
  return year * 12 + month1 - 1;
};
const monthPrefixAt = (index: number) =>
  `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

/**
 * งบ "หลัก" ที่ใช้จริงของหมวดหนึ่ง (กติกาอยู่ใน @expense-planner/shared)
 * ตั้งเองไว้ -> ใช้ค่านั้น; ยังไม่ตั้งแต่ลูกมีงบ -> ผลรวมย่อย; ไม่มีเลย -> undefined
 */
function parentLimitOf(
  category: string,
  limitBy: Map<string, number>,
  categories: Category[],
): number | undefined {
  return (
    parentBudgetLimit(
      limitBy.get(category),
      subCategoriesOf(category, categories).map((child) => limitBy.get(child.name)),
    ) ?? undefined
  );
}

/** ผลรวมงบของหมวดย่อย — ใช้เป็นพื้นที่ต่ำสุดของงบหลัก */
function subBudgetsSum(category: string, limitBy: Map<string, number>, categories: Category[]): number {
  return subCategoriesOf(category, categories).reduce((sum, child) => sum + (limitBy.get(child.name) ?? 0), 0);
}

/** แถวหมวดที่ตั้งงบได้เอง — แสดงยอดใช้จริง/เพดาน + แถบสัดส่วน (มีแถบเมื่อตั้งงบแล้วเท่านั้น) */
function BudgetRow({
  name,
  spent,
  limit,
  indent,
  emphasis,
  ariaLabel,
  onPress,
}: {
  name: string;
  spent: number;
  limit?: number;
  /** ย่อหน้าสำหรับแถวหมวดย่อย */
  indent?: boolean;
  /** ตัวหนา — ใช้กับแถว "งบหลัก" */
  emphasis?: boolean;
  /** ชื่อสำหรับ screen reader — ใช้เมื่อ `name` ซ้ำกันหลายกลุ่ม (เช่น "งบหลัก") */
  ariaLabel?: string;
  onPress: () => void;
}) {
  const isOver = limit !== undefined && spent > limit;
  const pct = limit ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={ariaLabel ?? (limit === undefined ? `ตั้งงบ ${name}` : `แก้งบ ${name}`)}
      className={`flex min-h-11 w-full flex-col gap-2 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10 ${
        indent ? 'pl-8 pr-4' : 'px-4'
      }`}
    >
      <span className="flex w-full items-center justify-between gap-3">
        <span className={`text-sm ${emphasis ? 'font-medium' : ''}`}>{name}</span>
        <span className="flex items-center gap-1.5">
          {limit === undefined ? (
            // บอกตรง ๆ ว่ายังไม่มีงบและแตะเพื่อสร้าง
            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">+ ตั้งงบ</span>
          ) : (
            <span className="text-xs tabular-nums">
              <span className={isOver ? 'text-rose-600 dark:text-rose-400' : ''}>{formatTHB(spent)}</span>
              <span className="text-muted"> / {formatTHB(limit)}</span>
            </span>
          )}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
            className="size-4 shrink-0 text-muted"
          >
            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
      {limit !== undefined && (
        <Progress aria-label={`สัดส่วนงบ ${name}`} value={pct} color={isOver ? 'danger' : 'success'} size="sm" />
      )}
    </button>
  );
}

export default function PlanningPage() {
  const today = todayISO();
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [budgets, setBudgets] = useState<Stored<Budget>[]>([]);
  const [monthlyIncomeSatang, setMonthlyIncomeSatang] = useState<number | null>(null);
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)));
  /** ชื่อหมวดย่อย (หรือหมวดที่ไม่มีหมวดย่อย) ที่กำลังตั้งงบ — null = ปิดฟอร์ม */
  const [editing, setEditing] = useState<string | null>(null);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  /** ชื่อหมวดหลักที่กางหมวดย่อยออกอยู่ */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    Promise.all([fetchCategories(), fetchTransactions(), fetchBudgets(), fetchMonthlyIncome()])
      .then(([loadedCategories, loadedTransactions, loadedBudgets, loadedMonthlyIncome]) => {
        setCategories(loadedCategories);
        setTransactions(loadedTransactions);
        setBudgets(loadedBudgets);
        setMonthlyIncomeSatang(loadedMonthlyIncome?.monthlyIncomeSatang ?? null);
      })
      .catch((error: unknown) => {
        setLoadError(true);
        notifyLoadFailed('ข้อมูลวางแผน', error);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const expenseCategories = useMemo(
    () => categories.filter((cat) => cat.kind === 'expense' && !cat.parent),
    [categories],
  );

  // ยอดจ่ายจริงในเดือนที่เลือก แยกสองชั้น: รวมต่อหมวดหลัก และแยกตามหมวดย่อย
  const { spentByCategory, spentBySub, spentTotal } = useMemo(() => {
    const byCategory = new Map<string, number>();
    const bySub = new Map<string, number>();
    let total = 0;
    for (const tx of transactions) {
      if (tx.amountSatang >= 0 || !tx.date.startsWith(monthPrefix)) continue;
      const amount = Math.abs(tx.amountSatang);
      total += amount;
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + amount);
      if (tx.subcategory) {
        const key = subKey(tx.category, tx.subcategory);
        bySub.set(key, (bySub.get(key) ?? 0) + amount);
      }
    }
    return { spentByCategory: byCategory, spentBySub: bySub, spentTotal: total };
  }, [transactions, monthPrefix]);

  const limitByCategory = useMemo(() => new Map(budgets.map((b) => [b.category, b.limitSatang])), [budgets]);

  const carryoverSatang = useMemo(() => {
    if (monthlyIncomeSatang === null) return 0;
    const expensesByMonth = new Map<string, number>();
    let firstMonthIndex = Number.POSITIVE_INFINITY;
    for (const tx of transactions) {
      firstMonthIndex = Math.min(firstMonthIndex, monthIndex(tx.date));
      if (tx.amountSatang < 0) {
        const month = tx.date.slice(0, 7);
        const monthlyExpenses = (expensesByMonth.get(month) ?? 0) + Math.abs(tx.amountSatang);
        if (!Number.isSafeInteger(monthlyExpenses)) {
          throw new RangeError(`Monthly expenses for ${month} exceed the safe satang range`);
        }
        expensesByMonth.set(month, monthlyExpenses);
      }
    }

    const selectedMonthIndex = year * 12 + month - 1;
    const monthsBeforeSelected = Math.max(0, selectedMonthIndex - firstMonthIndex);
    if (!Number.isFinite(firstMonthIndex) || monthsBeforeSelected === 0) return 0;

    const previousMonthlyExpenses = Array.from({ length: monthsBeforeSelected }, (_, offset) =>
      expensesByMonth.get(monthPrefixAt(firstMonthIndex + offset)) ?? 0,
    );
    return calculateBudgetCarryoverSatang(monthlyIncomeSatang, previousMonthlyExpenses);
  }, [transactions, year, month, monthlyIncomeSatang]);
  const limitTotal = (monthlyIncomeSatang ?? 0) + carryoverSatang;
  const remainingTotal = limitTotal - spentTotal;
  const over = remainingTotal < 0;
  // ponytail: cap ที่ 100 เพื่อไม่ให้แถบเกินความกว้าง -> ทำ marker "เกินงบ" แยกถ้าต้องการละเอียดกว่านี้
  const totalPct = limitTotal === 0 ? 0 : Math.min(100, Math.round((spentTotal / limitTotal) * 100));

  function moveMonth(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth() + 1);
  }

  function toggle(name: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  const reloadBudgets = () =>
    fetchBudgets()
      .then(setBudgets)
      .catch((error: unknown) => notifyLoadFailed('งบประมาณ', error));

  async function upsert(budget: Budget) {
    const version = budgets.find((item) => item.category === budget.category)?.version;
    try {
      const saved = await saveBudget(budget, version);
      setBudgets((current) => version === undefined
        ? [...current, saved]
        : current.map((item) => (item.category === saved.category ? saved : item)));
      notifySaved(version === undefined ? 'ตั้งงบแล้ว' : 'บันทึกงบแล้ว', saved.category);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void reloadBudgets();
      return false;
    }
  }

  async function remove(budget: Stored<Budget>) {
    try {
      await deleteBudget(budget);
      setBudgets((current) => current.filter((item) => item.category !== budget.category));
      notifySaved('ลบงบแล้ว', budget.category);
      setEditing(null);
    } catch (error: unknown) {
      notifySaveFailed(error);
      void reloadBudgets();
    }
  }

  async function addCategory(name: string) {
    try {
      const created = await createExpenseCategory(name);
      setCategories((current) => [...current, created]);
      notifySaved('เพิ่มหมวดแล้ว', created.name);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void fetchCategories()
        .then(setCategories)
        .catch((reason: unknown) => notifyLoadFailed('หมวดหมู่', reason));
      return false;
    }
  }

  const editingBudget = editing ? (budgets.find((b) => b.category === editing) ?? null) : null;
  // หมวดหลักของรายการที่กำลังแก้ (โชว์เป็น "อาหาร · กาแฟ" ในฟอร์ม) — ไม่มี = ตั้งงบที่หมวดหลักเอง
  const editingParent = editing
    ? (categories.find((cat) => cat.name === editing)?.parent ?? undefined)
    : undefined;

  // เพดาน/พื้นที่ของงบที่กำลังแก้:
  // - งบย่อย: ห้ามรวมกับพี่น้องแล้วเกินงบหลัก (จำกัดเฉพาะเมื่องบหลักถูกตั้งไว้)
  // - งบหลัก: ห้ามต่ำกว่าผลรวมงบย่อยที่มีอยู่
  const editingChildren = editing ? subCategoriesOf(editing, categories) : [];
  const editingMax =
    editing && editingParent
      ? (subBudgetCap(
          limitByCategory.get(editingParent),
          subCategoriesOf(editingParent, categories)
            .filter((child) => child.name !== editing)
            .map((child) => limitByCategory.get(child.name)),
        ) ?? undefined)
      : undefined;
  const editingMin =
    editing && editingChildren.length > 0 ? subBudgetsSum(editing, limitByCategory, categories) : undefined;

  if (loadError) {
    return <p role="alert" className="text-sm text-danger">โหลดข้อมูลวางแผนไม่สำเร็จ กรุณารีเฟรชเพื่อลองอีกครั้ง</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">วางแผนการเงิน</h1>
      {isLoading && <p role="status" className="text-sm text-muted">กำลังโหลดข้อมูล...</p>}

      <Link href="/investments" className="flex min-h-11 items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 font-medium">
        แผนลงทุน <span aria-hidden="true">›</span>
      </Link>

      <Card shadow="none" className={CARD}>
        <CardBody className="flex-row items-center p-1">
          <Button
            isIconOnly
            variant="light"
            aria-label="เดือนก่อนหน้า"
            className="size-11 shrink-0"
            onPress={() => moveMonth(-1)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Button>
          <span className="flex-1 text-center text-sm font-medium">
            {formatMonthYear(new Date(Date.UTC(year, month - 1, 1)))}
          </span>
          <Button
            isIconOnly
            variant="light"
            aria-label="เดือนถัดไป"
            className="size-11 shrink-0"
            onPress={() => moveMonth(1)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Button>
        </CardBody>
      </Card>

      <Card shadow="none" className={CARD}>
        <CardBody className="gap-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted">ใช้ไปเดือนนี้</span>
            <span className="text-sm tabular-nums">
              {isLoading ? 'กำลังโหลด...' : (
                <>
                  <span className={monthlyIncomeSatang !== null && over ? 'text-rose-600 dark:text-rose-400' : ''}>{formatTHB(spentTotal)}</span>
                  {monthlyIncomeSatang !== null && <span className="text-muted"> / {formatTHB(limitTotal)}</span>}
                </>
              )}
            </span>
          </div>
          {!isLoading && monthlyIncomeSatang === null ? (
            <Link href="/profile" className="text-xs text-muted underline underline-offset-2">
              ยังไม่ได้ตั้งรายรับต่อเดือน — ตั้งได้ในโปรไฟล์
            </Link>
          ) : !isLoading && (
            <>
              <span className="text-xs text-muted">
                รายรับต่อเดือน {formatTHB(monthlyIncomeSatang ?? 0)} · ยกมาสะสม {formatTHB(carryoverSatang)} (ใช้ร่วมทุกหมวด)
              </span>
              <Progress aria-label="สัดส่วนการใช้งบรวม" value={totalPct} color={over ? 'danger' : 'primary'} size="sm" />
              <span className="text-xs text-muted">
                {limitTotal === 0
                  ? 'ยังไม่ได้ตั้งงบ — แตะหมวดด้านล่างเพื่อตั้งงบ'
                  : over
                    ? `เกินงบ ${formatTHB(Math.abs(remainingTotal))}`
                    : `คงเหลืองบ ${formatTHB(remainingTotal)}`}
              </span>
            </>
          )}
        </CardBody>
      </Card>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-muted">งบตามหมวด</h2>
          <Button
            size="sm"
            variant="flat"
            className="min-h-11 shrink-0"
            isDisabled={isLoading}
            onPress={() => setIsAddingCategory(true)}
          >
            เพิ่มหมวด
          </Button>
        </div>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {expenseCategories.map((cat) => {
              const children = subCategoriesOf(cat.name, categories);
              const parentSpent = spentByCategory.get(cat.name) ?? 0;

              // หมวดที่ไม่มีหมวดย่อย -> ตั้งงบที่ตัวหมวดได้เลย
              if (children.length === 0) {
                return (
                  <BudgetRow
                    key={cat.id}
                    name={cat.name}
                    spent={parentSpent}
                    limit={limitByCategory.get(cat.name)}
                    onPress={() => setEditing(cat.name)}
                  />
                );
              }

              const parentLimit = parentLimitOf(cat.name, limitByCategory, categories);
              const parentOver = parentLimit !== undefined && parentSpent > parentLimit;
              const parentPct = parentLimit ? Math.min(100, Math.round((parentSpent / parentLimit) * 100)) : 0;
              const childrenSpent = children.reduce(
                (sum, child) => sum + (spentBySub.get(subKey(cat.name, child.name)) ?? 0),
                0,
              );
              // ยอดที่ยังไม่ระบุหมวดย่อย — นับเข้างบหมวดหลักเท่านั้น ไม่มีงบของตัวเอง
              const unassigned = parentSpent - childrenSpent;
              const isOpen = expanded.has(cat.name);

              return (
                <div key={cat.id}>
                  <button
                    type="button"
                    onClick={() => toggle(cat.name)}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'ย่อ' : 'ขยาย'}หมวดย่อยของ ${cat.name}`}
                    className="flex min-h-11 w-full flex-col gap-2 px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <span className="flex w-full items-center justify-between gap-3">
                      <span className="flex items-baseline gap-2">
                        <span className="text-sm">{cat.name}</span>
                        <span className="text-xs text-muted">{children.length} หมวดย่อย</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-xs tabular-nums">
                          <span className={parentOver ? 'text-rose-600 dark:text-rose-400' : ''}>
                            {formatTHB(parentSpent)}
                          </span>
                          <span className="text-muted">
                            {' / '}
                            {parentLimit === undefined ? '—' : formatTHB(parentLimit)}
                          </span>
                        </span>
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          aria-hidden="true"
                          className={`size-4 shrink-0 text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`}
                        >
                          <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </span>
                    {parentLimit !== undefined && (
                      <Progress
                        aria-label={`สัดส่วนงบ ${cat.name}`}
                        value={parentPct}
                        color={parentOver ? 'danger' : 'success'}
                        size="sm"
                      />
                    )}
                  </button>

                  {isOpen && (
                    <div className="bg-black/[0.02] dark:bg-white/[0.03]">
                      {/* งบหลักตั้งที่แถวนี้ — เป็นเพดานที่ผลรวมงบย่อยห้ามเกิน */}
                      <BudgetRow
                        emphasis
                        name="งบหลัก"
                        ariaLabel={`ตั้งหรือแก้งบหลักของ ${cat.name}`}
                        spent={parentSpent}
                        limit={limitByCategory.get(cat.name)}
                        onPress={() => setEditing(cat.name)}
                      />
                      {children.map((child) => (
                        <BudgetRow
                          key={child.id}
                          indent
                          name={child.name}
                          spent={spentBySub.get(subKey(cat.name, child.name)) ?? 0}
                          limit={limitByCategory.get(child.name)}
                          onPress={() => setEditing(child.name)}
                        />
                      ))}
                      {unassigned > 0 && (
                        <div className="flex min-h-11 items-center justify-between gap-3 py-3 pl-8 pr-4 text-xs text-muted">
                          <span>ไม่ระบุหมวดย่อย</span>
                          <span className="tabular-nums">{formatTHB(unassigned)}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </CardBody>
        </Card>
      </section>

      <BudgetSheet
        key={editing === null ? 'budget:closed' : `budget:open:${editing}`}
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        category={editing ?? ''}
        parent={editingParent}
        maxSatang={editingMax}
        minSatang={editingMin}
        initial={editingBudget}
        onSubmit={upsert}
        onDelete={editingBudget ? () => remove(editingBudget) : undefined}
      />
      <ExpenseCategorySheet
        key={isAddingCategory ? 'category:open' : 'category:closed'}
        isOpen={isAddingCategory}
        onClose={() => setIsAddingCategory(false)}
        onSubmit={addCategory}
        existingNames={categories.map((category) => category.name)}
      />
    </div>
  );
}
