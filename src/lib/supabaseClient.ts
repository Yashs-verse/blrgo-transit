import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedUrl: string | undefined;
let cachedAnonKey: string | undefined;

function readSupabaseEnv(): { url: string; anonKey: string } | null {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!rawUrl || !rawKey) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }

  return { url: rawUrl, anonKey: rawKey };
}

/**
 * Returns true when valid public Supabase URL and anon key env vars are present.
 */
export function isSupabaseConfigured(): boolean {
  return readSupabaseEnv() !== null;
}

/**
 * Returns a stateless, cookie-less Supabase anon client safe for Next.js 16
 * `'use cache'` scopes and Route Handlers, or `null` when env vars are unset.
 */
export function getSupabaseAnonClient(): SupabaseClient | null {
  const env = readSupabaseEnv();
  if (!env) {
    return null;
  }

  if (cachedClient && cachedUrl === env.url && cachedAnonKey === env.anonKey) {
    return cachedClient;
  }

  cachedUrl = env.url;
  cachedAnonKey = env.anonKey;
  cachedClient = createClient(env.url, env.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}
