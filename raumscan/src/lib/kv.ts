import { Directory, File, Paths } from 'expo-file-system';

/**
 * Einfacher Schlüssel-Wert-Speicher (iOS/Android): eine JSON-Datei pro Schlüssel
 * im Dokumentenordner der App. Die Web-Variante steht in kv.web.ts (IndexedDB).
 */
const dir = new Directory(Paths.document, 'raumscan');

function ensureDir() {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
}

const fileFor = (key: string) => new File(dir, `${encodeURIComponent(key)}.json`);

export async function kvGet<T>(key: string): Promise<T | null> {
  const f = fileFor(key);
  if (!f.exists) return null;
  try {
    return JSON.parse(await f.text()) as T;
  } catch {
    return null;
  }
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  ensureDir();
  const f = fileFor(key);
  if (!f.exists) f.create({ intermediates: true });
  await f.write(JSON.stringify(value));
}

export async function kvDelete(key: string): Promise<void> {
  const f = fileFor(key);
  if (f.exists) f.delete();
}
