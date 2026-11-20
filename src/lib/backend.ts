import type { Collection, DB, Profile, Row } from './types';

export type ChangeEvent =
  | { collection: Collection; type: 'upsert'; row: Row<Collection> }
  | { collection: Collection; type: 'delete'; id: string };

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
  role_title: Profile['role_title'];
};

/**
 * Abstraktion über die Datenhaltung.
 * - `LocalBackend`: Demo-Modus, speichert lokal auf dem Gerät (AsyncStorage / localStorage).
 * - `SupabaseBackend`: echter Mehrbenutzer-Betrieb mit Login, Postgres und Realtime.
 */
export interface Backend {
  readonly mode: 'demo' | 'supabase';
  load(): Promise<DB>;
  upsert<C extends Collection>(collection: C, row: Row<C>): Promise<void>;
  update<C extends Collection>(collection: C, id: string, patch: Partial<Row<C>>): Promise<void>;
  remove(collection: Collection, id: string): Promise<void>;
  /** Änderungen anderer Geräte / Nutzer:innen empfangen. */
  subscribe(cb: (e: ChangeEvent) => void): () => void;

  getSessionUserId(): Promise<string | null>;
  /** Demo: `credential` = Profil-ID. Supabase: E-Mail + Passwort. */
  signIn(credential: string, password?: string): Promise<string>;
  signUp?(input: SignUpInput): Promise<string | null>;
  signOut(): Promise<void>;
}
