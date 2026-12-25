import { addToast } from '@heroui/react';
import { messages } from '../i18n/messages';

export function notifySaved(title: string, description?: string) {
  addToast({ title, description, color: 'success' });
}

export function notifySaveFailed(error: unknown) {
  addToast({
    title: messages.toast.saveFailed,
    description: error instanceof Error ? error.message : messages.toast.tryAgain,
    color: 'danger',
  });
}

export function notifyLoadFailed(entity: string, error: unknown) {
  addToast({
    title: messages.toast.loadFailed(entity),
    description: error instanceof Error ? error.message : messages.toast.tryAgain,
    color: 'danger',
  });
}
