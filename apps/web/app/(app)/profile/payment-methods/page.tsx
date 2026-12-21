import { Card, CardBody } from '@heroui/react';
import { BackLink } from '@/components/back-link';
import { PAYMENT_METHODS, type PaymentMethod } from '@/mock/finance';

const CARD = 'border border-border bg-surface';

const KIND_LABEL: Record<PaymentMethod['kind'], string> = {
  cash: 'เงินสด',
  card: 'บัตร',
  transfer: 'โอน',
  account: 'บัญชี',
};

export default function PaymentMethodsPage() {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label="โปรไฟล์" />
      <h1 className="text-2xl font-semibold">วิธีจ่าย</h1>

      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {PAYMENT_METHODS.map((method) => (
            <div key={method.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex flex-col">
                <span className="text-sm font-medium">{method.name}</span>
                <span className="text-xs text-muted">{method.detail}</span>
              </span>
              <span className="rounded-full bg-black/5 px-2.5 py-1 text-xs text-muted dark:bg-white/10">
                {KIND_LABEL[method.kind]}
              </span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
