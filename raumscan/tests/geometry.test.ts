/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  autoAlignPlan,
  bestRigid,
  calibratePlan,
  compareWithPlan,
  furnitureCorners,
  moveCorner,
  moveWall,
  planToWorld,
  polygonArea,
  rotate,
  setWallLength,
  splitWall,
  transformGroup,
  wallLength,
  wallPieces,
  worldToPlan,
} from '../src/lib/geometry';
import type { Wall } from '../src/lib/model';
import { sampleProject } from '../src/lib/sample';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('Fläche eines Rechtecks', () => {
  near(polygonArea([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }]), 20);
});

test('Wand mit Fenster und Tür wird korrekt zerlegt', () => {
  const w: Wall = { id: 'w', group: 'g', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, height: 2.5, thickness: 0.1 };
  const pieces = wallPieces(w, [
    { id: 'd', wallId: 'w', type: 'door', offset: 1, width: 1, height: 2, sill: 0 },
    { id: 'f', wallId: 'w', type: 'window', offset: 3, width: 1, height: 1, sill: 1 },
  ]);
  // Fläche massiv = 4*2.5 - 1*2 - 1*1 = 7
  const area = pieces.reduce((s, p) => s + (p.x1 - p.x0) * (p.y1 - p.y0), 0);
  near(area, 7);
  assert.ok(pieces.every((p) => p.x1 > p.x0 && p.y1 > p.y0));
});

test('Ecke verschieben nimmt angrenzende Wand und Boden mit', () => {
  const p = sampleProject();
  const next = moveCorner(p, { x: 8.5, y: 0 }, { x: 8.6, y: 0 });
  const w2 = next.walls.find((w) => w.id === 'w2')!;
  const w3 = next.walls.find((w) => w.id === 'w3')!;
  near(w2.b.x, 8.6);
  near(w3.a.x, 8.6);
  assert.ok(next.rooms[1].polygon.some((q) => Math.abs(q.x - 8.6) < 1e-9 && q.y === 0));
});

test('Wand parallel verschieben', () => {
  const p = sampleProject();
  const next = moveWall(p, 'w3', { x: 0.2, y: 0 });
  near(wallLength(next.walls.find((w) => w.id === 'w2')!), 3.7);
  near(wallLength(next.walls.find((w) => w.id === 'w4')!), 3.7);
  near(polygonArea(next.rooms[1].polygon), 3.7 * 4.2);
});

test('Wandlänge setzen', () => {
  const p = sampleProject();
  const next = setWallLength(p, 'w3', 4.5, 'a');
  near(wallLength(next.walls.find((w) => w.id === 'w3')!), 4.5);
});

test('Wand teilen verteilt Öffnungen', () => {
  const p = sampleProject();
  const next = splitWall(p, 'w5', 0.5, 'w5b');
  assert.equal(next.walls.length, p.walls.length + 1);
  const door = next.openings.find((o) => o.id === 'o4')!;
  assert.equal(door.wallId, 'w5'); // Offset 1,2 < 2,5
});

test('Gruppe drehen: Möbelecken drehen mit', () => {
  const p = sampleProject();
  const before = furnitureCorners(p.objects[8]);
  const pivot = { x: 0, y: 0 };
  const next = transformGroup(p, 'g_demo', { x: 1, y: 2 }, 0.3, pivot);
  const after = furnitureCorners(next.objects[8]);
  const expected = before.map((c) => {
    const r = rotate(c, 0.3);
    return { x: r.x + 1, y: r.y + 2 };
  });
  // gleiche Eckpunktmenge (Reihenfolge identisch)
  after.forEach((c, i) => {
    near(c.x, expected[i].x, 1e-9);
    near(c.y, expected[i].y, 1e-9);
  });
});

test('Plan-Koordinaten hin und zurück', () => {
  const plan = { origin: { x: 1, y: -2 }, rotation: 0.4, scale: 0.02 };
  const px = { x: 123, y: 45 };
  const back = worldToPlan(plan, planToWorld(plan, px));
  near(back.x, px.x);
  near(back.y, px.y);
});

test('Kalibrierung hält den ersten Punkt fest', () => {
  const plan = sampleProject().plan!;
  const p1 = { x: 60, y: 60 };
  const before = planToWorld(plan, p1);
  const next = calibratePlan(plan, p1, { x: 560, y: 60 }, 5.1);
  near(next.scale, 5.1 / 500);
  const after = planToWorld(next, p1);
  near(after.x, before.x);
  near(after.y, before.y);
});

test('Starre Transformation wird exakt wiedergefunden', () => {
  const P = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }, { x: -1, y: 4 }];
  const Q = P.map((p) => {
    const r = rotate(p, 0.25);
    return { x: r.x + 1.5, y: r.y - 0.7 };
  });
  const { angle, t } = bestRigid(P, Q);
  near(angle, 0.25);
  near(t.x, 1.5);
  near(t.y, -0.7);
});

test('Automatisches Ausrichten und Vergleich mit dem Beispielplan', () => {
  const p = sampleProject();
  const { plan, rms } = autoAlignPlan(p.plan!, p.walls);
  assert.ok(rms < 0.05, `rms ${rms}`);
  near(plan.rotation, 0, 0.01);
  const dev = compareWithPlan(plan, p.walls);
  // jede Wand sollte eine Soll-Linie gefunden haben
  assert.ok(dev.every((d) => d.refId), JSON.stringify(dev));
  // rechte Außenwand: Plan 5 cm weiter außen → Abweichung um 5 cm (± Ausrichtungsfehler)
  const w3 = dev.find((d) => d.wallId === 'w3')!;
  assert.ok(w3.offset! > 0.015 && w3.offset! < 0.08, `offset ${w3.offset}`);
  // Die Plan-Außenwand oben ist eine durchgehende Linie (8,55 m). Die Teilwand rechts davon (Scan 3,50 m)
  // muss gegen den Abschnitt bis zur Trennwand verglichen werden: Soll 3,55 m.
  const w2 = dev.find((d) => d.wallId === 'w2')!;
  near(w2.refLength!, 3.55, 0.02);
  const w1 = dev.find((d) => d.wallId === 'w1')!;
  near(w1.refLength!, 5.0, 0.02);
  const w3len = dev.find((d) => d.wallId === 'w3')!;
  near(w3len.refLength!, 4.25, 0.02);
});
