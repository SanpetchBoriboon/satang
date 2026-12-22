import { Card, CardBody } from '@heroui/react';
import { BackLink } from '@/components/back-link';
import { CATEGORIES, subCategoriesOf, type Category } from '@/mock/finance';
import { SEED_TRANSACTIONS } from '@/mock/transactions';

const CARD = 'border border-border bg-surface';

/** หมวดหลัก: นับทุกรายการที่หมวดเป็นชื่อนี้ (รวมรายการที่ระบุหมวดย่อยแล้ว) */
const countFor = (name: string) => SEED_TRANSACTIONS.filter((tx) => tx.category === name).length;
/** หมวดย่อย: นับเฉพาะรายการที่ระบุหมวดย่อยตรงกัน */
const countSub = (parent: string, name: string) =>
  SEED_TRANSACTIONS.filter((tx) => tx.category === parent && tx.subcategory === name).length;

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

function CategoryList({ title, items }: { title: string; items: Category[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {items.map((cat) => (
            <div key={cat.id}>
              <Row cat={cat} count={countFor(cat.name)} />
              {subCategoriesOf(cat.name).map((sub) => (
                <Row key={sub.id} cat={sub} count={countSub(cat.name, sub.name)} indent />
              ))}
            </div>
          ))}
        </CardBody>
      </Card>
    </section>
  );
}

export default function CategoriesPage() {
  const expense = CATEGORIES.filter((cat) => cat.kind === 'expense' && !cat.parent);
  const income = CATEGORIES.filter((cat) => cat.kind === 'income' && !cat.parent);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label="โปรไฟล์" />
      <h1 className="text-2xl font-semibold">หมวดหมู่</h1>
      <CategoryList title="รายจ่าย" items={expense} />
      <CategoryList title="รายรับ" items={income} />
    </div>
  );
}
