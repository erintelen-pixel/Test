import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

import type { Backend, ChangeEvent, SignUpInput } from './backend';
import { COLLECTIONS, type Collection, type DB, type Row, emptyDB } from './types';

/** Wie viele Chatnachrichten initial geladen werden. */
const MESSAGE_LIMIT = 1000;

/**
 * Produktiv-Backend auf Basis von Supabase (Postgres + Auth + Realtime).
 * Die Tabellen entsprechen 1:1 den Collections in `types.ts` (siehe supabase/schema.sql).
 */
export class SupabaseBackend implements Backend {
  readonly mode = 'supabase' as const;
  readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    });
  }

  async load(): Promise<DB> {
    const db = emptyDB();
    await Promise.all(
      COLLECTIONS.map(async (c) => {
        let q = this.client.from(c).select('*');
        if (c === 'messages') q = q.order('created_at', { ascending: false }).limit(MESSAGE_LIMIT);
        const { data, error } = await q;
        if (error) throw new Error(`${c}: ${error.message}`);
        (db as Record<Collection, unknown[]>)[c] = (data ?? []).map(normalize);
      }),
    );
    return db;
  }

  async upsert<C extends Collection>(collection: C, row: Row<C>) {
    const { error } = await this.client.from(collection).upsert(row);
    if (error) throw new Error(error.message);
  }

  async update<C extends Collection>(collection: C, id: string, patch: Partial<Row<C>>) {
    const { error } = await this.client.from(collection).update(patch as Record<string, unknown>).eq('id', id);
    if (error) throw new Error(error.message);
  }

  async remove(collection: Collection, id: string) {
    const { error } = await this.client.from(collection).delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  subscribe(cb: (e: ChangeEvent) => void) {
    const channel = this.client
      .channel('praxisfunk-db')
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
        const collection = payload.table as Collection;
        if (!COLLECTIONS.includes(collection)) return;
        if (payload.eventType === 'DELETE') {
          const id = (payload.old as { id?: string }).id;
          if (id) cb({ collection, type: 'delete', id });
        } else {
          cb({ collection, type: 'upsert', row: normalize(payload.new) as Row<Collection> });
        }
      })
      .subscribe();
    return () => {
      void this.client.removeChannel(channel);
    };
  }

  async getSessionUserId() {
    const { data } = await this.client.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async signIn(email: string, password?: string) {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password: password ?? '' });
    if (error) throw new Error(translateAuthError(error.message));
    return data.user.id;
  }

  async signUp({ name, email, password, role_title }: SignUpInput) {
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      options: { data: { name, role_title } },
    });
    if (error) throw new Error(translateAuthError(error.message));
    // Ist E-Mail-Bestätigung aktiv, gibt es noch keine Session.
    return data.session ? data.user!.id : null;
  }

  async signOut() {
    await this.client.auth.signOut();
  }
}

/** Zeitstempel von Postgres (+00:00, Mikrosekunden) in einheitliches ISO-Format bringen,
 *  damit String-Vergleiche (z. B. für „ungelesen“) zuverlässig funktionieren. */
function normalize<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const k of Object.keys(out)) {
    if (k.endsWith('_at') && typeof out[k] === 'string') out[k] = new Date(out[k] as string).toISOString();
  }
  return out as T;
}

function translateAuthError(msg: string) {
  if (/invalid login/i.test(msg)) return 'E-Mail oder Passwort ist falsch.';
  if (/already registered/i.test(msg)) return 'Diese E-Mail-Adresse ist bereits registriert.';
  if (/password/i.test(msg)) return 'Das Passwort muss mindestens 6 Zeichen lang sein.';
  if (/email not confirmed/i.test(msg)) return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  return msg;
}
