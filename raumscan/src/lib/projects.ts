import { projectArea } from './geometry';
import { kvDelete, kvGet, kvSet } from './kv';
import type { Project, ProjectSummary } from './model';

const INDEX = 'index';

/** Schreibzugriffe nacheinander ausführen, damit sich Index-Updates nicht überschreiben. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => {});
  return next;
}
const key = (id: string) => `project:${id}`;

export function summarize(p: Project): ProjectSummary {
  return {
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    rooms: p.rooms.length,
    walls: p.walls.length,
    area: projectArea(p),
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const idx = (await kvGet<ProjectSummary[]>(INDEX)) ?? [];
  return [...idx].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function loadProject(id: string): Promise<Project | null> {
  return kvGet<Project>(key(id));
}

/** Speichert ein Projekt und aktualisiert die Übersicht. */
export function saveProject(p: Project): Promise<ProjectSummary> {
  return serial(async () => {
    await kvSet(key(p.id), p);
    const idx = (await kvGet<ProjectSummary[]>(INDEX)) ?? [];
    const s = summarize(p);
    await kvSet(INDEX, [s, ...idx.filter((x) => x.id !== p.id)]);
    return s;
  });
}

export function deleteProject(id: string): Promise<void> {
  return serial(async () => {
    await kvDelete(key(id));
    const idx = (await kvGet<ProjectSummary[]>(INDEX)) ?? [];
    await kvSet(INDEX, idx.filter((x) => x.id !== id));
  });
}
