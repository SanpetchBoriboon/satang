'use client';

import { useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import type { PaymentMethod } from '@expense-planner/shared';
import { formatFullDate } from '@/lib/date';
import { cardName, type CardPaymentGroup } from '@/lib/finance';
import { cancelCardPayment, type TransactionRow } from '@/lib/finance-api';
import { notifySaved, notifySaveFailed } from '@/lib/toast';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';

export const cardPaymentLabel = (payment: CardPaymentGroup, methods: PaymentMethod[]) => {
  const method = methods.find((entry) => entry.id === payment.items[0].paymentMethodId);
  return `${t('ชำระบัตรเครดิต', 'Card payment')}${method ? ` ${cardName(method)}` : ''}`;
};

export function CardPaymentSheet({ payment, methods, onClose, onChanged }: {
  payment: CardPaymentGroup<TransactionRow> | null;
  methods: PaymentMethod[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  function close() {
    setConfirming(false);
    onClose();
  }

  async function cancel(id: string) {
    setSaving(true);
    try {
      await cancelCardPayment(id);
      notifySaved(t('ยกเลิกการชำระแล้ว', 'Payment cancelled'));
      close();
    } catch (error: unknown) {
      notifySaveFailed(error);
    } finally {
      setSaving(false);
      onChanged();
    }
  }

  return (
    <Modal isOpen={payment !== null} onOpenChange={(open) => !open && close()} size="md" scrollBehavior="inside">
      <ModalContent>
        {payment && (
          <>
            <ModalHeader className="flex-col gap-1">
              <span className="[overflow-wrap:anywhere]">{cardPaymentLabel(payment, methods)}</span>
              <span className="text-sm font-normal text-muted">
                {formatFullDate(payment.date)} · {formatTHB(payment.totalSatang)}
              </span>
            </ModalHeader>
            <ModalBody>
              <ul className="divide-y divide-border text-sm">
                {payment.items.map((item) => (
                  <li key={item.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block [overflow-wrap:anywhere]">{item.name}</span>
                      <span className="text-xs text-muted">{t('ซื้อ', 'Bought')} {formatFullDate(item.date)}</span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">{formatTHB(-item.amountSatang)}</span>
                  </li>
                ))}
              </ul>
              {confirming && (
                <p role="alert" className="text-sm text-danger">
                  {t('รายการเหล่านี้จะกลับเป็นยังไม่ชำระ กดอีกครั้งเพื่อยืนยัน', 'These charges will become unpaid again. Press again to confirm.')}
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button className="min-h-11" variant="light" onPress={close}>{messages.common.close}</Button>
              <Button className="min-h-11" color="danger" variant={confirming ? 'solid' : 'flat'} isLoading={saving} onPress={() => confirming ? cancel(payment.id) : setConfirming(true)}>
                {t('ยกเลิกการชำระ', 'Cancel payment')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
