/**
 * Datenmodell eines Vermessungsprojekts.
 *
 * Koordinaten in Metern. 3D: Y zeigt nach oben (wie ARKit/RoomPlan und three.js).
 * Der Grundriss ist die Draufsicht: `Vec2.x` = Welt-X, `Vec2.y` = Welt-Z.
 * In der Draufsicht (SVG) zeigt x nach rechts und y nach unten. Das entspricht dem
 * Blick von oben auf ein rechtshändiges Y-up-System.
 *
 * Winkel in Radiant, Drehung um die Y-Achse wie in three.js (`rotation.y`):
 * Die lokale X-Achse eines Objekts zeigt im Grundriss in Richtung (cos r, -sin r).
 */

export type Vec2 = { x: number; y: number };

export type OpeningType = 'door' | 'window' | 'opening';

export type Wall = {
  id: string;
  /** Gruppe (Scan-Durchgang), zum gemeinsamen Verschieben/Drehen. */
  group: string;
  a: Vec2;
  b: Vec2;
  height: number;
  thickness: number;
};

export type Opening = {
  id: string;
  wallId: string;
  type: OpeningType;
  /** Abstand der Öffnungsmitte vom Wandanfang `a`, entlang der Wand. */
  offset: number;
  width: number;
  height: number;
  /** Brüstungshöhe (Unterkante über Fußboden). Türen: 0. */
  sill: number;
};

export type FurnitureCategory =
  | 'storage'
  | 'refrigerator'
  | 'stove'
  | 'oven'
  | 'dishwasher'
  | 'sink'
  | 'washerDryer'
  | 'toilet'
  | 'bathtub'
  | 'bed'
  | 'table'
  | 'sofa'
  | 'chair'
  | 'fireplace'
  | 'television'
  | 'stairs'
  | 'other';

export type Furniture = {
  id: string;
  group: string;
  category: FurnitureCategory;
  label?: string;
  /** Mittelpunkt der Grundfläche. */
  position: Vec2;
  /** Unterkante über Fußboden. */
  elevation: number;
  rotation: number;
  /** w = Breite (lokal X), d = Tiefe (lokal Z), h = Höhe. */
  size: { w: number; d: number; h: number };
  color?: string;
};

export type Room = {
  id: string;
  group: string;
  name: string;
  /** Bodenpolygon (Draufsicht), gegen oder im Uhrzeigersinn. */
  polygon: Vec2[];
};

/** Vom Plan abgezeichnete Soll-Wand in Bildpixeln (bewegt sich mit dem Plan). */
export type RefLine = { id: string; a: Vec2; b: Vec2 };

export type PlanOverlay = {
  name: string;
  /** Bild als data:-URL (PDF-Seiten werden beim Import in ein Bild umgewandelt). */
  image: string;
  /** Bildgröße in Pixeln. */
  width: number;
  height: number;
  /** Meter pro Bildpixel (vor der Kalibrierung nur geschätzt). */
  scale: number;
  /** Maßstab wurde über zwei Punkte mit bekanntem Abstand festgelegt. */
  calibrated: boolean;
  /** Lage des Plans in der Welt: Bildpixel (0,0) liegt bei `origin`, gedreht um `rotation`. */
  origin: Vec2;
  rotation: number;
  opacity: number;
  refLines: RefLine[];
};

export type ScanInfo = {
  id: string;
  /** = `group` der zugehörigen Wände/Objekte. */
  group: string;
  name: string;
  createdAt: string;
  /** Lokale Datei des Original-Scans (USDZ), nur auf dem iPhone vorhanden. */
  usdzUri?: string;
};

export type Project = {
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  walls: Wall[];
  openings: Opening[];
  objects: Furniture[];
  rooms: Room[];
  scans: ScanInfo[];
  plan?: PlanOverlay;
};

export type ProjectSummary = Pick<Project, 'id' | 'name' | 'createdAt' | 'updatedAt'> & {
  rooms: number;
  walls: number;
  area: number;
};

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  storage: 'Schrank / Regal',
  refrigerator: 'Kühlschrank',
  stove: 'Herd',
  oven: 'Backofen',
  dishwasher: 'Spülmaschine',
  sink: 'Spüle / Waschbecken',
  washerDryer: 'Waschmaschine / Trockner',
  toilet: 'WC',
  bathtub: 'Badewanne',
  bed: 'Bett',
  table: 'Tisch',
  sofa: 'Sofa',
  chair: 'Stuhl',
  fireplace: 'Kamin',
  television: 'Fernseher',
  stairs: 'Treppe',
  other: 'Sonstiges',
};

export const CATEGORY_COLORS: Record<FurnitureCategory, string> = {
  storage: '#B08968',
  refrigerator: '#A8DADC',
  stove: '#6C757D',
  oven: '#495057',
  dishwasher: '#ADB5BD',
  sink: '#90E0EF',
  washerDryer: '#CED4DA',
  toilet: '#F1F3F5',
  bathtub: '#E3F2FD',
  bed: '#E9C46A',
  table: '#C08552',
  sofa: '#7B9E89',
  chair: '#D4A373',
  fireplace: '#9D4436',
  television: '#212529',
  stairs: '#8D99AE',
  other: '#B8A9C9',
};

/** Standardmaße für neu eingefügte Möbel (Meter). */
export const CATEGORY_DEFAULT_SIZE: Record<FurnitureCategory, Furniture['size']> = {
  storage: { w: 1.0, d: 0.6, h: 2.0 },
  refrigerator: { w: 0.6, d: 0.65, h: 1.8 },
  stove: { w: 0.6, d: 0.6, h: 0.9 },
  oven: { w: 0.6, d: 0.6, h: 0.6 },
  dishwasher: { w: 0.6, d: 0.6, h: 0.85 },
  sink: { w: 0.6, d: 0.5, h: 0.9 },
  washerDryer: { w: 0.6, d: 0.6, h: 0.85 },
  toilet: { w: 0.4, d: 0.65, h: 0.8 },
  bathtub: { w: 1.7, d: 0.75, h: 0.6 },
  bed: { w: 1.6, d: 2.0, h: 0.5 },
  table: { w: 1.6, d: 0.9, h: 0.75 },
  sofa: { w: 2.2, d: 0.9, h: 0.85 },
  chair: { w: 0.45, d: 0.5, h: 0.9 },
  fireplace: { w: 1.2, d: 0.5, h: 1.1 },
  television: { w: 1.2, d: 0.1, h: 0.7 },
  stairs: { w: 1.0, d: 3.0, h: 2.6 },
  other: { w: 0.8, d: 0.8, h: 0.8 },
};

export const OPENING_LABELS: Record<OpeningType, string> = {
  door: 'Tür',
  window: 'Fenster',
  opening: 'Durchgang',
};

export const OPENING_DEFAULTS: Record<OpeningType, Pick<Opening, 'width' | 'height' | 'sill'>> = {
  door: { width: 0.885, height: 2.01, sill: 0 },
  window: { width: 1.2, height: 1.3, sill: 0.9 },
  opening: { width: 1.0, height: 2.1, sill: 0 },
};

export function uid(prefix = ''): string {
  const rnd =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
          const r = (Math.random() * 16) | 0;
          return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });
  return prefix ? `${prefix}_${rnd}` : rnd;
}

export function emptyProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    version: 1,
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
    walls: [],
    openings: [],
    objects: [],
    rooms: [],
    scans: [],
  };
}

/** Prüft grob, ob ein importiertes JSON ein Projekt ist, und ergänzt fehlende Felder. */
export function normalizeProject(raw: unknown): Project {
  if (!raw || typeof raw !== 'object') throw new Error('Keine gültige Projektdatei.');
  const p = raw as Partial<Project>;
  if (!Array.isArray(p.walls)) throw new Error('Keine gültige Projektdatei (Wände fehlen).');
  const now = new Date().toISOString();
  return {
    version: 1,
    id: typeof p.id === 'string' ? p.id : uid(),
    name: typeof p.name === 'string' ? p.name : 'Importiertes Projekt',
    createdAt: p.createdAt ?? now,
    updatedAt: p.updatedAt ?? now,
    walls: p.walls,
    openings: p.openings ?? [],
    objects: p.objects ?? [],
    rooms: p.rooms ?? [],
    scans: p.scans ?? [],
    plan: p.plan,
  };
}
