'use client';

import { useEffect, useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import { SYSTEM_CATEGORY_NAMES, type Category } from '@expense-planner/shared';
import { FinanceManagementBackLink } from '@/components/back-link';
import { CategoryEditSheet, CategorySheet } from '@/components/category-sheet';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { createCategory, deleteCategory, fetchCategoryRows, renameCategory, type Stored } from '@/lib/finance-api';
import { displayName, t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

function Row({ cat, indent, subCount = 0 }: { cat: Category; indent?: boolean; subCount?: number }) {
  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 py-3 pr-14 ${indent ? 'pl-9' : 'pl-4'}`}>
      <span className="flex items-center gap-3">
        <span
          className={`size-2.5 shrink-0 rounded-full ${cat.kind === 'income' ? 'bg-emerald-500' : 'bg-rose-500'} ${
            indent ? 'opacity-60' : ''
          }`}
        />
        <span className={`text-sm ${indent ? 'text-muted' : ''}`}>{displayName(cat.name)}</span>
      </span>
      <span className="flex items-center gap-2 text-right text-xs text-muted">
        {subCount > 0 && t(`${subCount} หมวดย่อย`, `${subCount} ${subCount === 1 ? 'subcategory' : 'subcategories'}`)}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
          className={`size-4 transition-transform group-open:rotate-180 ${subCount > 0 ? '' : 'invisible'}`}
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}

/** วางนอก <summary> เพื่อไม่ให้ปุ่มซ้อนอยู่ในตัวพับ; หมวดของระบบไม่มีปุ่ม */
function EditButton({ cat, onEdit }: { cat: Stored<Category>; onEdit: (cat: Stored<Category>) => void }) {
  if (SYSTEM_CATEGORY_NAMES.includes(cat.name)) return null;
  return (
    <Button
      isIconOnly
      variant="light"
      className="absolute right-1 top-0 size-11 min-w-11 text-muted"
      aria-label={t(`แก้ไขหรือลบ ${displayName(cat.name)}`, `Edit or delete ${displayName(cat.name)}`)}
      onPress={() => onEdit(cat)}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-4">
        <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Button>
  );
}

function CategoryList({
  title,
  categories,
  kind,
  onEdit,
}: {
  title: string;
  categories: Stored<Category>[];
  kind: Category['kind'];
  onEdit: (cat: Stored<Category>) => void;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {categories.filter((cat) => cat.kind === kind && !cat.parent).map((cat) => {
            const subs = categories.filter((sub) => sub.parent === cat.name);
            return (
              <div key={cat.id} className="relative">
                {subs.length === 0 ? (
                  <Row cat={cat} />
                ) : (
                  <details className="group">
                    <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                      <Row cat={cat} subCount={subs.length} />
                    </summary>
                    {subs.map((sub) => (
                      <div key={sub.id} className="relative">
                        <Row cat={sub} indent />
                        <EditButton cat={sub} onEdit={onEdit} />
                      </div>
                    ))}
                  </details>
                )}
                <EditButton cat={cat} onEdit={onEdit} />
              </div>
            );
          })}
        </CardBody>
      </Card>
    </section>
  );
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Stored<Category>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<Stored<Category> | null>(null);

  const loadCategories = () =>
    fetchCategoryRows()
      .then(setCategories)
      .catch((error: unknown) => notifyLoadFailed(t('หมวดหมู่', 'categories'), error));

  /** โหลดใหม่ทั้งหมดเสมอ: เปลี่ยนชื่อ/ลบกระทบหมวดย่อยด้วย */
  async function save(action: () => Promise<unknown>, message: string, name: string) {
    try {
      await action();
      notifySaved(message, displayName(name));
      await loadCategories();
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void loadCategories();
      return false;
    }
  }

  useEffect(() => {
    loadCategories().finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <FinanceManagementBackLink />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('หมวดหมู่', 'Categories')}</h1>
        <Button color="primary" radius="full" className="min-h-11 px-6 font-medium" isDisabled={isLoading} onPress={() => setIsAdding(true)}>
          + {t('เพิ่มหมวด', 'Add category')}
        </Button>
      </header>
      {isLoading && <p role="status" className="text-sm text-muted">{t('กำลังโหลดหมวดหมู่...', 'Loading categories...')}</p>}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
        <CategoryList title={t('รายจ่าย', 'Expenses')} categories={categories} kind="expense" onEdit={setEditing} />
        <CategoryList title={t('รายรับ', 'Income')} categories={categories} kind="income" onEdit={setEditing} />
      </div>
      <p className="text-xs text-muted">
        {t('หมวดที่ไม่มีปุ่มแก้ไขเป็นหมวดที่ระบบใช้งาน', 'Categories without an edit button are used by the app')}
      </p>
      <CategorySheet
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        onSubmit={(name, kind, parent) => save(() => createCategory(name, kind, parent), t('เพิ่มหมวดแล้ว', 'Category added'), name)}
        categories={categories}
      />
      {editing && (
        <CategoryEditSheet
          key={editing.id}
          category={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onRename={(name) => save(() => renameCategory(editing, name), t('บันทึกแล้ว', 'Saved'), name)}
          onDelete={() => save(() => deleteCategory(editing), t('ลบหมวดแล้ว', 'Category deleted'), editing.name)}
        />
      )}
    </div>
  );
}
