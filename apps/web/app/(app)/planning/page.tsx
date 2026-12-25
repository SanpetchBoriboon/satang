'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Progress } from '@heroui/react';
import Link from 'next/link';
import {
  budgetPeriodForSchedule,
  formatTHB,
  parentBudgetLimit,
  subBudgetCap,
  summarizeBudgetPeriod,
} from '@expense-planner/shared';
import type { Budget, BudgetCycle, Category, Transaction } from '@expense-planner/shared';
import { addDays, formatPeriod, todayISO } from '@/lib/date';
import { subCategoriesOf } from '@/lib/finance';
import {
  createExpenseCategory, deleteBudget, fetchBudgetCycle, fetchBudgets, fetchCategories, fetchTransactions, saveBudget, type Stored,
} from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { BudgetSheet } from '@/components/budget-sheet';
import { ExpenseCategorySheet } from '@/components/expense-category-sheet';
import { displayName, t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

/** คีย์ยอดจ่ายของหมวดย่อยในรอบหนึ่ง (NUL กันชื่อชนกัน) */
const subKey = (category: string, subcategory: string) => `${category}\u0000${subcategory}`;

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

/** แถบสัดส่วนงบ พร้อมบอกว่าเหลือหรือเกินเท่าไร */
function BudgetUsage({ name, spent, limit }: { name: string; spent: number; limit: number }) {
  const isOver = spent > limit;
  const pct = limit ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
  return (
    <span className="flex w-full flex-col gap-1.5">
      <Progress aria-label={t(`สัดส่วนงบ ${name}`, `${name} budget usage`)} value={pct} color={isOver ? 'danger' : 'success'} size="sm" />
      <span className={`text-xs tabular-nums ${isOver ? 'text-rose-600 dark:text-rose-400' : 'text-muted'}`}>
        {isOver
          ? t(`เกินงบ ${formatTHB(spent - limit)}`, `${formatTHB(spent - limit)} over budget`)
          : t(`เหลือ ${formatTHB(limit - spent)}`, `${formatTHB(limit - spent)} left`)}
      </span>
    </span>
  );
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
  /** ไม่มี = ดูอย่างเดียว (รอบที่ไม่ใช่ปัจจุบัน) */
  onPress?: () => void;
}) {
  const isOver = limit !== undefined && spent > limit;
  const Row = onPress ? 'button' : 'div';
  return (
    <Row
      {...(onPress && {
        type: 'button' as const,
        onClick: onPress,
        'aria-label': ariaLabel ?? (limit === undefined ? t(`ตั้งงบ ${name}`, `Set budget for ${name}`) : t(`แก้งบ ${name}`, `Edit budget for ${name}`)),
      })}
      className={`flex min-h-14 w-full flex-col justify-center gap-2 py-3 text-left ${onPress ? 'hover:bg-black/5 dark:hover:bg-white/10' : ''} ${
        indent ? 'pl-8 pr-4' : 'px-4'
      }`}
    >
      <span className="flex w-full items-center justify-between gap-3">
        <span className={indent && !emphasis ? 'text-sm' : 'font-medium'}>{name}</span>
        <span className="flex items-center gap-1.5">
          {limit === undefined ? (
            // บอกตรง ๆ ว่ายังไม่มีงบและแตะเพื่อสร้าง
            <>
              {spent > 0 && <span className="text-sm tabular-nums">{formatTHB(spent)}</span>}
              <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">{onPress ? t('+ ตั้งงบ', '+ Set budget') : t('ไม่ได้ตั้งงบ', 'No budget')}</span>
            </>
          ) : (
            <span className="text-sm tabular-nums">
              <span className={isOver ? 'text-rose-600 dark:text-rose-400' : ''}>{formatTHB(spent)}</span>
              <span className="text-muted"> / {formatTHB(limit)}</span>
            </span>
          )}
          {onPress && (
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
          )}
        </span>
      </span>
      {limit !== undefined && <BudgetUsage name={name} spent={spent} limit={limit} />}
    </Row>
  );
}

export default function PlanningPage() {
  const today = todayISO();
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [cycle, setCycle] = useState<BudgetCycle | null>(null);
  /** งบของรอบที่โหลดมา — key '' = รอบปัจจุบัน ไม่งั้นเป็นวันเริ่มรอบ */
  const [loadedBudgets, setLoadedBudgets] = useState<{ key: string; items: Stored<Budget>[] }>();
  /** วันใดก็ได้ในรอบที่กำลังดู */
  const [anchor, setAnchor] = useState(today);
  /** ชื่อหมวดย่อย (หรือหมวดที่ไม่มีหมวดย่อย) ที่กำลังตั้งงบ — null = ปิดฟอร์ม */
  const [editing, setEditing] = useState<string | null>(null);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  /** ชื่อหมวดหลักที่กางหมวดย่อยออกอยู่ */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const period = budgetPeriodForSchedule(anchor, cycle);
  const { startDate, endDateExclusive } = period;
  // ยังไม่ตั้งวันเงินเดือนเข้า -> งบชุดเดียวใช้ทุกเดือน จึงแก้ได้จากทุกเดือน
  const isEditable = !cycle || startDate === budgetPeriodForSchedule(today, cycle).startDate;
  const budgetKey = isEditable ? '' : startDate;
  const budgetsReady = loadedBudgets?.key === budgetKey;
  const budgets = useMemo(() => (budgetsReady ? loadedBudgets.items : []), [budgetsReady, loadedBudgets]);
  const setBudgets = (update: (current: Stored<Budget>[]) => Stored<Budget>[]) =>
    setLoadedBudgets((current) => current && { ...current, items: update(current.items) });

  useEffect(() => {
    Promise.all([fetchCategories(), fetchTransactions(), fetchBudgetCycle()])
      .then(([loadedCategories, loadedTransactions, loadedCycle]) => {
        setCategories(loadedCategories);
        setTransactions(loadedTransactions);
        setCycle(loadedCycle);
      })
      .catch((error: unknown) => {
        setLoadError(true);
        notifyLoadFailed(t('ข้อมูลวางแผน', 'planning data'), error);
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (isLoading) return;
    let stale = false;
    fetchBudgets(budgetKey || undefined)
      .then((items) => {
        if (!stale) setLoadedBudgets({ key: budgetKey, items });
      })
      .catch((error: unknown) => {
        if (stale) return;
        setLoadError(true);
        notifyLoadFailed(t('งบประมาณ', 'budgets'), error);
      });
    return () => {
      stale = true;
    };
  }, [isLoading, budgetKey]);

  const expenseCategories = useMemo(
    () => categories.filter((cat) => cat.kind === 'expense' && !cat.parent),
    [categories],
  );

  // ยอดจ่ายจริงในรอบที่เลือก แยกสองชั้น: รวมต่อหมวดหลัก และแยกตามหมวดย่อย
  const { spentByCategory, spentBySub } = useMemo(() => {
    const byCategory = new Map<string, number>();
    const bySub = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.amountSatang >= 0 || tx.date < startDate || tx.date >= endDateExclusive) continue;
      const amount = Math.abs(tx.amountSatang);
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + amount);
      if (tx.subcategory) {
        const key = subKey(tx.category, tx.subcategory);
        bySub.set(key, (bySub.get(key) ?? 0) + amount);
      }
    }
    return { spentByCategory: byCategory, spentBySub: bySub };
  }, [transactions, startDate, endDateExclusive]);

  const limitByCategory = useMemo(() => new Map(budgets.map((b) => [b.category, b.limitSatang])), [budgets]);

  const summary = useMemo(
    () => summarizeBudgetPeriod(transactions, startDate, endDateExclusive, today),
    [transactions, startDate, endDateExclusive, today],
  );
  const { incomeSatang, carryoverSatang, expensesSatang: spentTotal, remainingSatang: remainingTotal } = summary;
  const limitTotal = incomeSatang + carryoverSatang;
  const over = remainingTotal < 0;
  // ponytail: cap ที่ 100 เพื่อไม่ให้แถบเกินความกว้าง -> ทำ marker "เกินงบ" แยกถ้าต้องการละเอียดกว่านี้
  const totalPct = limitTotal > 0 ? Math.min(100, Math.round((spentTotal / limitTotal) * 100)) : spentTotal > 0 ? 100 : 0;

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
      .then((items) => setBudgets(() => items))
      .catch((error: unknown) => notifyLoadFailed(t('งบประมาณ', 'budgets'), error));

  async function upsert(budget: Budget) {
    const version = budgets.find((item) => item.category === budget.category)?.version;
    try {
      const saved = await saveBudget(budget, version);
      setBudgets((current) => version === undefined
        ? [...current, saved]
        : current.map((item) => (item.category === saved.category ? saved : item)));
      notifySaved(version === undefined ? t('ตั้งงบแล้ว', 'Budget set') : t('บันทึกงบแล้ว', 'Budget saved'), displayName(saved.category));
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
      notifySaved(t('ลบงบแล้ว', 'Budget deleted'), displayName(budget.category));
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
      notifySaved(t('เพิ่มหมวดแล้ว', 'Category added'), displayName(created.name));
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void fetchCategories()
        .then(setCategories)
        .catch((reason: unknown) => notifyLoadFailed(t('หมวดหมู่', 'categories'), reason));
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

  const hasBudget = (cat: Category) => parentLimitOf(cat.name, limitByCategory, categories) !== undefined;
  const categoryGroups = [
    { title: t('ตั้งงบแล้ว', 'With a budget'), items: expenseCategories.filter(hasBudget) },
    { title: t('ยังไม่ได้ตั้งงบ', 'No budget yet'), items: expenseCategories.filter((cat) => !hasBudget(cat)) },
  ];

  if (loadError) {
    return <p role="alert" className="text-sm text-danger">{t('โหลดข้อมูลวางแผนไม่สำเร็จ กรุณารีเฟรชเพื่อลองอีกครั้ง', 'Could not load planning data. Refresh to try again.')}</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('วางแผนการเงิน', 'Money planning')}</h1>
        <Button as={Link} href="/investments" variant="bordered" radius="full" className="min-h-11 border border-border bg-surface px-6 font-medium">
          {t('แผนลงทุน', 'Investment plans')} <span aria-hidden="true">›</span>
        </Button>
      </header>

      <Card shadow="none" className={CARD}>
        <CardBody className="flex-row items-center border-b border-border p-1 lg:px-3">
          <Button
            isIconOnly
            variant="light"
            aria-label={t('รอบก่อนหน้า', 'Previous period')}
            className="size-11 shrink-0"
            isDisabled={isLoading}
            onPress={() => setAnchor(addDays(startDate, -1))}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Button>
          <span className="flex-1 text-center font-medium" aria-live="polite">
            {formatPeriod(period)}
          </span>
          <Button
            isIconOnly
            variant="light"
            aria-label={t('รอบถัดไป', 'Next period')}
            className="size-11 shrink-0"
            isDisabled={isLoading}
            onPress={() => setAnchor(endDateExclusive)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Button>
        </CardBody>
        <CardBody className="gap-5 p-4 lg:p-6">
          {isLoading ? (
            <p role="status" className="text-sm text-muted">{t('กำลังโหลดข้อมูล...', 'Loading data...')}</p>
          ) : (
            <>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-sm text-muted">{over ? t('ใช้เกินเงินที่มี', 'Over available money') : t('คงเหลือรอบนี้', 'Left this period')}</p>
                  <p className={`text-3xl font-semibold tabular-nums lg:text-4xl ${over ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                    {formatTHB(Math.abs(remainingTotal))}
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-2 sm:gap-8 lg:text-right">
                  {([
                    [t('รายรับ', 'Income'), incomeSatang],
                    [t('ยกมา', 'Carried over'), carryoverSatang],
                    [t('ใช้ไป', 'Spent'), spentTotal],
                  ] as const).map(([label, amount]) => (
                    <div key={label}>
                      <dt className="text-sm text-muted">{label}</dt>
                      <dd className="text-sm font-medium tabular-nums sm:text-base">{formatTHB(amount)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <Progress aria-label={t('สัดส่วนการใช้เงินรวม', 'Total spending usage')} value={totalPct} color={over ? 'danger' : 'primary'} size="md" />
              {limitTotal === 0 && !over && (
                <p className="text-sm text-muted">{t('ยังไม่มีรายรับในรอบนี้ — บันทึกรายรับเพื่อเริ่มวางแผน', 'No income this period. Add income to start planning.')}</p>
              )}
              {!cycle && (
                <Link href="/profile" className="flex min-h-11 items-center text-sm text-muted underline underline-offset-2">
                  {t('ตอนนี้นับตามเดือนปฏิทิน — ตั้งวันเงินเดือนเข้าได้ในโปรไฟล์', 'Using calendar months. Set your payday in Profile.')}
                </Link>
              )}
            </>
          )}
        </CardBody>
      </Card>

      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{t('งบตามหมวด', 'Category budgets')}</h2>
          <Button
            color="primary"
            radius="full"
            className="min-h-11 shrink-0 px-6 font-medium"
            isDisabled={isLoading}
            onPress={() => setIsAddingCategory(true)}
          >
            + {t('เพิ่มหมวด', 'Add category')}
          </Button>
        </div>
        {!isLoading && !isEditable && (
          <p className="text-xs text-muted">{t('แก้ไขได้เฉพาะรอบปัจจุบัน', 'Only the current period can be edited')}</p>
        )}
        {!budgetsReady && (
          <p role="status" className="text-sm text-muted">{t('กำลังโหลดงบ...', 'Loading budgets...')}</p>
        )}
        {budgetsReady && categoryGroups.map(({ title, items }) => items.length > 0 && (
          <div key={title} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-muted">{title} · {items.length}</h3>
            <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-4">
            {items.map((cat) => {
              const children = subCategoriesOf(cat.name, categories);
              const parentSpent = spentByCategory.get(cat.name) ?? 0;

              // หมวดที่ไม่มีหมวดย่อย -> ตั้งงบที่ตัวหมวดได้เลย
              if (children.length === 0) {
                return (
                  <div key={cat.id} className={`overflow-hidden ${CARD}`}>
                    <BudgetRow
                      name={displayName(cat.name)}
                      spent={parentSpent}
                      limit={limitByCategory.get(cat.name)}
                      onPress={isEditable ? () => setEditing(cat.name) : undefined}
                    />
                  </div>
                );
              }

              const parentLimit = parentLimitOf(cat.name, limitByCategory, categories);
              const parentOver = parentLimit !== undefined && parentSpent > parentLimit;
              const childrenSpent = children.reduce(
                (sum, child) => sum + (spentBySub.get(subKey(cat.name, child.name)) ?? 0),
                0,
              );
              // ยอดที่ยังไม่ระบุหมวดย่อย — นับเข้างบหมวดหลักเท่านั้น ไม่มีงบของตัวเอง
              const unassigned = parentSpent - childrenSpent;
              const isOpen = expanded.has(cat.name);

              return (
                <div key={cat.id} className={`overflow-hidden ${CARD}`}>
                  <button
                    type="button"
                    onClick={() => toggle(cat.name)}
                    aria-expanded={isOpen}
                    aria-label={isOpen
                      ? t(`ย่อหมวดย่อยของ ${cat.name}`, `Collapse ${displayName(cat.name)} subcategories`)
                      : t(`ขยายหมวดย่อยของ ${cat.name}`, `Expand ${displayName(cat.name)} subcategories`)}
                    className="flex min-h-14 w-full flex-col justify-center gap-2 px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <span className="flex w-full items-center justify-between gap-3">
                      <span className="flex items-baseline gap-2">
                        <span className="font-medium">{displayName(cat.name)}</span>
                        <span className="text-xs text-muted">{t(`${children.length} หมวดย่อย`, `${children.length} sub`)}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-sm tabular-nums">
                          <span className={parentOver ? 'text-rose-600 dark:text-rose-400' : ''}>
                            {formatTHB(parentSpent)}
                          </span>
                          {parentLimit !== undefined && <span className="text-muted"> / {formatTHB(parentLimit)}</span>}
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
                    {parentLimit !== undefined && <BudgetUsage name={displayName(cat.name)} spent={parentSpent} limit={parentLimit} />}
                  </button>

                  {isOpen && (
                    <div className="divide-y divide-border border-t border-border bg-black/[0.02] dark:bg-white/[0.03]">
                      {/* งบหลักตั้งที่แถวนี้ — เป็นเพดานที่ผลรวมงบย่อยห้ามเกิน */}
                      <BudgetRow
                        emphasis
                        name={t('งบหลัก', 'Main budget')}
                        ariaLabel={t(`ตั้งหรือแก้งบหลักของ ${cat.name}`, `Set or edit main budget for ${displayName(cat.name)}`)}
                        spent={parentSpent}
                        limit={limitByCategory.get(cat.name)}
                        onPress={isEditable ? () => setEditing(cat.name) : undefined}
                      />
                      {children.map((child) => (
                        <BudgetRow
                          key={child.id}
                          indent
                          name={displayName(child.name)}
                          spent={spentBySub.get(subKey(cat.name, child.name)) ?? 0}
                          limit={limitByCategory.get(child.name)}
                          onPress={isEditable ? () => setEditing(child.name) : undefined}
                        />
                      ))}
                      {unassigned > 0 && (
                        <div className="flex min-h-11 items-center justify-between gap-3 py-3 pl-8 pr-4 text-xs text-muted">
                          <span>{t('ไม่ระบุหมวดย่อย', 'No subcategory')}</span>
                          <span className="tabular-nums">{formatTHB(unassigned)}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        ))}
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
