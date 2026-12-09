import type { Furniture, Opening, PlanOverlay, Project, RefLine, Vec2, Wall } from './model';

/**
 * Beispielprojekt: Zwei-Zimmer-Wohnung mit eingeblendetem Soll-Grundriss.
 * Der Plan weicht absichtlich leicht vom „Scan“ ab (Schlafzimmer 5 cm breiter, Wohnung 5 cm tiefer),
 * damit man den Vergleich direkt ausprobieren kann.
 */
export function sampleProject(): Project {
  const g = 'g_demo';
  const H = 2.5;
  const P = (x: number, y: number): Vec2 => ({ x, y });
  const W = (id: string, a: Vec2, b: Vec2, thickness = 0.24): Wall => ({ id, group: g, a, b, height: H, thickness });
  const walls: Wall[] = [
    W('w1', P(0, 0), P(5, 0)),
    W('w2', P(5, 0), P(8.5, 0)),
    W('w3', P(8.5, 0), P(8.5, 4.2)),
    W('w4', P(8.5, 4.2), P(5, 4.2)),
    W('w5', P(5, 4.2), P(0, 4.2)),
    W('w6', P(0, 4.2), P(0, 0)),
    W('w7', P(5, 0), P(5, 4.2), 0.115),
  ];
  const openings: Opening[] = [
    { id: 'o1', wallId: 'w1', type: 'window', offset: 2.5, width: 1.76, height: 1.38, sill: 0.88 },
    { id: 'o2', wallId: 'w2', type: 'window', offset: 1.75, width: 1.26, height: 1.38, sill: 0.88 },
    { id: 'o3', wallId: 'w7', type: 'door', offset: 3.45, width: 0.885, height: 2.01, sill: 0 },
    { id: 'o4', wallId: 'w5', type: 'door', offset: 1.2, width: 1.01, height: 2.01, sill: 0 },
    { id: 'o5', wallId: 'w6', type: 'window', offset: 2.1, width: 1.0, height: 1.38, sill: 0.88 },
  ];
  const F = (id: string, category: Furniture['category'], x: number, y: number, rotation: number, w: number, d: number, h: number, elevation = 0): Furniture => ({
    id,
    group: g,
    category,
    position: P(x, y),
    rotation,
    size: { w, d, h },
    elevation,
  });
  const objects: Furniture[] = [
    F('f1', 'sofa', 2.4, 3.6, Math.PI, 2.3, 0.95, 0.85),
    F('f2', 'table', 1.4, 1.4, 0, 1.6, 0.9, 0.75),
    F('f3', 'chair', 1.0, 0.75, Math.PI, 0.45, 0.5, 0.9),
    F('f4', 'chair', 1.8, 0.75, Math.PI, 0.45, 0.5, 0.9),
    F('f5', 'chair', 1.0, 2.05, 0, 0.45, 0.5, 0.9),
    F('f6', 'chair', 1.8, 2.05, 0, 0.45, 0.5, 0.9),
    F('f7', 'television', 4.86, 2.4, Math.PI / 2, 1.4, 0.08, 0.8, 0.9),
    F('f8', 'storage', 4.65, 2.4, Math.PI / 2, 1.8, 0.45, 0.5),
    F('f9', 'bed', 6.75, 1.15, 0, 1.8, 2.05, 0.5),
    F('f10', 'storage', 8.08, 2.9, Math.PI / 2, 2.0, 0.6, 2.2),
  ];
  const now = new Date().toISOString();
  return {
    version: 1,
    id: 'beispiel-wohnung',
    name: 'Beispiel: 2-Zimmer-Wohnung',
    createdAt: now,
    updatedAt: now,
    walls,
    openings,
    objects,
    rooms: [
      { id: 'r1', group: g, name: 'Wohnzimmer', polygon: [P(0, 0), P(5, 0), P(5, 4.2), P(0, 4.2)] },
      { id: 'r2', group: g, name: 'Schlafzimmer', polygon: [P(5, 0), P(8.5, 0), P(8.5, 4.2), P(5, 4.2)] },
    ],
    scans: [{ id: 's1', group: g, name: 'Beispielscan', createdAt: now }],
    plan: samplePlan(),
  };
}

function samplePlan(): PlanOverlay {
  const pxPerM = 100;
  const m = 60; // Rand in Pixeln
  // Soll-Maße laut Plan
  const pts = { x0: 0, x1: 5, x2: 8.55, y0: 0, y1: 4.25 };
  const X = (x: number) => m + x * pxPerM;
  const Y = (y: number) => m + y * pxPerM;
  const lines: [number, number, number, number][] = [
    [pts.x0, pts.y0, pts.x2, pts.y0],
    [pts.x2, pts.y0, pts.x2, pts.y1],
    [pts.x2, pts.y1, pts.x0, pts.y1],
    [pts.x0, pts.y1, pts.x0, pts.y0],
    [pts.x1, pts.y0, pts.x1, pts.y1],
  ];
  const width = Math.round(X(pts.x2) + m);
  const height = Math.round(Y(pts.y1) + m + 30);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="100%" height="100%" fill="#fffdf7"/>
<g stroke="#1d1d1d" stroke-linecap="square" fill="none">
${lines.map(([a, b, c, d], i) => `<line x1="${X(a)}" y1="${Y(b)}" x2="${X(c)}" y2="${Y(d)}" stroke-width="${i === 4 ? 11.5 : 24}"/>`).join('\n')}
</g>
<g font-family="Helvetica, Arial, sans-serif" font-size="18" fill="#333" text-anchor="middle">
<text x="${X(2.5)}" y="${Y(2.1)}">Wohnen 21,25 m²</text>
<text x="${X(6.78)}" y="${Y(2.1)}">Schlafen 15,09 m²</text>
<text x="${X(2.5)}" y="${m - 22}">5,00</text>
<text x="${X(6.78)}" y="${m - 22}">3,55</text>
<text x="${X(pts.x2) + 40}" y="${Y(2.1)}" transform="rotate(90 ${X(pts.x2) + 40} ${Y(2.1)})">4,25</text>
<text x="${width / 2}" y="${height - 14}" font-size="14" fill="#777">Grundriss EG · M 1:100 (Beispiel)</text>
</g>
</svg>`;
  const refLines: RefLine[] = lines.map(([a, b, c, d], i) => ({ id: `ref${i + 1}`, a: { x: X(a), y: Y(b) }, b: { x: X(c), y: Y(d) } }));
  return {
    name: 'Beispiel-Grundriss.svg',
    image: `data:image/svg+xml;base64,${toBase64(svg)}`,
    width,
    height,
    scale: 1 / pxPerM,
    calibrated: true,
    // leicht verschoben/gedreht, damit „Automatisch ausrichten“ etwas zu tun hat
    origin: { x: -m / pxPerM + 0.12, y: -m / pxPerM - 0.08 },
    rotation: 0.012,
    opacity: 0.6,
    refLines,
  };
}

function toBase64(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  if (typeof btoa === 'function') return btoa(bin);
  // Fallback (z. B. ältere Hermes-Versionen)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bin.length; i += 3) {
    const n = (bin.charCodeAt(i) << 16) | ((bin.charCodeAt(i + 1) || 0) << 8) | (bin.charCodeAt(i + 2) || 0);
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + (i + 1 < bin.length ? chars[(n >> 6) & 63] : '=') + (i + 2 < bin.length ? chars[n & 63] : '=');
  }
  return out;
}
