import { Card, CardBody } from '@heroui/react';
import { BackLink } from '@/components/back-link';
import { CATEGORIES, type Category } from '@/mock/finance';
import { SEED_TRANSACTIONS } from '@/mock/transactions';

const CARD = 'border border-border bg-surface';

const countFor = (name: string) => SEED_TRANSACTIONS.filter((tx) => tx.category === name).length;

function CategoryList({ title, items }: { title: string; items: Category[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {items.map((cat) => (
            <div key={cat.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-3">
                <span
                  className={`size-2.5 rounded-full ${
                    cat.kind === 'income' ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                <span className="text-sm">{cat.name}</span>
              </span>
              <span className="text-xs text-muted">
                {countFor(cat.name)} รายการ
              </span>
            </div>
          ))}
        </CardBody>
      </Card>
    </section>
  );
}

export default function CategoriesPage() {
  const expense = CATEGORIES.filter((cat) => cat.kind === 'expense');
  const income = CATEGORIES.filter((cat) => cat.kind === 'income');

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label="โปรไฟล์" />
      <h1 className="text-2xl font-semibold">หมวดหมู่</h1>
      <CategoryList title="รายจ่าย" items={expense} />
      <CategoryList title="รายรับ" items={income} />
    </div>
  );
}
