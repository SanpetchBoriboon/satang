import { addToast } from '@heroui/react';

/** แจ้งผลของ action: ok = บันทึกลงเครื่องสำเร็จทุกชิ้น */
export function notifySaved(ok: boolean, title: string, description?: string) {
  addToast(
    ok
      ? { title, description, color: 'success' }
      : {
          title: 'บันทึกไม่สำเร็จ',
          description: 'เบราว์เซอร์ไม่ยอมให้เก็บข้อมูล ข้อมูลนี้จะหายเมื่อปิดหน้า',
          color: 'danger',
        },
  );
}
