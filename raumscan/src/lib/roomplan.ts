import type { RPObject, RPRoom, RPScanResult, RPSurface } from '../../modules/room-scanner/src/RoomScanner.types';
import { clampOpening, closestOnSegment, dist, dot, lineAngleDiff, norm, polygonArea, pointInPolygon, sub, wallDir, wallLength } from './geometry';
import {
  CATEGORY_LABELS,
  type Furniture,
  type FurnitureCategory,
  type Opening,
  type Project,
  type Room,
  type ScanInfo,
  type Vec2,
  type Wall,
  uid,
} from './model';

const SECTION_NAMES: Record<string, string> = {
  bedroom: 'Schlafzimmer',
  bathroom: 'Bad',
  kitchen: 'Küche',
  livingRoom: 'Wohnzimmer',
  dining: 'Esszimmer',
  diningRoom: 'Esszimmer',
};

const KNOWN_CATEGORIES = new Set(Object.keys(CATEGORY_LABELS));

const pos2 = (m: number[]): Vec2 => ({ x: m[12], y: m[14] });
/** Lokale X-Achse in der Draufsicht. */
const axisX2 = (m: number[]): Vec2 => norm({ x: m[0], y: m[2] });
/** Drehung um Y (three.js-Konvention), siehe model.ts. */
const yaw = (m: number[]) => Math.atan2(-m[2], m[0]);

function applyTransform(m: number[], p: [number, number, number]): [number, number, number] {
  const [x, y, z] = p;
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

/** Fasst nahe beieinanderliegende Wandenden zu gemeinsamen Ecken zusammen. */
export function weldCorners(walls: Wall[], tol = 0.1): Wall[] {
  const pts: { w: number; end: 'a' | 'b'; p: Vec2 }[] = walls.flatMap((w, i) => [
    { w: i, end: 'a' as const, p: w.a },
    { w: i, end: 'b' as const, p: w.b },
  ]);
  const cluster: number[] = pts.map((_, i) => i);
  const find = (i: number): number => (cluster[i] === i ? i : (cluster[i] = find(cluster[i])));
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      if (pts[i].w !== pts[j].w && dist(pts[i].p, pts[j].p) <= tol) cluster[find(i)] = find(j);
  const groups = new Map<number, number[]>();
  pts.forEach((_, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  });
  const out = walls.map((w) => ({ ...w, a: { ...w.a }, b: { ...w.b } }));
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    const c = {
      x: idx.reduce((s, i) => s + pts[i].p.x, 0) / idx.length,
      y: idx.reduce((s, i) => s + pts[i].p.y, 0) / idx.length,
    };
    for (const i of idx) out[pts[i].w][pts[i].end] = { ...c };
  }
  return out;
}

function convexHull(points: Vec2[]): Vec2[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cr = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Vec2[] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

type Converted = Pick<Project, 'walls' | 'openings' | 'objects' | 'rooms'>;

/** Rechnet einen RoomPlan-Raum (oder das zusammengeführte Gebäude) ins Projektmodell um. */
export function convertRoom(src: RPRoom, group: string, roomOffset = 0): Converted {
  const wallSurfaces = src.walls.filter((s) => s.dimensions[0] > 0.05);
  const floorY = wallSurfaces.length
    ? Math.min(...wallSurfaces.map((s) => s.transform[13] - s.dimensions[1] / 2))
    : src.floors.length
      ? Math.min(...src.floors.map((f) => f.transform[13]))
      : 0;

  const idMap = new Map<string, string>();
  let walls: Wall[] = wallSurfaces.map((s) => {
    const c = pos2(s.transform);
    const d = axisX2(s.transform);
    const L = s.dimensions[0];
    const id = uid('w');
    idMap.set(s.id, id);
    return {
      id,
      group,
      a: { x: c.x - (d.x * L) / 2, y: c.y - (d.y * L) / 2 },
      b: { x: c.x + (d.x * L) / 2, y: c.y + (d.y * L) / 2 },
      height: round(s.dimensions[1]),
      thickness: s.dimensions[2] > 0.03 ? round(s.dimensions[2]) : 0.1,
    };
  });
  walls = weldCorners(walls);

  const openings: Opening[] = [];
  const addOpenings = (list: RPSurface[], type: Opening['type']) => {
    for (const s of list) {
      const c = pos2(s.transform);
      let wall = s.parentId ? walls.find((w) => w.id === idMap.get(s.parentId!)) : undefined;
      if (!wall) {
        // Ohne Elternwand (iOS 16): nächste parallele Wand suchen
        const d = axisX2(s.transform);
        let best: { w: Wall; d: number } | null = null;
        for (const w of walls) {
          if (lineAngleDiff(w.a, w.b, c, { x: c.x + d.x, y: c.y + d.y }) > (20 * Math.PI) / 180) continue;
          const cd = closestOnSegment(c, w.a, w.b).d;
          if (cd < 0.5 && (!best || cd < best.d)) best = { w, d: cd };
        }
        wall = best?.w;
      }
      if (!wall) continue;
      const h = s.dimensions[1];
      const bottom = s.transform[13] - h / 2 - floorY;
      openings.push(
        clampOpening(
          {
            id: uid('o'),
            wallId: wall.id,
            type,
            offset: dot(sub(c, wall.a), wallDir(wall)),
            width: round(s.dimensions[0]),
            height: round(h),
            sill: type === 'window' ? round(Math.max(0, bottom)) : 0,
          },
          wall,
        ),
      );
    }
  };
  addOpenings(src.doors, 'door');
  addOpenings(src.windows, 'window');
  addOpenings(src.openings, 'opening');

  const objects: Furniture[] = src.objects.map((o: RPObject) => {
    const category = (KNOWN_CATEGORIES.has(o.category) ? o.category : 'other') as FurnitureCategory;
    return {
      id: uid('f'),
      group,
      category,
      position: pos2(o.transform),
      elevation: round(Math.max(0, o.transform[13] - o.dimensions[1] / 2 - floorY)),
      rotation: yaw(o.transform),
      size: { w: round(o.dimensions[0]), h: round(o.dimensions[1]), d: round(o.dimensions[2]) },
    };
  });

  // Böden → Räume
  let polys: Vec2[][] = src.floors
    .filter((f) => f.polygon && f.polygon.length >= 3)
    .map((f) => f.polygon!.map((c) => applyTransform(f.transform, c)).map(([x, , z]) => ({ x, y: z })));
  if (!polys.length && walls.length >= 3) polys = [convexHull(walls.flatMap((w) => [w.a, w.b]))];

  const rooms: Room[] = polys
    .filter((poly) => polygonArea(poly) > 0.5)
    .map((polygon, i) => {
      const section = src.sections.find((s) => pointInPolygon({ x: s.center[0], y: s.center[2] }, polygon));
      const name = (section && SECTION_NAMES[section.label]) || `Raum ${roomOffset + i + 1}`;
      return { id: uid('r'), group, name, polygon };
    });

  return { walls, openings, objects, rooms };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Fügt einen neuen Scan als eigene Gruppe in ein Projekt ein. */
export function addScanToProject(project: Project, scan: RPScanResult, name?: string): Project {
  const group = uid('g');
  const source = scan.structure ?? mergeRooms(scan.rooms);
  const conv = convertRoom(source, group, project.rooms.length);
  const info: ScanInfo = {
    id: uid('s'),
    group,
    name: name ?? `Scan ${project.scans.length + 1}`,
    createdAt: new Date().toISOString(),
    usdzUri: scan.usdzUri ?? undefined,
  };
  return {
    ...project,
    walls: [...project.walls, ...conv.walls],
    openings: [...project.openings, ...conv.openings],
    objects: [...project.objects, ...conv.objects],
    rooms: [...project.rooms, ...conv.rooms],
    scans: [...project.scans, info],
    updatedAt: new Date().toISOString(),
  };
}

function mergeRooms(rooms: RPRoom[]): RPRoom {
  return {
    id: 'merged',
    walls: rooms.flatMap((r) => r.walls),
    doors: rooms.flatMap((r) => r.doors),
    windows: rooms.flatMap((r) => r.windows),
    openings: rooms.flatMap((r) => r.openings),
    floors: rooms.flatMap((r) => r.floors),
    objects: rooms.flatMap((r) => r.objects),
    sections: rooms.flatMap((r) => r.sections),
  };
}

/** Kurzinfo für Listen. */
export function describeScan(p: Converted) {
  const length = p.walls.reduce((s, w) => s + wallLength(w), 0);
  return { walls: p.walls.length, openings: p.openings.length, objects: p.objects.length, rooms: p.rooms.length, wallLength: length };
}
