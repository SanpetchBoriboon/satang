'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Radio, RadioGroup, Select, SelectItem } from '@heroui/react';
import { FALLBACK_CATEGORY, type Category } from '@expense-planner/shared';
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

function validateName(name: string, categories: Category[], ownId?: string) {
  if (!name.trim()) return t('กรอกชื่อหมวด', 'Enter a category name');
  return categories.some((existing) => existing.id !== ownId && normalizeName(existing.name) === normalizeName(name))
    ? t('มีหมวดชื่อนี้แล้ว', 'This category already exists')
    : undefined;
}

interface EditProps {
  category: Category;
  categories: Category[];
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}

export function CategoryEditSheet({ category, categories, onClose, onRename, onDelete }: EditProps) {
  const [name, setName] = useState(category.name);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const nameError = validateName(name, categories, category.id);
  const subCount = categories.filter((cat) => cat.parent === category.name).length;
  const fallback = displayName(FALLBACK_CATEGORY[category.kind]);

  async function run(action: () => Promise<boolean>) {
    setSaving(true);
    const done = await action();
    setSaving(false);
    if (done) onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!nameError && !saving) void run(() => onRename(name.trim()));
  }

  return (
    <Modal isOpen onOpenChange={(open) => !open && !saving && onClose()} size="lg">
      <ModalContent>
        {/* ขั้นยืนยันลบ: แทนที่ฟอร์มเพื่อไม่ให้ซ้อน Modal */}
        {confirming ? (
          <>
            <ModalHeader className="flex-col gap-1 text-lg">
              {t('ลบหมวดนี้?', 'Delete this category?')}
              <span className="text-sm font-normal text-muted">{displayName(category.name)}</span>
            </ModalHeader>
            <ModalBody className="text-sm text-muted">
              <p>
                {category.parent
                  ? t(`รายการจะยังอยู่ในหมวด “${displayName(category.parent)}” โดยไม่มีหมวดย่อย`, `Its records stay under “${displayName(category.parent)}” without a subcategory.`)
                  : t(`รายการ รายจ่ายประจำ และหนี้ในหมวดนี้จะย้ายไปหมวด “${fallback}”`, `Its transactions, recurring items and debts move to “${fallback}”.`)}
              </p>
              {subCount > 0 && <p>{t(`หมวดย่อย ${subCount} หมวดจะถูกลบด้วย`, `Its ${subCount} subcategories are deleted too.`)}</p>}
              <p>{t('งบของหมวดที่ลบจะถูกลบ และกู้คืนไม่ได้', 'Budgets of deleted categories are removed. This can’t be undone.')}</p>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" className="min-h-11" isDisabled={saving} onPress={() => setConfirming(false)}>
                {t('ยกเลิก', 'Cancel')}
              </Button>
              <Button color="danger" className="min-h-11" isLoading={saving} onPress={() => void run(onDelete)}>
                {t('ลบหมวด', 'Delete category')}
              </Button>
            </ModalFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <ModalHeader className="flex-col gap-1 text-lg">
              {t('แก้ไขหมวด', 'Edit category')}
              <span className="text-sm font-normal text-muted">{t('รายการเดิมจะเปลี่ยนเป็นชื่อใหม่ด้วย', 'Existing records take the new name')}</span>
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
            </ModalBody>
            <ModalFooter>
              <Button variant="light" color="danger" className="mr-auto min-h-11" isDisabled={saving} onPress={() => setConfirming(true)}>
                {t('ลบ', 'Delete')}
              </Button>
              <Button variant="light" className="min-h-11" isDisabled={saving} onPress={onClose}>
                {t('ยกเลิก', 'Cancel')}
              </Button>
              <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
                {t('บันทึก', 'Save')}
              </Button>
            </ModalFooter>
          </form>
        )}
      </ModalContent>
    </Modal>
  );
}

export function CategorySheet({ isOpen, onClose, onSubmit, categories }: Props) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Category['kind']>('expense');
  const [parent, setParent] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  /** หมวดหลักของประเภทที่เลือก — เลือกไว้ = เพิ่มเป็นหมวดย่อย */
  const parents = categories.filter((cat) => cat.kind === kind && !cat.parent).map((cat) => cat.name);
  const trimmedName = name.trim();
  const nameError = validateName(name, categories);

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
