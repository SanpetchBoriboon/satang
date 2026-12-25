// Firebase ใช้ยืนยันบัญชี Google เท่านั้น — session และข้อมูลทั้งหมดอยู่กับ API ของเรา
import { t } from '../i18n';

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
/** มีเฉพาะในเครื่อง: ใช้ Firebase Emulator แทน Google จริง */
const emulatorUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;

export const googleEnabled = Boolean(apiKey && authDomain);

async function load() {
  const [{ initializeApp }, sdk] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const auth = sdk.initializeAuth(initializeApp({ apiKey, authDomain }), {
    persistence: sdk.inMemoryPersistence,
    popupRedirectResolver: sdk.browserPopupRedirectResolver,
  });
  if (emulatorUrl) sdk.connectAuthEmulator(auth, emulatorUrl);
  return { sdk, auth };
}

let loading: ReturnType<typeof load> | undefined;
function firebase() {
  loading ??= load().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export const preloadGoogle = () => void firebase().catch(() => undefined);

const errorMessages = (): Record<string, string> => ({
  'auth/popup-blocked': t('เบราว์เซอร์บล็อกหน้าต่างของ Google กรุณาอนุญาต popup แล้วลองใหม่', 'Your browser blocked the Google window. Allow pop-ups and try again'),
  'auth/unauthorized-domain': t('โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase', 'This domain is not authorized in Firebase'),
  'auth/operation-not-allowed': t('ยังไม่ได้เปิดใช้ Google ใน Firebase', 'Google sign-in is not enabled in Firebase'),
  'auth/network-request-failed': t('เชื่อมต่อ Google ไม่ได้ กรุณาลองใหม่', 'Could not connect to Google. Please try again'),
});

/** null = ผู้ใช้ปิดหน้าต่างเอง */
export async function getGoogleToken(): Promise<string | null> {
  try {
    const { sdk, auth } = await firebase();
    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const { user } = await sdk.signInWithPopup(auth, provider);
    const token = await user.getIdToken();
    await sdk.signOut(auth);
    return token;
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
    throw new Error(errorMessages()[code] ?? t('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่', 'Could not sign in with Google. Please try again'));
  }
}
