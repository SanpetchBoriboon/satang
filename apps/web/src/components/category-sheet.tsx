'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Radio, RadioGroup, Select, SelectItem } from '@heroui/react';
import type { Category } from '@expense-planner/shared';
import { displayName, t } from '@/i18n';
import { messages } from '@/i18n/messages';
import { MODAL_SELECT_POPOVER } from '@/lib/select';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (name: string, kind: Category['kind'], parent?: string) => Promise<boolean>;
  categories: Category[];
}

const normalizeName = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

export function CategorySheet({ isOpen, onClose, onSubmit, categories }: Props) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Category['kind']>('expense');
  const [parent, setParent] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  /** หมวดหลักของประเภทที่เลือก — เลือกไว้ = เพิ่มเป็นหมวดย่อย */
  const parents = categories.filter((cat) => cat.kind === kind && !cat.parent).map((cat) => cat.name);
  const trimmedName = name.trim();
  const nameError = !trimmedName
    ? t('กรอกชื่อหมวด', 'Enter a category name')
    : categories.some((existing) => normalizeName(existing.name) === normalizeName(trimmedName))
      ? t('มีหมวดชื่อนี้แล้ว', 'This category already exists')
      : undefined;

  function close() {
    setName('');
    setKind('expense');
    setParent('');
    setSubmitted(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (nameError || saving) return;
    setSaving(true);
    const saved = await onSubmit(trimmedName, kind, parent || undefined);
    setSaving(false);
    if (saved) close();
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('เพิ่มหมวด', 'Add category')}
            <span className="text-sm font-normal text-muted">{t('หมวดใหม่จะเลือกใช้ตอนบันทึกรายการได้', 'You can choose it when adding a transaction')}</span>
          </ModalHeader>
          <ModalBody>
            <RadioGroup
              label={messages.transaction.type}
              orientation="horizontal"
              value={kind}
              onValueChange={(value) => {
                setKind(value as Category['kind']);
                setParent('');
              }}
            >
              <Radio value="expense">{messages.transaction.expense}</Radio>
              <Radio value="income">{messages.transaction.income}</Radio>
            </RadioGroup>
            <Input
              label={t('ชื่อหมวด', 'Category name')}
              isRequired
              autoFocus
              maxLength={60}
              value={name}
              onValueChange={setName}
              isInvalid={submitted && Boolean(nameError)}
              errorMessage={submitted ? nameError : undefined}
            />
            <Select
              popoverProps={MODAL_SELECT_POPOVER}
              label={t('หมวดหลัก (ไม่บังคับ)', 'Parent category (optional)')}
              description={t('เลือกเมื่อต้องการเพิ่มเป็นหมวดย่อย', 'Choose one to add a subcategory')}
              selectedKeys={parent ? [parent] : []}
              onSelectionChange={(keys) => setParent(String(Array.from(keys)[0] ?? ''))}
            >
              {parents.map((item) => (
                <SelectItem key={item} textValue={displayName(item)}>{displayName(item)}</SelectItem>
              ))}
            </Select>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={close}>
              {t('ยกเลิก', 'Cancel')}
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              {t('เพิ่มหมวด', 'Add category')}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
