import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Platform } from 'react-native';

import type { Backend, ChangeEvent, SignUpInput } from './backend';
import { createBackend } from './config';
import { LocalBackend } from './local-backend';
import { type Collection, type DB, type Profile, type Row, emptyDB } from './types';

type Store = {
  backend: Backend;
  db: DB;
  ready: boolean;
  userId: string | null;
  me: Profile | null;
  upsert<C extends Collection>(collection: C, row: Row<C>): void;
  update<C extends Collection>(collection: C, id: string, patch: Partial<Row<C>>): void;
  remove(collection: Collection, id: string): void;
  signIn(credential: string, password?: string): Promise<void>;
  signUp(input: SignUpInput): Promise<boolean>;
  signOut(): Promise<void>;
  resetDemo(): Promise<void>;
};

const StoreContext = createContext<Store | null>(null);

type AnyRow = { id: string };

export function applyChange(db: DB, e: ChangeEvent): DB {
  const list = db[e.collection] as AnyRow[];
  let next: AnyRow[];
  if (e.type === 'delete') {
    next = list.filter((r) => r.id !== e.id);
  } else {
    const row = e.row as AnyRow;
    const idx = list.findIndex((r) => r.id === row.id);
    next = idx >= 0 ? list.map((r, i) => (i === idx ? row : r)) : [...list, row];
  }
  return { ...db, [e.collection]: next };
}

export function notifyError(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert('Fehler', message);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const backend = useMemo(() => createBackend(), []);
  const [db, setDb] = useState<DB>(emptyDB);
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const dbRef = useRef(db);
  dbRef.current = db;

  const loadData = useCallback(async () => {
    try {
      setDb(await backend.load());
    } catch (e) {
      notifyError(`Daten konnten nicht geladen werden: ${(e as Error).message}`);
    }
  }, [backend]);

  useEffect(() => {
    (async () => {
      const uid = await backend.getSessionUserId();
      // Im Demo-Modus brauchen wir die Profile schon für die Anmeldeseite.
      if (backend.mode === 'demo' || uid) await loadData();
      setUserId(uid);
      setReady(true);
    })();
    return backend.subscribe((e) => setDb((cur) => applyChange(cur, e)));
  }, [backend, loadData]);

  // Optimistisches Update: sofort lokal anwenden, dann an das Backend schicken.
  const run = useCallback(
    (e: ChangeEvent, op: () => Promise<void>) => {
      const before = dbRef.current;
      setDb((cur) => applyChange(cur, e));
      op().catch((err: Error) => {
        setDb(before);
        notifyError(`Speichern fehlgeschlagen: ${err.message}`);
      });
    },
    [],
  );

  const upsert = useCallback(
    <C extends Collection>(collection: C, row: Row<C>) =>
      run({ collection, type: 'upsert', row }, () => backend.upsert(collection, row)),
    [backend, run],
  );

  const update = useCallback(
    <C extends Collection>(collection: C, id: string, patch: Partial<Row<C>>) => {
      const existing = (dbRef.current[collection] as AnyRow[]).find((r) => r.id === id);
      if (!existing) return;
      run({ collection, type: 'upsert', row: { ...existing, ...patch } as Row<C> }, () =>
        backend.update(collection, id, patch),
      );
    },
    [backend, run],
  );

  const remove = useCallback(
    (collection: Collection, id: string) => run({ collection, type: 'delete', id }, () => backend.remove(collection, id)),
    [backend, run],
  );

  const signIn = useCallback(
    async (credential: string, password?: string) => {
      const id = await backend.signIn(credential, password);
      if (backend.mode === 'supabase') await loadData();
      setUserId(id);
    },
    [backend, loadData],
  );

  const signUp = useCallback(
    async (input: SignUpInput) => {
      if (!backend.signUp) return false;
      const id = await backend.signUp(input);
      if (id) {
        await loadData();
        setUserId(id);
        return true;
      }
      return false;
    },
    [backend, loadData],
  );

  const signOut = useCallback(async () => {
    await backend.signOut();
    setUserId(null);
    if (backend.mode === 'supabase') setDb(emptyDB());
  }, [backend]);

  const resetDemo = useCallback(async () => {
    if (backend instanceof LocalBackend) {
      await backend.reset();
      await backend.signOut();
      setUserId(null);
      await loadData();
    }
  }, [backend, loadData]);

  const me = useMemo(() => db.profiles.find((p) => p.id === userId) ?? null, [db.profiles, userId]);

  const value: Store = { backend, db, ready, userId, me, upsert, update, remove, signIn, signUp, signOut, resetDemo };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore muss innerhalb von <StoreProvider> verwendet werden');
  return ctx;
}

/** Eingeloggtes Profil (nur in geschützten Screens verwenden). */
export function useMe(): Profile {
  const { me, userId } = useStore();
  return (
    me ?? {
      id: userId ?? 'unbekannt',
      name: 'Unbekannt',
      role_title: 'ZFA',
      is_admin: false,
      color: '#94A3B8',
      created_at: new Date().toISOString(),
    }
  );
}
