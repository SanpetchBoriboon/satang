'use client';

import { useEffect, useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import type { Category, Transaction } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { ExpenseCategorySheet } from '@/components/expense-category-sheet';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { subCategoriesOf } from '@/lib/finance';
import { createExpenseCategory, fetchCategories, fetchTransactions } from '@/lib/finance-api';
import { displayName, t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

function Row({ cat, count, indent, expandable }: { cat: Category; count: number; indent?: boolean; expandable?: boolean }) {
  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 py-3 pr-4 ${indent ? 'pl-9' : 'pl-4'}`}>
      <span className="flex items-center gap-3">
        <span
          className={`size-2.5 rounded-full ${cat.kind === 'income' ? 'bg-emerald-500' : 'bg-rose-500'} ${
            indent ? 'opacity-60' : ''
          }`}
        />
        <span className={`text-sm ${indent ? 'text-muted' : ''}`}>{displayName(cat.name)}</span>
      </span>
      <span className="flex items-center gap-2 text-xs text-muted">
        {t(`${count} รายการ`, `${count} ${count === 1 ? 'item' : 'items'}`)}
        {/* แถวที่ไม่มีหมวดย่อยเว้นที่ไว้เท่าลูกศร ให้จำนวนรายการตรงแนวกัน */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
          className={`size-4 transition-transform group-open:rotate-180 ${expandable ? '' : 'invisible'}`}
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}

function CategoryList({
  title,
  categories,
  kind,
  transactions,
}: {
  title: string;
  categories: Category[];
  kind: Category['kind'];
  transactions: Transaction[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {categories.filter((cat) => cat.kind === kind && !cat.parent).map((cat) => {
            const subs = subCategoriesOf(cat.name, categories);
            const count = transactions.filter((tx) => tx.category === cat.name).length;
            if (subs.length === 0) return <Row key={cat.id} cat={cat} count={count} />;
            return (
              <details key={cat.id} className="group">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <Row cat={cat} count={count} expandable />
                </summary>
                {subs.map((sub) => (
                  <Row
                    key={sub.id}
                    cat={sub}
                    count={
                      transactions.filter((tx) => tx.category === cat.name && tx.subcategory === sub.name).length
                    }
                    indent
                  />
                ))}
              </details>
            );
          })}
        </CardBody>
      </Card>
    </section>
  );
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);

  async function addCategory(name: string, parent?: string) {
    try {
      const created = await createExpenseCategory(name, parent);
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

  useEffect(() => {
    Promise.all([
      fetchCategories()
        .then(setCategories)
        .catch((error: unknown) => notifyLoadFailed(t('หมวดหมู่', 'categories'), error)),
      fetchTransactions()
        .then(setTransactions)
        .catch((error: unknown) => notifyLoadFailed(t('รายการ', 'transactions'), error)),
    ]).finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label={t('โปรไฟล์', 'Profile')} />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('หมวดหมู่', 'Categories')}</h1>
        <Button color="primary" radius="full" className="min-h-11 px-6 font-medium" isDisabled={isLoading} onPress={() => setIsAdding(true)}>
          + {t('เพิ่มหมวด', 'Add category')}
        </Button>
      </header>
      {isLoading && <p role="status" className="text-sm text-muted">{t('กำลังโหลดหมวดหมู่...', 'Loading categories...')}</p>}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
        <CategoryList title={t('รายจ่าย', 'Expenses')} categories={categories} kind="expense" transactions={transactions} />
        <CategoryList title={t('รายรับ', 'Income')} categories={categories} kind="income" transactions={transactions} />
      </div>
      <ExpenseCategorySheet
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        onSubmit={addCategory}
        existingNames={categories.map((category) => category.name)}
        parents={categories.filter((cat) => cat.kind === 'expense' && !cat.parent).map((cat) => cat.name)}
      />
    </div>
  );
}
