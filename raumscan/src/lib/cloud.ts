import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

import type { Project } from './model';
import { listProjects, loadProject, saveProject } from './projects';

/**
 * Optionaler Cloud-Sync über Supabase. Ohne EXPO_PUBLIC_SUPABASE_URL/-ANON_KEY
 * arbeitet die App rein lokal; Austausch dann per Datei (Export/Import).
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const cloudConfigured = !!(url && anonKey);

const TABLE = 'raumscan_projects';

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!cloudConfigured) throw new Error('Cloud-Sync ist nicht eingerichtet.');
  if (!client) {
    client = createClient(url!, anonKey!, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    });
  }
  return client;
}

export async function currentUser(): Promise<User | null> {
  if (!cloudConfigured) return null;
  const { data } = await supabase().auth.getSession();
  return data.session?.user ?? null;
}

export function onAuthChange(cb: (u: User | null, event: string) => void): () => void {
  if (!cloudConfigured) return () => {};
  const { data } = supabase().auth.onAuthStateChange((event, session) => cb(session?.user ?? null, event));
  return () => data.subscription.unsubscribe();
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
}

export async function signUp(email: string, password: string) {
  const { data, error } = await supabase().auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  return { needsConfirmation: !data.session };
}

export async function signOut() {
  await supabase().auth.signOut();
}

export async function pushProject(p: Project): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  const { error } = await supabase()
    .from(TABLE)
    .upsert({ owner: user.id, id: p.id, name: p.name, data: p, updated_at: p.updatedAt }, { onConflict: 'owner,id' });
  if (error) throw new Error(error.message);
}

export async function deleteRemoteProject(id: string): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  const { error } = await supabase().from(TABLE).delete().eq('owner', user.id).eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Gleicht lokale und Cloud-Projekte ab: Die jeweils neuere Fassung (updatedAt) gewinnt.
 * Gibt die Anzahl hoch- und heruntergeladener Projekte zurück.
 */
export async function syncAll(): Promise<{ uploaded: number; downloaded: number }> {
  const user = await currentUser();
  if (!user) throw new Error('Nicht angemeldet.');
  const { data: remote, error } = await supabase().from(TABLE).select('id, updated_at').eq('owner', user.id);
  if (error) throw new Error(error.message);
  const local = await listProjects();
  const remoteMap = new Map((remote ?? []).map((r: { id: string; updated_at: string }) => [r.id, new Date(r.updated_at).getTime()]));
  let uploaded = 0;
  let downloaded = 0;

  for (const s of local) {
    const r = remoteMap.get(s.id);
    if (r == null || new Date(s.updatedAt).getTime() > r + 500) {
      const p = await loadProject(s.id);
      if (p) {
        await pushProject(p);
        uploaded++;
      }
    }
  }
  const localMap = new Map(local.map((s) => [s.id, new Date(s.updatedAt).getTime()]));
  for (const [id, r] of remoteMap) {
    const l = localMap.get(id);
    if (l == null || r > l + 500) {
      const { data, error: e2 } = await supabase().from(TABLE).select('data').eq('owner', user.id).eq('id', id).single();
      if (e2) throw new Error(e2.message);
      await saveProject(data.data as Project);
      downloaded++;
    }
  }
  return { uploaded, downloaded };
}
