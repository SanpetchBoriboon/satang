'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** true = บันทึกสำเร็จ จึงปิดฟอร์ม */
  onSubmit: (name: string) => Promise<boolean>;
  existingNames: string[];
}

const normalizeName = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

export function ExpenseCategorySheet({ isOpen, onClose, onSubmit, existingNames }: Props) {
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const trimmedName = name.trim();
  const nameError = !trimmedName
    ? 'กรอกชื่อหมวด'
    : existingNames.some((existing) => normalizeName(existing) === normalizeName(trimmedName))
      ? 'มีหมวดชื่อนี้แล้ว'
      : undefined;

  function close() {
    setName('');
    setSubmitted(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (nameError || saving) return;
    setSaving(true);
    const saved = await onSubmit(trimmedName);
    setSaving(false);
    if (saved) close();
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && !saving && close()} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit} noValidate>
          <ModalHeader className="flex-col gap-1 text-lg">
            เพิ่มหมวดรายจ่าย
            <span className="text-sm font-normal text-muted">หมวดใหม่จะปรากฏใน Planning และเลือกใช้กับรายการรายจ่ายได้</span>
          </ModalHeader>
          <ModalBody>
            <Input
              label="ชื่อหมวด"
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
            <Button variant="light" className="min-h-11" isDisabled={saving} onPress={close}>
              ยกเลิก
            </Button>
            <Button type="submit" color="primary" className="min-h-11" isLoading={saving}>
              เพิ่มหมวด
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
