'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody } from '@heroui/react';
import type { Transaction } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { notifyLoadFailed } from '@/lib/toast';
import { loadCategories, subCategoriesOf, type Category } from '@/local/finance';
import { loadTransactions } from '@/local/transactions';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

function Row({ cat, count, indent }: { cat: Category; count: number; indent?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-3 pr-4 ${indent ? 'pl-9' : 'pl-4'}`}>
      <span className="flex items-center gap-3">
        <span
          className={`size-2.5 rounded-full ${cat.kind === 'income' ? 'bg-emerald-500' : 'bg-rose-500'} ${
            indent ? 'opacity-60' : ''
          }`}
        />
        <span className={`text-sm ${indent ? 'text-muted' : ''}`}>{cat.name}</span>
      </span>
      <span className="text-xs text-muted">{count} รายการ</span>
    </div>
  );
}

function CategoryList({
  title,
  items,
  transactions,
}: {
  title: string;
  items: Category[];
  transactions: Transaction[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {items.map((cat) => (
            <div key={cat.id}>
              <Row cat={cat} count={transactions.filter((tx) => tx.category === cat.name).length} />
              {subCategoriesOf(cat.name, items).map((sub) => (
                <Row
                  key={sub.id}
                  cat={sub}
                  count={
                    transactions.filter((tx) => tx.category === cat.name && tx.subcategory === sub.name).length
                  }
                  indent
                />
              ))}
            </div>
          ))}
        </CardBody>
      </Card>
    </section>
  );
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const expense = categories.filter((cat) => cat.kind === 'expense' && !cat.parent);
  const income = categories.filter((cat) => cat.kind === 'income' && !cat.parent);

  useEffect(() => {
    Promise.all([
      loadCategories()
        .then(setCategories)
        .catch((error: unknown) => notifyLoadFailed('หมวดหมู่', error)),
      loadTransactions()
        .then(setTransactions)
        .catch((error: unknown) => notifyLoadFailed('รายการ', error)),
    ]).finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label="โปรไฟล์" />
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">หมวดหมู่</h1>
      {isLoading && <p role="status" className="text-sm text-muted">กำลังโหลดหมวดหมู่...</p>}
      <CategoryList title="รายจ่าย" items={expense} transactions={transactions} />
      <CategoryList title="รายรับ" items={income} transactions={transactions} />
    </div>
  );
}
