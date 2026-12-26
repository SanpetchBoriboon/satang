'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem } from '@heroui/react';
import { displayName, t } from '@/i18n';
import { MODAL_SELECT_POPOVER } from '@/lib/select';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (name: string, parent?: string) => Promise<boolean>;
  existingNames: string[];
  /** หมวดรายจ่ายหลัก — เลือกไว้ = เพิ่มเป็นหมวดย่อย */
  parents: string[];
}

const normalizeName = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

export function ExpenseCategorySheet({ isOpen, onClose, onSubmit, existingNames, parents }: Props) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const trimmedName = name.trim();
  const nameError = !trimmedName
    ? t('กรอกชื่อหมวด', 'Enter a category name')
    : existingNames.some((existing) => normalizeName(existing) === normalizeName(trimmedName))
      ? t('มีหมวดชื่อนี้แล้ว', 'This category already exists')
      : undefined;

  function close() {
    setName('');
    setParent('');
    setSubmitted(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (nameError || saving) return;
    setSaving(true);
    const saved = await onSubmit(trimmedName, parent || undefined);
    setSaving(false);
    if (saved) close();
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="flex-col gap-1 text-lg">
            {t('เพิ่มหมวดรายจ่าย', 'Add expense category')}
            <span className="text-sm font-normal text-muted">{t('หมวดใหม่จะปรากฏใน Planning และเลือกใช้กับรายการรายจ่ายได้', 'It will appear in Planning and can be used for expenses')}</span>
          </ModalHeader>
          <ModalBody>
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
