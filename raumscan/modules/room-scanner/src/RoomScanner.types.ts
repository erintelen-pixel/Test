/**
 * Datenformat, in dem das native RoomPlan-Modul einen Scan an JavaScript übergibt.
 * Es bildet Apples `CapturedRoom` / `CapturedStructure` möglichst roh ab; die Umrechnung in
 * das bearbeitbare Projektmodell passiert in TypeScript (`src/lib/roomplan.ts`), damit sie
 * plattformunabhängig getestet werden kann.
 *
 * `transform`: 4×4-Matrix spaltenweise (simd column-major), 16 Zahlen. Translation = [12..14].
 * `dimensions`: [Breite (lokal X), Höhe (lokal Y), Tiefe (lokal Z)] in Metern.
 */
export type RPSurfaceCategory = 'wall' | 'door' | 'window' | 'opening' | 'floor' | 'unknown';

export type RPSurface = {
  id: string;
  category: RPSurfaceCategory;
  isOpen?: boolean;
  transform: number[];
  dimensions: [number, number, number];
  /** Eckpunkte im lokalen Koordinatensystem der Fläche (ab iOS 17). */
  polygon?: [number, number, number][];
  /** Wand, zu der eine Tür/ein Fenster gehört (ab iOS 17). */
  parentId?: string | null;
  story?: number;
  confidence?: string;
};

export type RPObject = {
  id: string;
  /** z. B. "storage", "bed", "table" … (Apple `CapturedRoom.Object.Category`). */
  category: string;
  transform: number[];
  dimensions: [number, number, number];
  parentId?: string | null;
  story?: number;
  confidence?: string;
};

export type RPSection = {
  /** "bedroom", "bathroom", "kitchen", "livingRoom", "dining", "unidentified" (ab iOS 17). */
  label: string;
  center: [number, number, number];
  story?: number;
};

export type RPRoom = {
  id: string;
  walls: RPSurface[];
  doors: RPSurface[];
  windows: RPSurface[];
  openings: RPSurface[];
  floors: RPSurface[];
  objects: RPObject[];
  sections: RPSection[];
};

export type RPScanResult = {
  /** Einzelne Räume, wie sie gescannt wurden. */
  rooms: RPRoom[];
  /** Zusammengeführtes Gebäude (StructureBuilder, ab iOS 17), sonst null. */
  structure: RPRoom | null;
  /** Original-Scan als USDZ-Datei (file://…). */
  usdzUri: string | null;
};

export type ScanOptions = {
  /** Mehrere Räume nacheinander scannen und zu einem Gebäude zusammenführen (iOS 17+). */
  multiRoom?: boolean;
};
