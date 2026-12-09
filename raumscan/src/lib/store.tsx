import type { User } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useLatest } from '@/hooks/use-latest';

import { cloudConfigured, currentUser, deleteRemoteProject, onAuthChange, pushProject, syncAll } from './cloud';
import { emptyProject, normalizeProject, uid, type Project, type ProjectSummary } from './model';
import { deleteProject, listProjects, loadProject, saveProject } from './projects';
import { sampleProject } from './sample';

type Store = {
  ready: boolean;
  projects: ProjectSummary[];
  refresh(): Promise<void>;
  create(name: string): Promise<Project>;
  openSample(): Promise<Project>;
  importJson(text: string): Promise<Project>;
  load(id: string): Promise<Project | null>;
  /** Speichert lokal und (verzögert) in der Cloud. */
  save(p: Project): Promise<void>;
  remove(id: string): Promise<void>;
  duplicate(id: string): Promise<Project | null>;
  cloud: {
    configured: boolean;
    user: User | null;
    syncing: boolean;
    lastSync: string | null;
    error: string | null;
    sync(): Promise<void>;
  };
};

const Ctx = createContext<Store | null>(null);

const CLOUD_PUSH_DELAY = 4000;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const userRef = useLatest(user);
  const pushTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const refresh = useCallback(async () => {
    setProjects(await listProjects());
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      await syncAll();
      setLastSync(new Date().toISOString());
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  useEffect(() => {
    (async () => {
      await refresh();
      const u = cloudConfigured ? await currentUser().catch(() => null) : null;
      setUser(u);
      setReady(true);
      // Beim Start einmal abgleichen
      if (u) sync();
    })();
    return onAuthChange((u, event) => {
      setUser(u);
      if (u && event === 'SIGNED_IN') sync();
    });
  }, [refresh, sync]);

  const schedulePush = useCallback((p: Project) => {
    if (!userRef.current) return;
    const timers = pushTimers.current;
    const old = timers.get(p.id);
    if (old) clearTimeout(old);
    timers.set(
      p.id,
      setTimeout(() => {
        timers.delete(p.id);
        pushProject(p)
          .then(() => setLastSync(new Date().toISOString()))
          .catch((e) => setError((e as Error).message));
      }, CLOUD_PUSH_DELAY),
    );
  }, [userRef]);

  const save = useCallback(
    async (p: Project) => {
      const s = await saveProject(p);
      setProjects((list) => [s, ...list.filter((x) => x.id !== s.id)]);
      schedulePush(p);
    },
    [schedulePush],
  );

  const store = useMemo<Store>(
    () => ({
      ready,
      projects,
      refresh,
      async create(name) {
        const p = emptyProject(name.trim() || 'Neues Projekt');
        await save(p);
        return p;
      },
      async openSample() {
        const p = { ...sampleProject(), id: uid() };
        await save(p);
        return p;
      },
      async importJson(text) {
        const p = normalizeProject(JSON.parse(text));
        // Import als Kopie, falls die ID schon existiert
        const exists = projects.some((x) => x.id === p.id);
        const next = exists ? { ...p, id: uid(), name: `${p.name} (Import)` } : p;
        await save(next);
        return next;
      },
      load: loadProject,
      save,
      async remove(id) {
        await deleteProject(id);
        setProjects((list) => list.filter((x) => x.id !== id));
        if (userRef.current) await deleteRemoteProject(id).catch((e) => setError((e as Error).message));
      },
      async duplicate(id) {
        const p = await loadProject(id);
        if (!p) return null;
        const now = new Date().toISOString();
        const copy = { ...p, id: uid(), name: `${p.name} (Kopie)`, createdAt: now, updatedAt: now };
        await save(copy);
        return copy;
      },
      cloud: { configured: cloudConfigured, user, syncing, lastSync, error, sync },
    }),
    [ready, projects, refresh, save, user, syncing, lastSync, error, sync, userRef],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore außerhalb des StoreProvider');
  return s;
}
