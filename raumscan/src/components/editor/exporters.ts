import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';

import {
  furnitureCorners,
  openingCenter,
  polygonArea,
  polygonCentroid,
  projectBounds,
  wallDir,
  wallEndExtensions,
  wallLength,
  wallNormal,
} from '@/lib/geometry';
import { CATEGORY_COLORS, CATEGORY_LABELS, type Project } from '@/lib/model';

import { buildProjectGroup } from './scene';

export type ExportFile = { name: string; mime: string; base64: string };

export type ExportFormat = 'glb' | 'obj' | 'svg' | 'json';

export const EXPORT_FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: 'glb', label: '3D-Modell (GLB)', hint: 'Für Blender, SketchUp, Online-Viewer' },
  { id: 'obj', label: '3D-Modell (OBJ)', hint: 'Universelles 3D-Format' },
  { id: 'svg', label: 'Grundriss (SVG)', hint: 'Maßstäblicher 2D-Plan mit Maßen' },
  { id: 'json', label: 'Projektdatei (JSON)', hint: 'Zum Weiterbearbeiten in RaumScan' },
];

function bytesToBase64(bytes: Uint8Array) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
const textToBase64 = (s: string) => bytesToBase64(new TextEncoder().encode(s));

const safeName = (s: string) => s.replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim().replace(/\s+/g, '_') || 'raumscan';

export async function exportProject(p: Project, format: ExportFormat): Promise<ExportFile> {
  const base = safeName(p.name);
  if (format === 'json') {
    return { name: `${base}.raumscan.json`, mime: 'application/json', base64: textToBase64(JSON.stringify(p, null, 1)) };
  }
  if (format === 'svg') {
    return { name: `${base}_Grundriss.svg`, mime: 'image/svg+xml', base64: textToBase64(planSvg(p)) };
  }
  const scene = new THREE.Scene();
  scene.add(buildProjectGroup(p, { forExport: true }));
  if (format === 'obj') {
    const text = new OBJExporter().parse(scene);
    return { name: `${base}.obj`, mime: 'text/plain', base64: textToBase64(text) };
  }
  const out = await new GLTFExporter().parseAsync(scene, { binary: true });
  return { name: `${base}.glb`, mime: 'model/gltf-binary', base64: bytesToBase64(new Uint8Array(out as ArrayBuffer)) };
}

const nf = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Maßstäblicher Grundriss (1 m = 100 SVG-Einheiten) mit Wandlängen und Raumflächen. */
export function planSvg(p: Project): string {
  const b = projectBounds(p) ?? { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } };
  const pad = 0.8;
  const S = 100;
  const minX = b.min.x - pad;
  const minY = b.min.y - pad;
  const W = (b.max.x - b.min.x + 2 * pad) * S;
  const H = (b.max.y - b.min.y + 2 * pad) * S;
  const X = (x: number) => ((x - minX) * S).toFixed(1);
  const Y = (y: number) => ((y - minY) * S).toFixed(1);
  const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
  const parts: string[] = [];
  parts.push(`<rect x="0" y="0" width="${W.toFixed(0)}" height="${H.toFixed(0)}" fill="#ffffff"/>`);
  for (const r of p.rooms) {
    parts.push(`<polygon points="${r.polygon.map((q) => `${X(q.x)},${Y(q.y)}`).join(' ')}" fill="#f3efe7" stroke="none"/>`);
  }
  for (const f of p.objects) {
    const c = furnitureCorners(f);
    parts.push(
      `<polygon points="${c.map((q) => `${X(q.x)},${Y(q.y)}`).join(' ')}" fill="${CATEGORY_COLORS[f.category]}" fill-opacity="0.35" stroke="#666" stroke-width="1"/>`,
    );
  }
  for (const w of p.walls) {
    const n = wallNormal(w);
    const d = wallDir(w);
    const t = w.thickness / 2;
    const ext = wallEndExtensions(w, p.walls);
    const wa = { x: w.a.x - d.x * ext.a, y: w.a.y - d.y * ext.a };
    const wb = { x: w.b.x + d.x * ext.b, y: w.b.y + d.y * ext.b };
    const pts = [
      { x: wa.x + n.x * t, y: wa.y + n.y * t },
      { x: wb.x + n.x * t, y: wb.y + n.y * t },
      { x: wb.x - n.x * t, y: wb.y - n.y * t },
      { x: wa.x - n.x * t, y: wa.y - n.y * t },
    ];
    parts.push(`<polygon points="${pts.map((q) => `${X(q.x)},${Y(q.y)}`).join(' ')}" fill="#222"/>`);
  }
  for (const o of p.openings) {
    const w = p.walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    const c = openingCenter(o, w);
    const d = wallDir(w);
    const n = wallNormal(w);
    const t = w.thickness / 2 + 0.01;
    const a = { x: c.x - (d.x * o.width) / 2, y: c.y - (d.y * o.width) / 2 };
    const e = { x: c.x + (d.x * o.width) / 2, y: c.y + (d.y * o.width) / 2 };
    const quad = [
      { x: a.x + n.x * t, y: a.y + n.y * t },
      { x: e.x + n.x * t, y: e.y + n.y * t },
      { x: e.x - n.x * t, y: e.y - n.y * t },
      { x: a.x - n.x * t, y: a.y - n.y * t },
    ];
    parts.push(`<polygon points="${quad.map((q) => `${X(q.x)},${Y(q.y)}`).join(' ')}" fill="#fff"/>`);
    if (o.type === 'window') {
      parts.push(`<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(e.x)}" y2="${Y(e.y)}" stroke="#3b82f6" stroke-width="3"/>`);
    } else if (o.type === 'door') {
      const tip = { x: a.x + n.x * o.width, y: a.y + n.y * o.width };
      parts.push(`<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(tip.x)}" y2="${Y(tip.y)}" stroke="#555" stroke-width="2"/>`);
      parts.push(
        `<path d="M ${X(tip.x)} ${Y(tip.y)} A ${(o.width * S).toFixed(1)} ${(o.width * S).toFixed(1)} 0 0 ${cross2(n, d) > 0 ? 1 : 0} ${X(e.x)} ${Y(e.y)}" fill="none" stroke="#999" stroke-width="1.5" stroke-dasharray="6 4"/>`,
      );
    }
  }
  // Maße
  for (const w of p.walls) {
    const n = wallNormal(w);
    const m = { x: (w.a.x + w.b.x) / 2 + n.x * (w.thickness / 2 + 0.18), y: (w.a.y + w.b.y) / 2 + n.y * (w.thickness / 2 + 0.18) };
    let ang = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    parts.push(
      `<text x="${X(m.x)}" y="${Y(m.y)}" transform="rotate(${ang.toFixed(1)} ${X(m.x)} ${Y(m.y)})" font-size="20" text-anchor="middle" dominant-baseline="middle" fill="#0b5cad">${nf.format(wallLength(w))}</text>`,
    );
  }
  for (const r of p.rooms) {
    const c = polygonCentroid(r.polygon);
    parts.push(
      `<text x="${X(c.x)}" y="${Y(c.y)}" font-size="24" font-weight="600" text-anchor="middle" fill="#333">${esc(r.name)}</text>`,
      `<text x="${X(c.x)}" y="${(Number(Y(c.y)) + 28).toFixed(1)}" font-size="20" text-anchor="middle" fill="#555">${nf.format(polygonArea(r.polygon))} m²</text>`,
    );
  }
  for (const f of p.objects) {
    if (f.size.w < 0.5 && f.size.d < 0.5) continue;
    parts.push(
      `<text x="${X(f.position.x)}" y="${Y(f.position.y)}" font-size="14" text-anchor="middle" dominant-baseline="middle" fill="#444">${esc(f.label || CATEGORY_LABELS[f.category])}</text>`,
    );
  }
  parts.push(
    `<text x="20" y="${(H - 20).toFixed(0)}" font-size="16" fill="#777">${esc(p.name)} · Maße in Metern · Maßstab 1:100 bei Druck in Originalgröße</text>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${(W / 10).toFixed(1)}mm" height="${(H / 10).toFixed(1)}mm" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" font-family="Helvetica, Arial, sans-serif">
${parts.join('\n')}
</svg>`;
}

const cross2 = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x * b.y - a.y * b.x;
