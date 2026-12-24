import { addToast } from '@heroui/react';
import { th } from '@/i18n/th';

/** แจ้งผลของ action: ok = บันทึกลงเครื่องสำเร็จทุกชิ้น */
export function notifySaved(ok: boolean, title: string, description?: string) {
  addToast(
    ok
      ? { title, description, color: 'success' }
      : {
          title: th.toast.saveFailed,
          description: th.toast.saveFailedDetail,
          color: 'danger',
        },
  );
}

export function notifyLoadFailed(entity: string, error: unknown) {
  addToast({
    title: th.toast.loadFailed(entity),
    description: error instanceof Error ? error.message : th.toast.invalidData,
    color: 'danger',
  });
}
