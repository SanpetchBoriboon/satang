import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, errors, jwtVerify, UnsecuredJWT } from 'jose';

const firebaseKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);
const invalid = () => new UnauthorizedException('ยืนยันบัญชี Google ไม่สำเร็จ กรุณากดเข้าสู่ระบบด้วย Google ใหม่');

/** Verifies a Firebase ID token and accepts only a recent Google sign-in with a verified email. */
export async function verifyGoogleToken(idToken: string, projectId: string | undefined, production: boolean) {
  if (!projectId) throw new ServiceUnavailableException('ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย Google');
  const expected = {
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
    requiredClaims: ['sub', 'exp', 'iat', 'auth_time'],
  };
  // The Firebase Emulator issues unsigned tokens, which anyone can forge. Only "demo-" projects,
  // which Firebase reserves for the emulator, may use them, and never in production.
  const emulated = !production && projectId.startsWith('demo-');
  const claims = await (emulated
    ? Promise.resolve().then(() => UnsecuredJWT.decode(idToken, expected))
    : jwtVerify(idToken, firebaseKeys, { ...expected, algorithms: ['RS256'] })
  ).then(({ payload }) => payload, (error: unknown) => {
    // Unreachable signing keys are an outage, not a bad token.
    if (!(error instanceof errors.JOSEError) || ['ERR_JOSE_GENERIC', 'ERR_JWKS_TIMEOUT', 'ERR_JWKS_INVALID'].includes(error.code)) {
      throw new ServiceUnavailableException('เชื่อมต่อ Google ไม่ได้ กรุณาลองใหม่');
    }
    throw invalid();
  });

  const age = Date.now() / 1000 - Number(claims.auth_time);
  const provider = (claims.firebase as { sign_in_provider?: unknown } | undefined)?.sign_in_provider;
  if (!claims.sub || provider !== 'google.com' || claims.email_verified !== true || typeof claims.email !== 'string' ||
      !(age > -60 && age < 5 * 60)) {
    throw invalid();
  }
  const email = claims.email.trim().toLowerCase();
  const name = typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : email.split('@')[0];
  return { uid: claims.sub, email, name: name.slice(0, 100) };
}
