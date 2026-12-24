import { addToast } from '@heroui/react';
import { th } from '@/i18n/th';

export function notifySaved(title: string, description?: string) {
  addToast({ title, description, color: 'success' });
}

export function notifySaveFailed(error: unknown) {
  addToast({
    title: th.toast.saveFailed,
    description: error instanceof Error ? error.message : th.toast.tryAgain,
    color: 'danger',
  });
}

export function notifyLoadFailed(entity: string, error: unknown) {
  addToast({
    title: th.toast.loadFailed(entity),
    description: error instanceof Error ? error.message : th.toast.tryAgain,
    color: 'danger',
  });
}
