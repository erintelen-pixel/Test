import type { Furniture, Opening, PlanOverlay, Project, RefLine, Room, Vec2, Wall } from './model';

// ---------------------------------------------------------------------------
// Vektoren
// ---------------------------------------------------------------------------

export const v = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x;
export const len = (a: Vec2) => Math.hypot(a.x, a.y);
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const norm = (a: Vec2): Vec2 => {
  const l = len(a);
  return l < 1e-12 ? { x: 1, y: 0 } : { x: a.x / l, y: a.y / l };
};
/** 2D-Drehung (mathematisch, in der Draufsicht wegen y-nach-unten im Uhrzeigersinn sichtbar). */
export const rotate = (a: Vec2, ang: number): Vec2 => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
};
export const rotateAround = (p: Vec2, pivot: Vec2, ang: number) => add(pivot, rotate(sub(p, pivot), ang));

export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; t: number; d: number } {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  const point = lerp(a, b, t);
  return { point, t, d: dist(p, point) };
}

/** Vorzeichenbehafteter Abstand von p zur unendlichen Geraden durch a→b (links positiv). */
export function signedLineDistance(p: Vec2, a: Vec2, b: Vec2) {
  return cross(norm(sub(b, a)), sub(p, a));
}

/** Winkel zwischen zwei Richtungen, ohne Orientierung (0 … π/2). */
export function lineAngleDiff(a1: Vec2, b1: Vec2, a2: Vec2, b2: Vec2) {
  const d1 = norm(sub(b1, a1));
  const d2 = norm(sub(b2, a2));
  return Math.acos(Math.min(1, Math.abs(dot(d1, d2))));
}

export const normAngle = (a: number) => {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r <= -Math.PI) r += 2 * Math.PI;
  return r;
};

// ---------------------------------------------------------------------------
// Wände, Öffnungen, Räume
// ---------------------------------------------------------------------------

export const wallLength = (w: Pick<Wall, 'a' | 'b'>) => dist(w.a, w.b);
export const wallDir = (w: Pick<Wall, 'a' | 'b'>) => norm(sub(w.b, w.a));
/** Normale nach links (in der Draufsicht). */
export const wallNormal = (w: Pick<Wall, 'a' | 'b'>) => {
  const d = wallDir(w);
  return { x: -d.y, y: d.x };
};
/** Drehwinkel (three.js `rotation.y`), sodass die lokale X-Achse entlang der Wand a→b zeigt. */
export const wallRotationY = (w: Pick<Wall, 'a' | 'b'>) => {
  const d = wallDir(w);
  return Math.atan2(-d.y, d.x);
};

/**
 * Wie weit ein Wandende über den Eckpunkt hinaus gezeichnet wird: Ist das Ende mit einer anderen
 * Wand verbunden, um deren halbe Dicke, damit Außenecken geschlossen sind.
 */
export function wallEndExtensions(w: Wall, walls: Wall[], tol = 0.02): { a: number; b: number } {
  const ext = (p: Vec2) => {
    let e = 0;
    for (const o of walls) {
      if (o.id === w.id) continue;
      if (dist(o.a, p) <= tol || dist(o.b, p) <= tol) e = Math.max(e, o.thickness / 2);
    }
    return e;
  };
  return { a: ext(w.a), b: ext(w.b) };
}

export function openingCenter(o: Opening, w: Wall): Vec2 {
  return add(w.a, scale(wallDir(w), o.offset));
}

/** Hält Öffnungen innerhalb ihrer Wand. */
export function clampOpening(o: Opening, w: Wall): Opening {
  const L = wallLength(w);
  const width = Math.min(o.width, Math.max(0.1, L - 0.02));
  const offset = Math.min(Math.max(o.offset, width / 2 + 0.01), L - width / 2 - 0.01);
  const height = Math.min(o.height, w.height - o.sill);
  return { ...o, width, offset: Number.isFinite(offset) ? offset : L / 2, height: Math.max(0.1, height) };
}

export type WallPiece = { x0: number; x1: number; y0: number; y1: number };

/**
 * Zerlegt eine Wand in massive Rechteckstücke (lokale Koordinaten: x entlang der Wand
 * ab `a`, y = Höhe), sodass Türen und Fenster als Aussparungen übrig bleiben.
 */
export function wallPieces(w: Wall, openings: Opening[]): WallPiece[] {
  const L = wallLength(w);
  const H = w.height;
  const ops = openings
    .filter((o) => o.wallId === w.id)
    .map((o) => {
      const x0 = Math.max(0, o.offset - o.width / 2);
      const x1 = Math.min(L, o.offset + o.width / 2);
      return { x0, x1, y0: Math.max(0, o.sill), y1: Math.min(H, o.sill + o.height) };
    })
    .filter((o) => o.x1 - o.x0 > 1e-3 && o.y1 - o.y0 > 1e-3)
    .sort((p, q) => p.x0 - q.x0);

  // Unterteilung entlang x an allen Öffnungskanten; in jedem Intervall die freien Höhen bestimmen.
  const xs = Array.from(new Set([0, L, ...ops.flatMap((o) => [o.x0, o.x1])]))
    .filter((x) => x >= 0 && x <= L)
    .sort((p, q) => p - q);
  const pieces: WallPiece[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    if (x1 - x0 < 1e-4) continue;
    const mid = (x0 + x1) / 2;
    const holes = ops
      .filter((o) => o.x0 <= mid && o.x1 >= mid)
      .map((o) => [o.y0, o.y1] as const)
      .sort((p, q) => p[0] - q[0]);
    let y = 0;
    for (const [h0, h1] of holes) {
      if (h0 > y + 1e-4) pieces.push({ x0, x1, y0: y, y1: h0 });
      y = Math.max(y, h1);
    }
    if (H > y + 1e-4) pieces.push({ x0, x1, y0: y, y1: H });
  }
  // Benachbarte Stücke mit gleicher Höhe zusammenfassen (weniger Geometrie).
  const merged: WallPiece[] = [];
  for (const p of pieces) {
    const prev = merged.find((m) => Math.abs(m.x1 - p.x0) < 1e-4 && Math.abs(m.y0 - p.y0) < 1e-4 && Math.abs(m.y1 - p.y1) < 1e-4);
    if (prev) prev.x1 = p.x1;
    else merged.push({ ...p });
  }
  return merged;
}

export function polygonArea(poly: Vec2[]) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export function polygonPerimeter(poly: Vec2[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += dist(poly[i], poly[(i + 1) % poly.length]);
  return s;
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.y - q.x * p.y;
    a += f;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = Math.max(1, poly.length);
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function pointInPolygon(p: Vec2, poly: Vec2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Ecken (Draufsicht) eines Möbels. */
export function furnitureCorners(f: Furniture): Vec2[] {
  const hw = f.size.w / 2;
  const hd = f.size.d / 2;
  // Lokale Achsen: X → (cos r, -sin r), Z → (sin r, cos r)
  const ex = { x: Math.cos(f.rotation), y: -Math.sin(f.rotation) };
  const ez = { x: Math.sin(f.rotation), y: Math.cos(f.rotation) };
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([lx, lz]) => add(f.position, add(scale(ex, lx), scale(ez, lz))));
}

export type Bounds = { min: Vec2; max: Vec2 };

export function projectBounds(p: Pick<Project, 'walls' | 'objects' | 'rooms'>): Bounds | null {
  const pts: Vec2[] = [
    ...p.walls.flatMap((w) => [w.a, w.b]),
    ...p.rooms.flatMap((r) => r.polygon),
    ...p.objects.flatMap(furnitureCorners),
  ];
  if (!pts.length) return null;
  return {
    min: { x: Math.min(...pts.map((q) => q.x)), y: Math.min(...pts.map((q) => q.y)) },
    max: { x: Math.max(...pts.map((q) => q.x)), y: Math.max(...pts.map((q) => q.y)) },
  };
}

export function projectArea(p: Pick<Project, 'rooms'>) {
  return p.rooms.reduce((s, r) => s + polygonArea(r.polygon), 0);
}

/** Räume, die ein Punkt (z. B. Wandmitte) berührt – für Raum-Statistiken. */
export function roomForPoint(p: Vec2, rooms: Room[]): Room | undefined {
  return rooms.find((r) => pointInPolygon(p, r.polygon));
}

// ---------------------------------------------------------------------------
// Bearbeitung
// ---------------------------------------------------------------------------

const SNAP_TOL = 0.05;

/**
 * Verschiebt einen Wandendpunkt. Alle Wandenden und Raumecken, die an derselben Stelle
 * liegen (Toleranz 5 cm), wandern mit. So bleiben Ecken verbunden und Böden passen.
 */
export function moveCorner(p: Project, from: Vec2, to: Vec2, tol = SNAP_TOL): Project {
  const mv = (q: Vec2) => (dist(q, from) <= tol ? { ...to } : q);
  const walls = p.walls.map((w) => ({ ...w, a: mv(w.a), b: mv(w.b) }));
  return {
    ...p,
    walls,
    rooms: p.rooms.map((r) => ({ ...r, polygon: r.polygon.map(mv) })),
    openings: p.openings.map((o) => {
      const w = walls.find((x) => x.id === o.wallId);
      return w ? clampOpening(o, w) : o;
    }),
  };
}

/** Verschiebt eine ganze Wand um `delta`; verbundene Ecken (Wände, Böden) gehen mit. */
export function moveWall(p: Project, wallId: string, delta: Vec2, tol = SNAP_TOL): Project {
  const w = p.walls.find((x) => x.id === wallId);
  if (!w) return p;
  const a0 = w.a;
  const b0 = w.b;
  const a1 = add(a0, delta);
  const b1 = add(b0, delta);
  const mv = (q: Vec2) => (dist(q, a0) <= tol ? { ...a1 } : dist(q, b0) <= tol ? { ...b1 } : q);
  return {
    ...p,
    walls: p.walls.map((x) => (x.id === wallId ? { ...x, a: a1, b: b1 } : { ...x, a: mv(x.a), b: mv(x.b) })),
    rooms: p.rooms.map((r) => ({ ...r, polygon: r.polygon.map(mv) })),
  };
}

/** Setzt die Länge einer Wand; je nach `anchor` bleibt Anfang, Ende oder Mitte stehen. */
export function setWallLength(p: Project, wallId: string, length: number, anchor: 'a' | 'b' | 'center' = 'a'): Project {
  const w = p.walls.find((x) => x.id === wallId);
  if (!w || length <= 0.01) return p;
  const d = wallDir(w);
  const L = wallLength(w);
  let next = p;
  if (anchor === 'a') next = moveCorner(next, w.b, add(w.a, scale(d, length)));
  else if (anchor === 'b') next = moveCorner(next, w.a, sub(w.b, scale(d, length)));
  else {
    const delta = (length - L) / 2;
    next = moveCorner(next, w.a, sub(w.a, scale(d, delta)));
    const w2 = next.walls.find((x) => x.id === wallId)!;
    next = moveCorner(next, w2.b, add(w2.b, scale(d, delta)));
  }
  return next;
}

/** Verschiebt/dreht alle Elemente einer Gruppe (Scan) um `pivot`. */
export function transformGroup(p: Project, group: string, delta: Vec2, angle: number, pivot: Vec2): Project {
  const tf = (q: Vec2) => add(rotateAround(q, pivot, angle), delta);
  return {
    ...p,
    walls: p.walls.map((w) => (w.group === group ? { ...w, a: tf(w.a), b: tf(w.b) } : w)),
    rooms: p.rooms.map((r) => (r.group === group ? { ...r, polygon: r.polygon.map(tf) } : r)),
    // Plan-Drehung um +angle entspricht Objektdrehung um -angle (siehe model.ts).
    objects: p.objects.map((o) =>
      o.group === group ? { ...o, position: tf(o.position), rotation: normAngle(o.rotation - angle) } : o,
    ),
  };
}

export function groupCenter(p: Project, group: string): Vec2 {
  const pts = [
    ...p.walls.filter((w) => w.group === group).flatMap((w) => [w.a, w.b]),
    ...p.objects.filter((o) => o.group === group).map((o) => o.position),
  ];
  if (!pts.length) return { x: 0, y: 0 };
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

export function deleteWall(p: Project, wallId: string): Project {
  return { ...p, walls: p.walls.filter((w) => w.id !== wallId), openings: p.openings.filter((o) => o.wallId !== wallId) };
}

/** Teilt eine Wand am Parameter t (0…1); Öffnungen werden passend verteilt. */
export function splitWall(p: Project, wallId: string, t: number, newId: string): Project {
  const w = p.walls.find((x) => x.id === wallId);
  if (!w || t <= 0.02 || t >= 0.98) return p;
  const m = lerp(w.a, w.b, t);
  const L1 = wallLength(w) * t;
  const w1: Wall = { ...w, b: m };
  const w2: Wall = { ...w, id: newId, a: m };
  return {
    ...p,
    walls: p.walls.flatMap((x) => (x.id === wallId ? [w1, w2] : [x])),
    openings: p.openings.map((o) =>
      o.wallId !== wallId ? o : o.offset <= L1 ? clampOpening(o, w1) : clampOpening({ ...o, wallId: newId, offset: o.offset - L1 }, w2),
    ),
  };
}

/** Rastet einen Punkt an vorhandenen Ecken ein, sonst an einem Winkelraster relativ zu `from`. */
export function snapPoint(p: Vec2, corners: Vec2[], from?: Vec2, opts: { tol?: number; angleStepDeg?: number; grid?: number } = {}): Vec2 {
  const tol = opts.tol ?? 0.15;
  let best: Vec2 | null = null;
  let bestD = tol;
  for (const c of corners) {
    const d = dist(p, c);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  if (best) return { ...best };
  let q = p;
  if (from && opts.angleStepDeg) {
    const step = (opts.angleStepDeg * Math.PI) / 180;
    const d = sub(p, from);
    const ang = Math.round(Math.atan2(d.y, d.x) / step) * step;
    const l = len(d);
    q = add(from, { x: Math.cos(ang) * l, y: Math.sin(ang) * l });
  }
  if (opts.grid) {
    const g = opts.grid;
    if (from) {
      const d = sub(q, from);
      const l = Math.round(len(d) / g) * g;
      q = add(from, scale(norm(d), l));
    } else q = { x: Math.round(q.x / g) * g, y: Math.round(q.y / g) * g };
  }
  return q;
}

export function allCorners(p: Project, exceptWall?: string): Vec2[] {
  return p.walls.filter((w) => w.id !== exceptWall).flatMap((w) => [w.a, w.b]);
}

// ---------------------------------------------------------------------------
// Grundriss-Overlay
// ---------------------------------------------------------------------------

/** Bildpixel → Welt (Draufsicht). */
export function planToWorld(plan: Pick<PlanOverlay, 'origin' | 'rotation' | 'scale'>, px: Vec2): Vec2 {
  return add(plan.origin, rotate(scale(px, plan.scale), plan.rotation));
}

/** Welt → Bildpixel. */
export function worldToPlan(plan: Pick<PlanOverlay, 'origin' | 'rotation' | 'scale'>, w: Vec2): Vec2 {
  return scale(rotate(sub(w, plan.origin), -plan.rotation), 1 / plan.scale);
}

/**
 * Kalibrierung: zwei Bildpunkte mit bekanntem Abstand (Meter).
 * Die Weltlage des ersten Punkts bleibt erhalten, damit der Plan nicht springt.
 */
export function calibratePlan(plan: PlanOverlay, p1: Vec2, p2: Vec2, meters: number): PlanOverlay {
  const px = dist(p1, p2);
  if (px < 1 || meters <= 0) return plan;
  const newScale = meters / px;
  const anchorWorld = planToWorld(plan, p1);
  const next = { ...plan, scale: newScale, calibrated: true };
  const moved = planToWorld(next, p1);
  return { ...next, origin: add(next.origin, sub(anchorWorld, moved)) };
}

/** Starre 2D-Transformation (Drehung um den Ursprung, dann Verschiebung), die P bestmöglich auf Q legt. */
export function bestRigid(P: Vec2[], Q: Vec2[]): { angle: number; t: Vec2 } {
  const n = P.length;
  if (!n) return { angle: 0, t: { x: 0, y: 0 } };
  const pc = scale(P.reduce(add, { x: 0, y: 0 }), 1 / n);
  const qc = scale(Q.reduce(add, { x: 0, y: 0 }), 1 / n);
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const p = sub(P[i], pc);
    const q = sub(Q[i], qc);
    sxx += p.x * q.x + p.y * q.y;
    sxy += p.x * q.y - p.y * q.x;
  }
  const angle = Math.atan2(sxy, sxx);
  return { angle, t: sub(qc, rotate(pc, angle)) };
}

function sampleSegment(a: Vec2, b: Vec2, step: number): Vec2[] {
  const n = Math.max(1, Math.ceil(dist(a, b) / step));
  return Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
}

/**
 * Richtet den Plan automatisch an den gescannten Wänden aus (Iterative Closest Point).
 * Voraussetzung: Plan ist kalibriert, Soll-Wände sind abgezeichnet und grob vorpositioniert
 * (ca. 0,5–1 m, < 20°).
 */
export function autoAlignPlan(plan: PlanOverlay, walls: Wall[], iterations = 40): { plan: PlanOverlay; rms: number } {
  if (!plan.calibrated || !plan.refLines.length || !walls.length) return { plan, rms: NaN };
  const srcPx = plan.refLines.flatMap((l) => sampleSegment(l.a, l.b, 0.1 / plan.scale));
  let cur = plan;
  let rms = NaN;
  for (let it = 0; it < iterations; it++) {
    const maxD = Math.max(0.15, 1.5 * (1 - it / iterations));
    const P: Vec2[] = [];
    const Q: Vec2[] = [];
    let sq = 0;
    for (const px of srcPx) {
      const w = planToWorld(cur, px);
      let best: { point: Vec2; d: number } | null = null;
      for (const wall of walls) {
        const c = closestOnSegment(w, wall.a, wall.b);
        if (!best || c.d < best.d) best = c;
      }
      if (best && best.d <= maxD) {
        P.push(w);
        Q.push(best.point);
        sq += best.d * best.d;
      }
    }
    if (P.length < 3) break;
    rms = Math.sqrt(sq / P.length);
    const { angle, t } = bestRigid(P, Q);
    cur = { ...cur, origin: add(rotate(cur.origin, angle), t), rotation: normAngle(cur.rotation + angle) };
    if (Math.abs(angle) < 1e-6 && len(t) < 1e-5) break;
  }
  return { plan: cur, rms };
}

export type WallDeviation = {
  wallId: string;
  refId: string | null;
  /** Ist-Länge (Scan). */
  length: number;
  /**
   * Soll-Länge laut Plan: Abstand der Knotenpunkte auf der Soll-Linie (ihre Enden und die Stellen,
   * an denen andere Soll-Wände anstoßen), die den Wandenden am nächsten liegen. null, wenn unklar.
   */
  refLength: number | null;
  /** Mittlerer Abstand der Wand zur Soll-Linie (Meter). */
  offset: number | null;
  /** Winkelabweichung in Grad. */
  angleDeg: number | null;
};

type WorldRef = { id: string; a: Vec2; b: Vec2 };

/** Knotenpunkte (Parameter in Metern ab `r.a`) auf einer Soll-Linie: Enden und Anschlüsse anderer Soll-Wände. */
function refNodes(r: WorldRef, refs: WorldRef[]): number[] {
  const L = dist(r.a, r.b);
  const dir = norm(sub(r.b, r.a));
  const nodes = [0, L];
  for (const o of refs) {
    if (o.id === r.id || lineAngleDiff(r.a, r.b, o.a, o.b) < (20 * Math.PI) / 180) continue;
    // Schnittpunkt der beiden Geraden
    const od = norm(sub(o.b, o.a));
    const den = cross(dir, od);
    if (Math.abs(den) < 1e-9) continue;
    const t = cross(sub(o.a, r.a), od) / den;
    if (t < -0.05 || t > L + 0.05) continue;
    const x = add(r.a, scale(dir, t));
    if (closestOnSegment(x, o.a, o.b).d > 0.3) continue;
    nodes.push(Math.max(0, Math.min(L, t)));
  }
  return nodes.sort((p, q) => p - q);
}

/** Ordnet jeder gescannten Wand die passendste Soll-Linie zu und misst die Abweichung. */
export function compareWithPlan(plan: PlanOverlay, walls: Wall[]): WallDeviation[] {
  if (!plan.calibrated) return walls.map((w) => ({ wallId: w.id, refId: null, length: wallLength(w), refLength: null, offset: null, angleDeg: null }));
  const refs: WorldRef[] = plan.refLines.map((l: RefLine) => ({ id: l.id, a: planToWorld(plan, l.a), b: planToWorld(plan, l.b) }));
  const nodeCache = new Map<string, number[]>();
  return walls.map((w) => {
    const L = wallLength(w);
    let best: { r: (typeof refs)[number]; score: number; off: number; ang: number } | null = null;
    for (const r of refs) {
      const ang = lineAngleDiff(w.a, w.b, r.a, r.b);
      if (ang > (12 * Math.PI) / 180) continue;
      const da = Math.abs(signedLineDistance(w.a, r.a, r.b));
      const db = Math.abs(signedLineDistance(w.b, r.a, r.b));
      const off = (da + db) / 2;
      if (off > 0.6) continue;
      // Überlappung entlang der Soll-Linie
      const dir = norm(sub(r.b, r.a));
      const rl = dist(r.a, r.b);
      const ta = dot(sub(w.a, r.a), dir);
      const tb = dot(sub(w.b, r.a), dir);
      const ov = Math.max(0, Math.min(rl, Math.max(ta, tb)) - Math.max(0, Math.min(ta, tb)));
      if (ov < 0.3 * Math.min(L, rl)) continue;
      const score = off + ang + Math.abs(rl - L) * 0.2;
      if (!best || score < best.score) best = { r, score, off, ang };
    }
    if (!best) return { wallId: w.id, refId: null, length: L, refLength: null, offset: null, angleDeg: null };
    const r = best.r;
    if (!nodeCache.has(r.id)) nodeCache.set(r.id, refNodes(r, refs));
    const nodes = nodeCache.get(r.id)!;
    const dir = norm(sub(r.b, r.a));
    const snapTol = Math.max(0.5, 0.25 * L);
    const nearest = (t: number) => {
      let bestN: number | null = null;
      for (const n of nodes) if (Math.abs(n - t) <= snapTol && (bestN == null || Math.abs(n - t) < Math.abs(bestN - t))) bestN = n;
      return bestN;
    };
    const na = nearest(dot(sub(w.a, r.a), dir));
    const nb = nearest(dot(sub(w.b, r.a), dir));
    const refLength = na != null && nb != null && na !== nb ? Math.abs(nb - na) : null;
    return {
      wallId: w.id,
      refId: r.id,
      length: L,
      refLength,
      offset: best.off,
      angleDeg: (best.ang * 180) / Math.PI,
    };
  });
}

/** Bewertung einer Abweichung (Meter) als Ampel. */
export function deviationLevel(m: number | null): 'ok' | 'warn' | 'bad' | 'none' {
  if (m == null) return 'none';
  const a = Math.abs(m);
  return a <= 0.03 ? 'ok' : a <= 0.1 ? 'warn' : 'bad';
}

// ---------------------------------------------------------------------------
// Formatierung
// ---------------------------------------------------------------------------

const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmtM = (m: number) => `${nf2.format(m)} m`;
/** Zentimeter mit einer Nachkommastelle; kleine negative Werte nicht als „-0,0“. */
export const fmtCm = (m: number) => `${nf1.format(Math.abs(m) < 0.0005 ? 0 : m * 100)} cm`;
export const fmtM2 = (m2: number) => `${nf2.format(m2)} m²`;
export const fmtDeg = (d: number) => `${nf1.format(d)}°`;
