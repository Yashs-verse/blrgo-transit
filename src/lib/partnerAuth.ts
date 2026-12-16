import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const PARTNER_ADMIN_COOKIE = 'blrgo_partner_admin';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getPartnerAdminKey(): string {
  return process.env.PARTNER_ADMIN_KEY?.trim() ?? '';
}

export function isPartnerAdminConfigured(): boolean {
  return getPartnerAdminKey().length > 0;
}

export function safeCompareSecret(input: string, expected: string): boolean {
  if (!input || !expected) return false;
  const inputHash = createHash('sha256').update(input).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(inputHash, expectedHash);
}

export function createPartnerSessionToken(
  secret: string,
  ttlMs = SESSION_TTL_MS,
): string {
  const expiresAt = String(Date.now() + ttlMs);
  const sig = createHmac('sha256', secret).update(expiresAt).digest('hex');
  return `${expiresAt}.${sig}`;
}

export function verifyPartnerSessionToken(
  token: string,
  secret: string,
): boolean {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expiresAtStr, sigHex] = parts;
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;

  const expectedSigHex = createHmac('sha256', secret)
    .update(expiresAtStr)
    .digest('hex');
  const a = Buffer.from(sigHex, 'utf8');
  const b = Buffer.from(expectedSigHex, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return '';
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const k = pair.slice(0, eqIdx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(eqIdx + 1).trim());
    }
  }
  return '';
}

/**
 * Strictly fail-closed: returns true ONLY when `PARTNER_ADMIN_KEY` is configured
 * AND the caller presents either a matching key header or a signed HttpOnly cookie.
 */
export function isPartnerRequestAuthorized(request: Request): boolean {
  const secret = getPartnerAdminKey();
  if (!secret) return false;

  const headerKey = request.headers.get('x-partner-key')?.trim() ?? '';
  if (headerKey && safeCompareSecret(headerKey, secret)) {
    return true;
  }

  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && safeCompareSecret(bearer, secret)) {
      return true;
    }
  }

  const cookieToken = readCookieFromHeader(
    request.headers.get('cookie'),
    PARTNER_ADMIN_COOKIE,
  );
  if (cookieToken && verifyPartnerSessionToken(cookieToken, secret)) {
    return true;
  }

  return false;
}
