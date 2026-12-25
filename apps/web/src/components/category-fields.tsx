'use client';

import { useEffect, useState } from 'react';
import { Select, SelectItem } from '@heroui/react';
import type { Category } from '@expense-planner/shared';
import { fetchCategories } from '@/lib/finance-api';
import { MODAL_SELECT_POPOVER } from '@/lib/select';
import { notifyLoadFailed } from '@/lib/toast';
import { displayName, t } from '@/i18n';
import { messages } from '@/i18n/messages';

/** ตัวเลือก "ไม่ระบุหมวดย่อย" — ตั้งใจไม่ให้ชนกับชื่อหมวดย่อย */
const NO_SUB = 'ไม่ระบุ';

/** หมวดรายจ่ายสำหรับฟอร์ม โหลดใหม่ทุกครั้งที่เปิด */
export function useExpenseCategories(isOpen: boolean) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setStatus('loading');
    fetchCategories()
      .then((loaded) => {
        if (!active) return;
        setCategories(loaded.filter((item) => item.kind === 'expense'));
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus('error');
        notifyLoadFailed(messages.transaction.category, error);
      });
    return () => { active = false; };
  }, [isOpen]);

  return { categories, status };
}

interface Props extends ReturnType<typeof useExpenseCategories> {
  category: string;
  subcategory?: string;
  submitted: boolean;
  onChange: (category: string, subcategory?: string) => void;
}

/** หมวดหมู่ + หมวดย่อยในฟอร์ม Modal — รายจ่ายตอนชำระจะตัดงบตามที่เลือกไว้ */
export function CategoryFields({ categories, status, category, subcategory, submitted, onChange }: Props) {
  const parents = categories.filter((item) => !item.parent).map((item) => item.name);
  // ค่าที่บันทึกไว้แล้วแต่ไม่อยู่ในรายการ ยังต้องแสดงได้
  if (category && !parents.includes(category)) parents.unshift(category);
  const subs = categories.filter((item) => item.parent === category).map((item) => item.name);

  return (
    <>
      <Select
        popoverProps={MODAL_SELECT_POPOVER}
        label={messages.transaction.category}
        isRequired
        isDisabled={status !== 'ready' || parents.length === 0}
        isInvalid={submitted && !category}
        errorMessage={submitted && !category ? t('เลือกหมวดหมู่', 'Choose a category') : undefined}
        description={status === 'loading' ? messages.transaction.loadingCategories : undefined}
        selectedKeys={status === 'ready' && category ? [category] : []}
        onSelectionChange={(keys) => {
          const next = String(Array.from(keys)[0] ?? '');
          if (next !== category) onChange(next);
        }}
      >
        {parents.map((item) => (
          <SelectItem key={item} textValue={displayName(item)}>{displayName(item)}</SelectItem>
        ))}
      </Select>
      {status === 'error' && <p role="alert" className="text-sm text-danger">{t('โหลดหมวดหมู่ไม่สำเร็จ กรุณาปิดและเปิดฟอร์มอีกครั้ง', 'Could not load categories. Close and reopen the form')}</p>}
      {status === 'ready' && parents.length === 0 && (
        <p role="alert" className="text-sm text-danger">{messages.transaction.noCategories}</p>
      )}

      {subs.length > 0 && (
        <Select
          popoverProps={MODAL_SELECT_POPOVER}
          label={messages.transaction.subcategory}
          selectedKeys={[subcategory ?? NO_SUB]}
          onSelectionChange={(keys) => {
            const next = String(Array.from(keys)[0] ?? NO_SUB);
            onChange(category, next === NO_SUB ? undefined : next);
          }}
        >
          {[NO_SUB, ...subs].map((item) => {
            const label = item === NO_SUB ? messages.transaction.noSubcategory : displayName(item);
            return <SelectItem key={item} textValue={label}>{label}</SelectItem>;
          })}
        </Select>
      )}
    </>
  );
}
