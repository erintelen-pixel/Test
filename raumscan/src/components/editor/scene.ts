import * as THREE from 'three';

import { openingCenter, wallEndExtensions, wallLength, wallPieces, wallRotationY } from '@/lib/geometry';
import { CATEGORY_COLORS, type Project } from '@/lib/model';

export type Pickable = { kind: 'wall' | 'opening' | 'object' | 'room'; id: string };

export type SceneOptions = {
  selectedId?: string | null;
  /** Farbe je Wand-ID (z. B. Abweichung im Planvergleich). */
  wallColors?: Record<string, string>;
  wallOpacity?: number;
  /** Plan als Textur auf dem Boden zeigen. */
  showPlan?: boolean;
  /** Für den Export: keine Hervorhebung, keine Hilfsgeometrie. */
  forExport?: boolean;
};

const SELECT_COLOR = new THREE.Color('#ff7a00');

function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });
}

function tagged<T extends THREE.Object3D>(obj: T, pick: Pickable, name: string): T {
  obj.userData.pick = pick;
  obj.name = name;
  obj.traverse((c) => (c.userData.pick = pick));
  return obj;
}

/**
 * Baut die 3D-Szene eines Projekts.
 * Welt: Y oben, Grundriss (x, y) → Welt (x, z). Fußboden auf y = 0.
 */
export function buildProjectGroup(p: Project, opts: SceneOptions = {}): THREE.Group {
  const root = new THREE.Group();
  root.name = p.name || 'Projekt';
  const sel = opts.selectedId ?? null;
  const highlight = (m: THREE.MeshStandardMaterial, id: string) => {
    if (!opts.forExport && id === sel) {
      m.emissive = SELECT_COLOR;
      m.emissiveIntensity = 0.45;
    }
    return m;
  };

  // Böden
  const floors = new THREE.Group();
  floors.name = 'Böden';
  for (const r of p.rooms) {
    if (r.polygon.length < 3) continue;
    const shape = new THREE.Shape(r.polygon.map((q) => new THREE.Vector2(q.x, -q.y)));
    const geo = new THREE.ShapeGeometry(shape);
    const mesh = new THREE.Mesh(geo, highlight(mat('#e9e4da', { side: THREE.DoubleSide }), r.id));
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    floors.add(tagged(mesh, { kind: 'room', id: r.id }, r.name));
  }
  root.add(floors);

  // Wände
  const walls = new THREE.Group();
  walls.name = 'Wände';
  const wallOpacity = opts.wallOpacity ?? 1;
  for (const w of p.walls) {
    const g = new THREE.Group();
    g.position.set(w.a.x, 0, w.a.y);
    g.rotation.y = wallRotationY(w);
    const color = opts.wallColors?.[w.id] ?? '#f4f2ee';
    const m = highlight(
      mat(color, wallOpacity < 1 ? { transparent: true, opacity: wallOpacity, depthWrite: false } : {}),
      w.id,
    );
    const t = Math.max(0.02, w.thickness);
    const ext = wallEndExtensions(w, p.walls);
    const L = wallLength(w);
    for (const pc of wallPieces(w, p.openings)) {
      // Enden an Ecken verlängern, damit Außenecken geschlossen sind
      const piece = { ...pc, x0: pc.x0 <= 1e-6 ? -ext.a : pc.x0, x1: pc.x1 >= L - 1e-6 ? L + ext.b : pc.x1 };
      const geo = new THREE.BoxGeometry(piece.x1 - piece.x0, piece.y1 - piece.y0, t);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set((piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    walls.add(tagged(g, { kind: 'wall', id: w.id }, `Wand ${w.id}`));
  }
  root.add(walls);

  // Türen & Fenster
  const ops = new THREE.Group();
  ops.name = 'Öffnungen';
  for (const o of p.openings) {
    const w = p.walls.find((x) => x.id === o.wallId);
    if (!w || o.type === 'opening') continue;
    const c = openingCenter(o, w);
    const g = new THREE.Group();
    g.position.set(c.x, 0, c.y);
    g.rotation.y = wallRotationY(w);
    const t = Math.max(0.02, w.thickness);
    if (o.type === 'window') {
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(o.width, o.height, 0.02),
        highlight(mat('#9fd3ff', { transparent: true, opacity: 0.35, roughness: 0.1 }), o.id),
      );
      glass.position.y = o.sill + o.height / 2;
      g.add(glass);
      const frame = highlight(mat('#ffffff'), o.id);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(o.width + 0.04, 0.03, t + 0.06), frame);
      sill.position.y = o.sill;
      g.add(sill);
    } else {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(o.width - 0.04, o.height - 0.02, 0.04), highlight(mat('#b98a5e'), o.id));
      leaf.position.y = o.height / 2;
      g.add(leaf);
    }
    ops.add(tagged(g, { kind: 'opening', id: o.id }, o.type === 'door' ? 'Tür' : 'Fenster'));
  }
  root.add(ops);

  // Einrichtung
  const furn = new THREE.Group();
  furn.name = 'Einrichtung';
  for (const f of p.objects) {
    const color = f.color ?? CATEGORY_COLORS[f.category] ?? '#bbbbbb';
    const geo = new THREE.BoxGeometry(Math.max(0.01, f.size.w), Math.max(0.01, f.size.h), Math.max(0.01, f.size.d));
    const mesh = new THREE.Mesh(geo, highlight(mat(color, { roughness: 0.7 }), f.id));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const g = new THREE.Group();
    g.position.set(f.position.x, f.elevation + f.size.h / 2, f.position.y);
    g.rotation.y = f.rotation;
    g.add(mesh);
    if (!opts.forExport) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3 }));
      g.add(edges);
    }
    furn.add(tagged(g, { kind: 'object', id: f.id }, f.label || f.category));
  }
  root.add(furn);

  // Grundriss als Bodentextur
  if (opts.showPlan && p.plan && p.plan.calibrated && !opts.forExport) {
    const plan = p.plan;
    const wm = plan.width * plan.scale;
    const hm = plan.height * plan.scale;
    const tex = new THREE.TextureLoader().load(plan.image);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(wm, hm),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: plan.opacity, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(wm / 2, 0.003, hm / 2);
    const g = new THREE.Group();
    g.position.set(plan.origin.x, 0, plan.origin.y);
    g.rotation.y = -plan.rotation;
    g.add(mesh);
    g.name = 'Grundriss';
    root.add(g);
  }

  return root;
}

export function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) {
      const map = (mt as THREE.MeshBasicMaterial).map;
      if (map) map.dispose();
      mt.dispose();
    }
  });
}
