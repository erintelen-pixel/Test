import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';

import {
  add,
  allCorners,
  clampOpening,
  deviationLevel,
  dist,
  dot,
  fmtCm,
  fmtM,
  fmtM2,
  furnitureCorners,
  groupCenter,
  moveCorner,
  moveWall,
  normAngle,
  openingCenter,
  planToWorld,
  polygonArea,
  polygonCentroid,
  projectBounds,
  scale,
  snapPoint,
  sub,
  transformGroup,
  wallDir,
  wallEndExtensions,
  wallLength,
  wallNormal,
  worldToPlan,
  type WallDeviation,
} from '@/lib/geometry';
import { useLatest } from '@/hooks/use-latest';
import { CATEGORY_COLORS, CATEGORY_LABELS, uid, type PlanOverlay, type Project, type Vec2, type Wall } from '@/lib/model';

import type { DocOps, Mode, Sel, Tool } from './types';

type View = { cx: number; cy: number; z: number };

type Drag =
  | { kind: 'pan'; start: Vec2; view: View; moved: boolean; fromElement?: boolean }
  | { kind: 'corner'; from: Vec2; other: Vec2; base: Project; started: boolean }
  | { kind: 'wall'; id: string; start: Vec2; base: Project; started: boolean }
  | { kind: 'opening'; id: string; base: Project; started: boolean }
  | { kind: 'object'; id: string; grab: Vec2; base: Project; started: boolean }
  | { kind: 'rotate'; id: string; base: Project; started: boolean }
  | { kind: 'refEnd'; id: string; end: 'a' | 'b'; base: Project; started: boolean }
  | { kind: 'plan'; start: Vec2; base: Project; rotate: boolean; started: boolean }
  | { kind: 'scan'; group: string; start: Vec2; base: Project; rotate: boolean; started: boolean };

export type PlanViewProps = {
  doc: Project;
  mode: Mode;
  tool: Tool;
  setTool: (t: Tool) => void;
  selection: Sel;
  onSelect: (s: Sel) => void;
  ops: DocOps;
  deviations: Map<string, WallDeviation> | null;
  showPlan: boolean;
  /** Wird erhöht, um auf den Inhalt zu zoomen. */
  fitSignal: number;
  /** Kalibrierpunkte (Bildpixel) → Editor fragt den Abstand ab. */
  onCalibrationPoints: (pts: [Vec2, Vec2]) => void;
  onMeasure: (m: number | null) => void;
  /** Erhält die aktuelle Ansichtsmitte (für neu eingefügte Möbel). */
  centerRef?: { current: Vec2 };
};

const GRID_STEP = 0.01;
const ANGLE_STEP = 15;

/** Plan mit effektivem Maßstab (vor der Kalibrierung geschätzt). */
function planGeom(plan: PlanOverlay) {
  return { origin: plan.origin, rotation: plan.rotation, scale: plan.scale || 0.01 };
}

export default function PlanView(props: PlanViewProps) {
  const { doc, mode, tool, selection, ops } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>({ cx: 4, cy: 2, z: 60 });
  const viewRef = useLatest(view);
  const centerRef = props.centerRef;
  useEffect(() => {
    if (centerRef) centerRef.current = { x: view.cx, y: view.cy };
  }, [centerRef, view.cx, view.cy]);
  const drag = useRef<Drag | null>(null);
  const pointers = useRef(new Map<number, Vec2>());
  const pinch = useRef<{ d: number; mid: Vec2; view: View } | null>(null);
  const [hover, setHover] = useState<Vec2 | null>(null);
  /** Laufende Polylinie der Werkzeuge Wand / Raum / Messen / Kalibrieren / Abzeichnen (Weltkoordinaten). */
  const [chain, setChain] = useState<Vec2[]>([]);
  const [measure, setMeasure] = useState<[Vec2, Vec2] | null>(null);
  const docRef = useLatest(doc);

  const showPlanImage = !!doc.plan && (mode === 'compare' || props.showPlan);

  // Größe beobachten
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(50, r.width), h: Math.max(50, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auf Inhalt zoomen
  const fit = useCallback(() => {
    const d = docRef.current;
    const b = projectBounds(d);
    const pts: Vec2[] = b ? [b.min, b.max] : [];
    if (d.plan && (mode === 'compare' || props.showPlan)) {
      const g = planGeom(d.plan);
      for (const px of [
        { x: 0, y: 0 },
        { x: d.plan.width, y: 0 },
        { x: 0, y: d.plan.height },
        { x: d.plan.width, y: d.plan.height },
      ])
        pts.push(planToWorld(g, px));
    }
    if (!pts.length) return setView({ cx: 0, cy: 0, z: 60 });
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const el = svgRef.current?.getBoundingClientRect();
    const w = el?.width || size.w;
    const h = el?.height || size.h;
    const z = Math.min(w / Math.max(1, maxX - minX + 1.2), h / Math.max(1, maxY - minY + 1.2));
    setView({ cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, z: Math.max(5, Math.min(400, z)) });
  }, [mode, props.showPlan, size.w, size.h, docRef]);

  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fitSignal, doc.id]);

  // Werkzeugwechsel setzt laufende Eingaben zurück (Zustand beim Rendern anpassen)
  const [prevTool, setPrevTool] = useState(tool);
  if (tool !== prevTool) {
    setPrevTool(tool);
    setChain([]);
    if (tool !== 'measure') setMeasure(null);
  }

  const toWorld = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const r = svgRef.current!.getBoundingClientRect();
      const v = viewRef.current;
      return { x: (clientX - r.left - r.width / 2) / v.z + v.cx, y: (clientY - r.top - r.height / 2) / v.z + v.cy };
    },
    [viewRef],
  );

  // Mausrad-Zoom (nicht-passiver Listener, damit die Seite nicht scrollt)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const w = toWorld(e.clientX, e.clientY);
      const v = viewRef.current;
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      const z = Math.max(5, Math.min(1500, v.z * f));
      // Punkt unter dem Cursor bleibt stehen
      setView({ z, cx: w.x - ((w.x - v.cx) * v.z) / z, cy: w.y - ((w.y - v.cy) * v.z) / z });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [toWorld, viewRef]);

  // Escape beendet Polylinien
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChain([]);
      if (e.key === 'Enter' && tool === 'room') finishRoom();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const snapTol = 14 / view.z;
  const corners = useMemo(() => allCorners(doc), [doc]);
  const refCorners = useMemo(() => {
    if (!doc.plan) return [];
    const g = planGeom(doc.plan);
    return doc.plan.refLines.flatMap((l) => [planToWorld(g, l.a), planToWorld(g, l.b)]);
  }, [doc.plan]);

  const snapForTool = (w: Vec2, from?: Vec2) => {
    if (tool === 'trace' || tool === 'calibrate') return snapPoint(w, refCorners, from, { tol: snapTol, angleStepDeg: tool === 'trace' ? ANGLE_STEP : undefined });
    if (tool === 'measure') return snapPoint(w, [...corners, ...doc.rooms.flatMap((r) => r.polygon)], undefined, { tol: snapTol });
    return snapPoint(w, [...corners, ...doc.rooms.flatMap((r) => r.polygon)], from, { tol: snapTol, angleStepDeg: ANGLE_STEP, grid: GRID_STEP });
  };

  // ---------------------------------------------------------------------------
  // Werkzeuge (Klick auf freie Fläche)
  // ---------------------------------------------------------------------------

  function finishRoom() {
    if (chain.length >= 3) {
      const d = docRef.current;
      const id = uid('r');
      ops.edit({ ...d, rooms: [...d.rooms, { id, group: 'manuell', name: `Raum ${d.rooms.length + 1}`, polygon: chain }] });
      props.onSelect({ kind: 'room', id });
    }
    setChain([]);
  }

  function toolClick(w: Vec2) {
    const d = docRef.current;
    const last = chain[chain.length - 1];
    const p = snapForTool(w, last);
    switch (tool) {
      case 'wall': {
        if (!last) return setChain([p]);
        if (dist(p, last) < 0.05) return setChain([]); // Doppelklick auf denselben Punkt beendet
        const wall: Wall = { id: uid('w'), group: 'manuell', a: last, b: p, height: d.walls[0]?.height ?? 2.5, thickness: 0.12 };
        ops.edit({ ...d, walls: [...d.walls, wall] });
        // Beendet, wenn an den Startpunkt oder eine bestehende Ecke angeschlossen wurde
        const closed = chain.length > 1 && dist(p, chain[0]) < 0.01;
        return setChain(closed ? [] : [...chain, p]);
      }
      case 'room': {
        if (chain.length >= 3 && dist(p, chain[0]) < snapTol * 1.5) return finishRoom();
        return setChain([...chain, p]);
      }
      case 'measure': {
        if (!last || measure) {
          setMeasure(null);
          props.onMeasure(null);
          return setChain([p]);
        }
        setMeasure([last, p]);
        props.onMeasure(dist(last, p));
        return setChain([]);
      }
      case 'calibrate': {
        if (!d.plan) return;
        if (!last) return setChain([p]);
        const g = planGeom(d.plan);
        props.onCalibrationPoints([worldToPlan(g, last), worldToPlan(g, p)]);
        return setChain([]);
      }
      case 'trace': {
        if (!d.plan) return;
        if (!last) return setChain([p]);
        if (dist(p, last) < 0.03) return setChain([]);
        const g = planGeom(d.plan);
        const line = { id: uid('ref'), a: worldToPlan(g, last), b: worldToPlan(g, p) };
        ops.edit({ ...d, plan: { ...d.plan, refLines: [...d.plan.refLines, line] } });
        return setChain([p]);
      }
      default:
        props.onSelect(null);
    }
  }

  // ---------------------------------------------------------------------------
  // Zeiger
  // ---------------------------------------------------------------------------

  function capture(e: RPointerEvent) {
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignorieren */
    }
  }

  function onBackgroundDown(e: RPointerEvent) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    capture(e);
    if (pointers.current.size === 2) {
      // Pinch-Zoom: laufenden Zug abbrechen
      drag.current = null;
      const [p1, p2] = [...pointers.current.values()];
      pinch.current = { d: dist(p1, p2), mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, view: viewRef.current };
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    const d = docRef.current;
    if (tool === 'movePlan' || tool === 'rotatePlan') {
      if (d.plan) drag.current = { kind: 'plan', start: w, base: d, rotate: tool === 'rotatePlan', started: false };
      return;
    }
    if ((tool === 'moveScan' || tool === 'rotateScan') && selection?.kind === 'scan') {
      const scan = d.scans.find((s) => s.id === selection.id);
      if (scan) drag.current = { kind: 'scan', group: scan.group, start: w, base: d, rotate: tool === 'rotateScan', started: false };
      return;
    }
    drag.current = { kind: 'pan', start: { x: e.clientX, y: e.clientY }, view: viewRef.current, moved: false };
  }

  /** Start eines Zuges auf einem Element. Gibt false zurück, wenn das Werkzeug das Element ignoriert. */
  function startDrag(e: RPointerEvent, make: () => Drag | null, sel: Sel) {
    if (tool !== 'select') return; // Andere Werkzeuge: Klick geht an die Fläche
    e.stopPropagation();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    capture(e);
    props.onSelect(sel);
    drag.current = make();
  }

  /** Ziehen auf einer Fläche (Raum, Soll-Linie) verschiebt die Ansicht. */
  const panFrom = (e: RPointerEvent): Drag => ({ kind: 'pan', start: { x: e.clientX, y: e.clientY }, view: viewRef.current, moved: false, fromElement: true });

  function onMove(e: RPointerEvent) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) {
      const [p1, p2] = [...pointers.current.values()];
      const dNow = dist(p1, p2);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const v0 = pinch.current.view;
      const z = Math.max(5, Math.min(1500, (v0.z * dNow) / Math.max(1, pinch.current.d)));
      const r = svgRef.current!.getBoundingClientRect();
      // Weltpunkt unter der Anfangsmitte
      const wx = (pinch.current.mid.x - r.left - r.width / 2) / v0.z + v0.cx;
      const wy = (pinch.current.mid.y - r.top - r.height / 2) / v0.z + v0.cy;
      setView({ z, cx: wx - (mid.x - r.left - r.width / 2) / z, cy: wy - (mid.y - r.top - r.height / 2) / z });
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    const dr = drag.current;
    if (!dr) {
      if (tool !== 'select') setHover(snapForTool(w, chain[chain.length - 1]));
      return;
    }
    if (dr.kind === 'pan') {
      const dx = e.clientX - dr.start.x;
      const dy = e.clientY - dr.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) dr.moved = true;
      setView({ ...dr.view, cx: dr.view.cx - dx / dr.view.z, cy: dr.view.cy - dy / dr.view.z });
      return;
    }
    if (!dr.started) {
      ops.begin();
      dr.started = true;
    }
    const base = dr.base;
    switch (dr.kind) {
      case 'corner': {
        const others = allCorners(base).filter((q) => dist(q, dr.from) > 0.05);
        const target = snapPoint(w, others, dr.other, { tol: snapTol, angleStepDeg: ANGLE_STEP, grid: GRID_STEP });
        ops.update(moveCorner(base, dr.from, target));
        break;
      }
      case 'wall': {
        const wall = base.walls.find((x) => x.id === dr.id);
        if (!wall) return;
        const n = wallNormal(wall);
        const k = Math.round(dot(sub(w, dr.start), n) / GRID_STEP) * GRID_STEP;
        ops.update(moveWall(base, dr.id, scale(n, k)));
        break;
      }
      case 'opening': {
        const o = base.openings.find((x) => x.id === dr.id);
        const wall = o && base.walls.find((x) => x.id === o.wallId);
        if (!o || !wall) return;
        const offset = Math.round(dot(sub(w, wall.a), wallDir(wall)) / GRID_STEP) * GRID_STEP;
        ops.update({ ...base, openings: base.openings.map((x) => (x.id === o.id ? clampOpening({ ...x, offset }, wall) : x)) });
        break;
      }
      case 'object': {
        const pos = sub(w, dr.grab);
        const snapped = { x: Math.round(pos.x / GRID_STEP) * GRID_STEP, y: Math.round(pos.y / GRID_STEP) * GRID_STEP };
        ops.update({ ...base, objects: base.objects.map((x) => (x.id === dr.id ? { ...x, position: snapped } : x)) });
        break;
      }
      case 'rotate': {
        const f = base.objects.find((x) => x.id === dr.id);
        if (!f) return;
        const v = sub(w, f.position);
        let r = Math.atan2(v.x, v.y);
        if (!e.altKey) r = (Math.round((r * 180) / Math.PI / 5) * 5 * Math.PI) / 180;
        ops.update({ ...base, objects: base.objects.map((x) => (x.id === dr.id ? { ...x, rotation: normAngle(r) } : x)) });
        break;
      }
      case 'refEnd': {
        if (!base.plan) return;
        const g = planGeom(base.plan);
        const line = base.plan.refLines.find((l) => l.id === dr.id);
        if (!line) return;
        const otherW = planToWorld(g, dr.end === 'a' ? line.b : line.a);
        const others = base.plan.refLines.flatMap((l) => (l.id === dr.id ? [] : [l.a, l.b])).map((q) => planToWorld(g, q));
        const target = worldToPlan(g, snapPoint(w, others, otherW, { tol: snapTol, angleStepDeg: ANGLE_STEP }));
        ops.update({
          ...base,
          plan: { ...base.plan, refLines: base.plan.refLines.map((l) => (l.id === dr.id ? { ...l, [dr.end]: target } : l)) },
        });
        break;
      }
      case 'plan': {
        const plan = base.plan;
        if (!plan) return;
        if (dr.rotate) {
          const g = planGeom(plan);
          const c = planToWorld(g, { x: plan.width / 2, y: plan.height / 2 });
          const a0 = Math.atan2(dr.start.y - c.y, dr.start.x - c.x);
          const a1 = Math.atan2(w.y - c.y, w.x - c.x);
          let da = a1 - a0;
          if (!e.altKey) da = Math.round((da * 1800) / Math.PI) * (Math.PI / 1800); // 0,1°-Schritte
          const origin = add(c, rotateVec(sub(plan.origin, c), da));
          ops.update({ ...base, plan: { ...plan, origin, rotation: normAngle(plan.rotation + da) } });
        } else {
          ops.update({ ...base, plan: { ...plan, origin: add(plan.origin, sub(w, dr.start)) } });
        }
        break;
      }
      case 'scan': {
        if (dr.rotate) {
          const c = groupCenter(base, dr.group);
          const a0 = Math.atan2(dr.start.y - c.y, dr.start.x - c.x);
          const a1 = Math.atan2(w.y - c.y, w.x - c.x);
          let da = a1 - a0;
          if (!e.altKey) da = Math.round((da * 360) / Math.PI) * (Math.PI / 360); // 0,5°-Schritte
          ops.update(transformGroup(base, dr.group, { x: 0, y: 0 }, da, c));
        } else {
          const delta = sub(w, dr.start);
          ops.update(transformGroup(base, dr.group, { x: Math.round(delta.x * 100) / 100, y: Math.round(delta.y * 100) / 100 }, 0, { x: 0, y: 0 }));
        }
        break;
      }
    }
  }

  function onUp(e: RPointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const dr = drag.current;
    if (pointers.current.size === 0) drag.current = null;
    if (dr?.kind === 'pan' && !dr.moved && !dr.fromElement) {
      toolClick(toWorld(e.clientX, e.clientY));
    }
  }

  // ---------------------------------------------------------------------------
  // Darstellung
  // ---------------------------------------------------------------------------

  const z = view.z;
  const px = (n: number) => n / z; // Bildschirmpixel → Meter
  const sel = selection;
  const isSel = (kind: string, id: string) => sel?.kind === kind && sel.id === id;
  const selScanGroup = sel?.kind === 'scan' ? doc.scans.find((s) => s.id === sel.id)?.group : undefined;
  const transform = `translate(${size.w / 2} ${size.h / 2}) scale(${z}) translate(${-view.cx} ${-view.cy})`;

  const plan = doc.plan;
  const pg = plan ? planGeom(plan) : null;

  const wallQuad = (w: Wall) => {
    const n = wallNormal(w);
    const d = wallDir(w);
    const t = Math.max(w.thickness, px(3)) / 2;
    const ext = wallEndExtensions(w, doc.walls);
    const a = sub(w.a, scale(d, ext.a));
    const b = add(w.b, scale(d, ext.b));
    return [add(a, scale(n, t)), add(b, scale(n, t)), sub(b, scale(n, t)), sub(a, scale(n, t))];
  };
  const pts = (ps: Vec2[]) => ps.map((p) => `${p.x},${p.y}`).join(' ');

  const devColor = { ok: '#16a34a', warn: '#f59e0b', bad: '#dc2626', none: '#64748b' } as const;

  const cursor =
    tool === 'select' ? 'default' : tool === 'movePlan' || tool === 'moveScan' ? 'move' : tool === 'rotatePlan' || tool === 'rotateScan' ? 'grab' : 'crosshair';

  const last = chain[chain.length - 1];

  return (
    <svg
      ref={svgRef}
      className="plan-svg"
      style={{ cursor }}
      onPointerDown={onBackgroundDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={() => (tool === 'room' ? finishRoom() : setChain([]))}>
      <defs>
        <pattern id="grid1" width={1} height={1} patternUnits="userSpaceOnUse">
          <path d="M 1 0 L 0 0 0 1" fill="none" stroke="var(--grid)" strokeWidth={px(1)} />
        </pattern>
      </defs>
      <g transform={transform}>
        <rect
          x={view.cx - size.w / z}
          y={view.cy - size.h / z}
          width={(2 * size.w) / z}
          height={(2 * size.h) / z}
          fill={z > 12 ? 'url(#grid1)' : 'none'}
        />

        {/* Grundriss-Bild */}
        {showPlanImage && plan && pg && (
          <g transform={`translate(${pg.origin.x} ${pg.origin.y}) rotate(${(pg.rotation * 180) / Math.PI}) scale(${pg.scale})`} pointerEvents="none">
            <image href={plan.image} x={0} y={0} width={plan.width} height={plan.height} opacity={plan.opacity} preserveAspectRatio="none" />
            <rect x={0} y={0} width={plan.width} height={plan.height} fill="none" stroke="#94a3b8" strokeWidth={1 / pg.scale / z} strokeDasharray={`${6 / pg.scale / z} ${4 / pg.scale / z}`} />
          </g>
        )}

        {/* Räume */}
        {doc.rooms.map((r) => {
          const selected = isSel('room', r.id) || (selScanGroup && r.group === selScanGroup);
          return (
            <polygon
              key={r.id}
              points={pts(r.polygon)}
              className={`room ${selected ? 'selected' : ''}`}
              fillOpacity={showPlanImage ? 0.35 : 1}
              onPointerDown={(e) => startDrag(e, () => panFrom(e), { kind: 'room', id: r.id })}
            />
          );
        })}

        {/* Möbel */}
        {doc.objects.map((f) => {
          const c = furnitureCorners(f);
          const selected = isSel('object', f.id) || (selScanGroup && f.group === selScanGroup);
          return (
            <polygon
              key={f.id}
              points={pts(c)}
              fill={f.color ?? CATEGORY_COLORS[f.category]}
              fillOpacity={0.55}
              stroke={selected ? '#ff7a00' : '#475569'}
              strokeWidth={selected ? 2.5 : 1}
              vectorEffect="non-scaling-stroke"
              onPointerDown={(e) => startDrag(e, () => ({ kind: 'object', id: f.id, grab: sub(toWorld(e.clientX, e.clientY), f.position), base: docRef.current, started: false }), { kind: 'object', id: f.id })}
            />
          );
        })}

        {/* Wände */}
        {doc.walls.map((w) => {
          const dev = props.deviations?.get(w.id);
          const lvl =
            mode === 'compare' && dev
              ? dev.refId
                ? deviationLevel(Math.max(Math.abs(dev.offset ?? 0), Math.abs(dev.length - (dev.refLength ?? dev.length))))
                : 'none'
              : null;
          const selected = isSel('wall', w.id) || (selScanGroup && w.group === selScanGroup);
          return (
            <g key={w.id} onPointerDown={(e) => startDrag(e, () => ({ kind: 'wall', id: w.id, start: toWorld(e.clientX, e.clientY), base: docRef.current, started: false }), { kind: 'wall', id: w.id })}>
              <polygon points={pts(wallQuad(w))} className={`wall ${selected ? 'selected' : ''}`} style={lvl ? { fill: devColor[lvl] } : undefined} />
              {/* breitere, unsichtbare Trefferfläche für Finger */}
              <line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="transparent" strokeWidth={18} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}

        {/* Öffnungen */}
        {doc.openings.map((o) => {
          const w = doc.walls.find((x) => x.id === o.wallId);
          if (!w) return null;
          const c = openingCenter(o, w);
          const d = wallDir(w);
          const n = wallNormal(w);
          const a = sub(c, scale(d, o.width / 2));
          const b = add(c, scale(d, o.width / 2));
          const t = Math.max(w.thickness, px(3)) / 2 + px(0.5);
          const selected = isSel('opening', o.id);
          const stroke = selected ? '#ff7a00' : o.type === 'window' ? '#2563eb' : '#334155';
          return (
            <g key={o.id} onPointerDown={(e) => startDrag(e, () => ({ kind: 'opening', id: o.id, base: docRef.current, started: false }), { kind: 'opening', id: o.id })}>
              <polygon points={pts([add(a, scale(n, t)), add(b, scale(n, t)), sub(b, scale(n, t)), sub(a, scale(n, t))])} fill="var(--bg-plan)" />
              {o.type === 'window' && (
                <>
                  <line x1={a.x + n.x * t * 0.4} y1={a.y + n.y * t * 0.4} x2={b.x + n.x * t * 0.4} y2={b.y + n.y * t * 0.4} stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  <line x1={a.x - n.x * t * 0.4} y1={a.y - n.y * t * 0.4} x2={b.x - n.x * t * 0.4} y2={b.y - n.y * t * 0.4} stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                </>
              )}
              {o.type === 'door' && (
                <>
                  <line x1={a.x} y1={a.y} x2={a.x + n.x * o.width} y2={a.y + n.y * o.width} stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  <path
                    d={`M ${a.x + n.x * o.width} ${a.y + n.y * o.width} A ${o.width} ${o.width} 0 0 ${d.x * n.y - d.y * n.x > 0 ? 0 : 1} ${b.x} ${b.y}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={1}
                    strokeDasharray="5 4"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
              {o.type === 'opening' && (
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={stroke} strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
              )}
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={18} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}

        {/* Soll-Linien vom Plan */}
        {mode === 'compare' && plan && pg &&
          plan.refLines.map((l) => {
            const a = planToWorld(pg, l.a);
            const b = planToWorld(pg, l.b);
            const selected = isSel('ref', l.id);
            return (
              <g key={l.id} onPointerDown={(e) => startDrag(e, () => panFrom(e), { kind: 'ref', id: l.id })}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={selected ? '#ff7a00' : '#d946ef'} strokeWidth={selected ? 3 : 2} strokeDasharray="8 5" vectorEffect="non-scaling-stroke" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={16} vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}

        {/* Beschriftungen */}
        <g className="labels" pointerEvents="none" fontSize={px(12)}>
          {doc.rooms.map((r) => {
            const c = polygonCentroid(r.polygon);
            return (
              <g key={r.id}>
                <text x={c.x} y={c.y - px(4)} textAnchor="middle" className="room-name" fontSize={px(13)}>
                  {r.name}
                </text>
                <text x={c.x} y={c.y + px(12)} textAnchor="middle" className="room-area" fontSize={px(12)}>
                  {fmtM2(polygonArea(r.polygon))}
                </text>
              </g>
            );
          })}
          {z > 25 &&
            doc.objects.map((f) =>
              Math.max(f.size.w, f.size.d) * z > 50 ? (
                <text key={f.id} x={f.position.x} y={f.position.y} textAnchor="middle" dominantBaseline="middle" className="obj-label" fontSize={px(10)}>
                  {f.label || CATEGORY_LABELS[f.category]}
                </text>
              ) : null,
            )}
          {(z > 35 || sel?.kind === 'wall') &&
            doc.walls.map((w) => {
              const selected = isSel('wall', w.id);
              if (!selected && wallLength(w) * z < 45) return null;
              const n = wallNormal(w);
              const m = add(scale(add(w.a, w.b), 0.5), scale(n, w.thickness / 2 + px(10)));
              let ang = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI;
              if (ang > 90) ang -= 180;
              if (ang < -90) ang += 180;
              const dev = props.deviations?.get(w.id);
              let text = fmtM(wallLength(w));
              if (mode === 'compare' && dev?.refLength != null) {
                const dl = dev.length - dev.refLength;
                text = `${fmtM(dev.length)} · Δ ${dl >= 0 ? '+' : ''}${fmtCm(dl)}`;
              }
              return (
                <text
                  key={w.id}
                  x={m.x}
                  y={m.y}
                  transform={`rotate(${ang} ${m.x} ${m.y})`}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={`dim ${selected ? 'selected' : ''}`}
                  fontSize={px(selected ? 13 : 11)}>
                  {text}
                </text>
              );
            })}
        </g>

        {/* Griffe für Auswahl */}
        {sel?.kind === 'wall' &&
          (() => {
            const w = doc.walls.find((x) => x.id === sel.id);
            if (!w) return null;
            return (['a', 'b'] as const).map((end) => (
              <circle
                key={end}
                cx={w[end].x}
                cy={w[end].y}
                r={px(9)}
                className="handle"
                onPointerDown={(e) =>
                  startDrag(e, () => ({ kind: 'corner', from: w[end], other: end === 'a' ? w.b : w.a, base: docRef.current, started: false }), sel)
                }
              />
            ));
          })()}
        {sel?.kind === 'object' &&
          (() => {
            const f = doc.objects.find((x) => x.id === sel.id);
            if (!f) return null;
            const ez = { x: Math.sin(f.rotation), y: Math.cos(f.rotation) };
            const h = add(f.position, scale(ez, f.size.d / 2 + px(28)));
            const edge = add(f.position, scale(ez, f.size.d / 2));
            return (
              <g>
                <line x1={edge.x} y1={edge.y} x2={h.x} y2={h.y} stroke="#ff7a00" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <circle cx={h.x} cy={h.y} r={px(9)} className="handle rotate" onPointerDown={(e) => startDrag(e, () => ({ kind: 'rotate', id: f.id, base: docRef.current, started: false }), sel)} />
              </g>
            );
          })()}
        {sel?.kind === 'ref' && plan && pg &&
          (() => {
            const l = plan.refLines.find((x) => x.id === sel.id);
            if (!l) return null;
            return (['a', 'b'] as const).map((end) => {
              const q = planToWorld(pg, l[end]);
              return (
                <circle key={end} cx={q.x} cy={q.y} r={px(8)} className="handle ref" onPointerDown={(e) => startDrag(e, () => ({ kind: 'refEnd', id: l.id, end, base: docRef.current, started: false }), sel)} />
              );
            });
          })()}

        {/* Laufende Eingaben */}
        {chain.length > 0 && (
          <g pointerEvents="none">
            <polyline points={pts(hover ? [...chain, hover] : chain)} fill="none" stroke="#0ea5e9" strokeWidth={2} strokeDasharray={tool === 'wall' ? undefined : '6 4'} vectorEffect="non-scaling-stroke" />
            {chain.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r={px(4)} fill="#0ea5e9" />
            ))}
            {hover && last && (
              <text x={(last.x + hover.x) / 2} y={(last.y + hover.y) / 2 - px(8)} textAnchor="middle" className="dim live" fontSize={px(13)}>
                {fmtM(dist(last, hover))}
              </text>
            )}
          </g>
        )}
        {hover && tool !== 'select' && !tool.startsWith('move') && !tool.startsWith('rotate') && (
          <circle cx={hover.x} cy={hover.y} r={px(5)} fill="none" stroke="#0ea5e9" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        )}
        {measure && (
          <g pointerEvents="none">
            <line x1={measure[0].x} y1={measure[0].y} x2={measure[1].x} y2={measure[1].y} stroke="#e11d48" strokeWidth={2} strokeDasharray="6 3" vectorEffect="non-scaling-stroke" />
            {measure.map((m, i) => (
              <circle key={i} cx={m.x} cy={m.y} r={px(4)} fill="#e11d48" />
            ))}
            <text x={(measure[0].x + measure[1].x) / 2} y={(measure[0].y + measure[1].y) / 2 - px(8)} textAnchor="middle" className="dim measure" fontSize={px(14)}>
              {fmtM(dist(measure[0], measure[1]))}
            </text>
          </g>
        )}
      </g>

      {/* Maßstabsleiste */}
      <ScaleBar z={z} w={size.w} h={size.h} />
    </svg>
  );
}

function rotateVec(v: Vec2, a: number): Vec2 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

function ScaleBar({ z, w: width, h }: { z: number; w: number; h: number }) {
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
  const m = steps.find((s) => s * z >= 60) ?? 50;
  const w = m * z;
  // unten rechts, damit die Werkzeugleiste links frei bleibt
  return (
    <g transform={`translate(${width - w - 16} ${h - 18})`} pointerEvents="none" className="scalebar">
      <rect x={-4} y={-16} width={w + 8} height={24} rx={4} />
      <line x1={0} y1={0} x2={w} y2={0} />
      <line x1={0} y1={-4} x2={0} y2={4} />
      <line x1={w} y1={-4} x2={w} y2={4} />
      <text x={w / 2} y={-5} textAnchor="middle">
        {m < 1 ? `${m * 100} cm` : `${m} m`}
      </text>
    </g>
  );
}
