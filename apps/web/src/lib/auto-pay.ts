import { todayISO } from './date';
import { recordAutoPayments } from './finance-api';
import { notifyLoadFailed, notifySaved } from './toast';
import { t } from '../i18n';

/** บันทึกรายการตัดอัตโนมัติที่ถึงกำหนดแล้วแจ้งผล — ไม่ throw เพราะต้องไม่ขวางการใช้แอป */
export async function runAutoPay(isActive: () => boolean = () => true) {
  const result = await recordAutoPayments(todayISO()).catch((error: unknown) => ({ recorded: 0, error }));
  if (!isActive()) return result.recorded;
  if (result.recorded > 0) {
    notifySaved(t(`บันทึกรายจ่ายตัดอัตโนมัติ ${result.recorded} รายการ`, `Recorded ${result.recorded} auto-payments`));
  }
  if (result.error) notifyLoadFailed(t('รายการตัดอัตโนมัติ', 'auto-payments'), result.error);
  return result.recorded;
}
