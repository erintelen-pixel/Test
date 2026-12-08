import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { Backend, ChangeEvent } from './backend';
import { createSeed } from './seed';
import { COLLECTIONS, type Collection, type DB, type Row, emptyDB } from './types';

const DB_KEY = 'praxisfunk-demo-db-v1';
const USER_KEY = 'praxisfunk-demo-user';

type AnyRow = { id: string };

/**
 * Demo-Backend: alle Daten liegen lokal auf dem Gerät.
 * Im Browser werden Änderungen per BroadcastChannel an andere Tabs verteilt –
 * so lässt sich der Chat mit zwei Tabs (zwei Nutzer:innen) ausprobieren.
 */
export class LocalBackend implements Backend {
  readonly mode = 'demo' as const;
  private db: DB = emptyDB();
  private listeners = new Set<(e: ChangeEvent) => void>();
  private bc: BroadcastChannel | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (Platform.OS === 'web' && typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel('praxisfunk-demo');
      this.bc.onmessage = (msg) => {
        const e = msg.data as ChangeEvent;
        this.applyLocal(e);
        this.listeners.forEach((l) => l(e));
      };
    }
  }

  async load(): Promise<DB> {
    const raw = await AsyncStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DB>;
      this.db = { ...emptyDB(), ...parsed };
      // Ältere Demo-Daten: neue Bereiche (z. B. Arbeitszeitkonto) mit Beispieldaten ergänzen
      const missing = COLLECTIONS.filter((c) => !(c in parsed));
      if (missing.length) {
        const seed = createSeed();
        for (const c of missing) (this.db as Record<Collection, unknown[]>)[c] = seed[c];
        await this.persist();
      }
    } else {
      this.db = createSeed();
      await this.persist();
    }
    return structuredCloneDB(this.db);
  }

  private applyLocal(e: ChangeEvent) {
    const list = this.db[e.collection] as AnyRow[];
    if (e.type === 'delete') {
      (this.db as Record<Collection, AnyRow[]>)[e.collection] = list.filter((r) => r.id !== e.id);
    } else {
      const row = e.row as AnyRow;
      const idx = list.findIndex((r) => r.id === row.id);
      if (idx >= 0) list[idx] = row;
      else list.push(row);
    }
  }

  private emit(e: ChangeEvent) {
    this.applyLocal(e);
    this.bc?.postMessage(e);
    this.schedulePersist();
  }

  private schedulePersist() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.persist(), 250);
  }

  private persist() {
    return AsyncStorage.setItem(DB_KEY, JSON.stringify(this.db));
  }

  async upsert<C extends Collection>(collection: C, row: Row<C>) {
    this.emit({ collection, type: 'upsert', row });
  }

  async update<C extends Collection>(collection: C, id: string, patch: Partial<Row<C>>) {
    const existing = (this.db[collection] as AnyRow[]).find((r) => r.id === id);
    if (!existing) return;
    this.emit({ collection, type: 'upsert', row: { ...existing, ...patch } as Row<C> });
  }

  async remove(collection: Collection, id: string) {
    this.emit({ collection, type: 'delete', id });
  }

  subscribe(cb: (e: ChangeEvent) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  // Im Browser pro Tab angemeldet (sessionStorage), auf dem Handy dauerhaft.
  async getSessionUserId() {
    if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') return sessionStorage.getItem(USER_KEY);
    return AsyncStorage.getItem(USER_KEY);
  }

  async signIn(profileId: string) {
    if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') sessionStorage.setItem(USER_KEY, profileId);
    else await AsyncStorage.setItem(USER_KEY, profileId);
    return profileId;
  }

  async signOut() {
    if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') sessionStorage.removeItem(USER_KEY);
    else await AsyncStorage.removeItem(USER_KEY);
  }

  /** Demo-Daten auf Ausgangszustand zurücksetzen. */
  async reset() {
    await AsyncStorage.removeItem(DB_KEY);
  }
}

function structuredCloneDB(db: DB): DB {
  const out = emptyDB();
  for (const c of COLLECTIONS) (out as Record<Collection, unknown[]>)[c] = (db[c] as AnyRow[]).map((r) => ({ ...r }));
  return out;
}
