import { NextResponse } from 'next/server';
import {
  PARTNER_ADMIN_COOKIE,
  createPartnerSessionToken,
  getPartnerAdminKey,
  safeCompareSecret,
} from '@/lib/partnerAuth';

export async function POST(request: Request) {
  const configuredKey = getPartnerAdminKey();
  if (!configuredKey) {
    return NextResponse.json(
      { error: 'Admin access is locked: PARTNER_ADMIN_KEY is not configured.' },
      { status: 503 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const key = typeof body.key === 'string' ? body.key.trim() : '';
  if (!key || !safeCompareSecret(key, configuredKey)) {
    return NextResponse.json({ error: 'Invalid admin key.' }, { status: 401 });
  }

  const token = createPartnerSessionToken(configuredKey);
  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.set(PARTNER_ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.set(PARTNER_ADMIN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
