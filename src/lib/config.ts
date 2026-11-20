import type { Backend } from './backend';
import { LocalBackend } from './local-backend';
import { SupabaseBackend } from './supabase-backend';

export const PRACTICE_NAME = process.env.EXPO_PUBLIC_PRACTICE_NAME || 'Zahnarztpraxis Dr. Berger';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Ohne Supabase-Konfiguration startet die App im Demo-Modus. */
export function createBackend(): Backend {
  if (url && key) return new SupabaseBackend(url, key);
  return new LocalBackend();
}
