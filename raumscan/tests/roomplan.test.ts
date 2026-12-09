/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RPRoom, RPSurface } from '../modules/room-scanner/src/RoomScanner.types';
import { polygonArea, wallLength } from '../src/lib/geometry';
import { emptyProject } from '../src/lib/model';
import { addScanToProject, weldCorners } from '../src/lib/roomplan';

/** Spaltenweise 4x4-Matrix: Drehung um Y um `yaw`, Translation (x, y, z). */
function tf(yaw: number, x: number, y: number, z: number): number[] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // Spalten: X-Achse, Y-Achse, Z-Achse, Translation
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1];
}

function wall(id: string, cx: number, cz: number, yaw: number, len: number): RPSurface {
  return { id, category: 'wall', transform: tf(yaw, cx, 1.25 - 1.4, cz), dimensions: [len, 2.5, 0] };
}

test('RoomPlan-Raum 4×3 m wird umgerechnet', () => {
  // Gerätestart 1,4 m über dem Boden → Boden bei y = -1,4
  const room: RPRoom = {
    id: 'r',
    walls: [
      wall('A', 2, 0, 0, 4), // oben, entlang +X
      wall('B', 4, 1.5, -Math.PI / 2, 3.02), // rechts, entlang +Z  (yaw -90° → X-Achse = (0,0,1))
      wall('C', 2, 3, Math.PI, 4), // unten
      wall('D', 0, 1.5, Math.PI / 2, 3), // links
    ],
    doors: [{ id: 'T', category: 'door', transform: tf(Math.PI, 1, 1.0 - 1.4, 3), dimensions: [0.9, 2.0, 0], parentId: 'C' }],
    windows: [{ id: 'F', category: 'window', transform: tf(0, 2, 1.55 - 1.4, 0), dimensions: [1.2, 1.3, 0] }],
    openings: [],
    floors: [
      {
        id: 'boden',
        category: 'floor',
        // Boden: lokale XY-Ebene liegt in der Welt-XZ-Ebene (Drehung um X um -90°)
        transform: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 2, -1.4, 1.5, 1],
        dimensions: [4, 3, 0],
        polygon: [[-2, 1.5, 0], [2, 1.5, 0], [2, -1.5, 0], [-2, -1.5, 0]],
      },
    ],
    objects: [{ id: 'bett', category: 'bed', transform: tf(Math.PI / 2, 1, 0.25 - 1.4, 1.5), dimensions: [1.6, 0.5, 2.0] }],
    sections: [{ label: 'bedroom', center: [2, -1.4, 1.5] }],
  };
  const p = addScanToProject(emptyProject('Test'), { rooms: [room], structure: null, usdzUri: null });
  assert.equal(p.walls.length, 4);
  assert.equal(p.scans.length, 1);
  // Ecken verschweißt: rechte Wand ist 3,02 lang, wird auf die Ecken gezogen
  for (const w of p.walls) {
    const shared = p.walls.filter((o) => o !== w).some((o) => [o.a, o.b].some((q) => q.x === w.a.x && q.y === w.a.y));
    assert.ok(shared, 'Ecke a nicht verbunden');
  }
  const top = p.walls.find((w) => Math.abs(w.a.y) < 0.02 && Math.abs(w.b.y) < 0.02)!;
  assert.ok(Math.abs(wallLength(top) - 4) < 0.02);
  // Wandhöhe
  assert.ok(p.walls.every((w) => Math.abs(w.height - 2.5) < 1e-6));
  // Tür auf Wand C, Mitte bei x = 1
  const door = p.openings.find((o) => o.type === 'door')!;
  const c = p.walls.find((w) => w.id === door.wallId)!;
  const cx = c.a.x + ((c.b.x - c.a.x) / wallLength(c)) * door.offset;
  assert.ok(Math.abs(cx - 1) < 0.02, `Tür bei ${cx}`);
  assert.equal(door.sill, 0);
  // Fenster ohne parentId wird der oberen Wand zugeordnet, Brüstung 0,9 m
  const win = p.openings.find((o) => o.type === 'window')!;
  assert.equal(p.walls.find((w) => w.id === win.wallId), top);
  assert.ok(Math.abs(win.sill - 0.9) < 1e-6, `Brüstung ${win.sill}`);
  // Raum mit Name aus Section und 12 m²
  assert.equal(p.rooms.length, 1);
  assert.equal(p.rooms[0].name, 'Schlafzimmer');
  assert.ok(Math.abs(polygonArea(p.rooms[0].polygon) - 12) < 1e-6);
  // Bett: auf dem Boden, um 90° gedreht
  const bed = p.objects[0];
  assert.equal(bed.category, 'bed');
  assert.ok(Math.abs(bed.elevation) < 1e-6);
  assert.ok(Math.abs(bed.rotation - Math.PI / 2) < 1e-6);
});

test('weldCorners verbindet nahe Enden', () => {
  const ws = weldCorners([
    { id: '1', group: 'g', a: { x: 0, y: 0 }, b: { x: 1, y: 0.03 }, height: 2, thickness: 0.1 },
    { id: '2', group: 'g', a: { x: 1.04, y: 0 }, b: { x: 1, y: 2 }, height: 2, thickness: 0.1 },
  ]);
  assert.deepEqual(ws[0].b, ws[1].a);
});
