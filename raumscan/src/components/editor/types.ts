import type { Project } from '@/lib/model';

export type Mode = 'plan' | '3d' | 'compare';

export type Tool =
  | 'select'
  | 'wall'
  | 'room'
  | 'measure'
  | 'calibrate'
  | 'trace'
  | 'movePlan'
  | 'rotatePlan'
  | 'moveScan'
  | 'rotateScan';

export type SelKind = 'wall' | 'opening' | 'object' | 'room' | 'ref' | 'scan';
export type Sel = { kind: SelKind; id: string } | null;

/** Änderungen am Dokument mit Undo-Unterstützung. */
export type DocOps = {
  /** Einmalige Änderung (ein Undo-Schritt). */
  edit(next: Project): void;
  /** Beginn einer fortlaufenden Änderung (z. B. Ziehen): merkt den Ausgangszustand für Undo. */
  begin(): void;
  /** Zwischenstand während des Ziehens (kein eigener Undo-Schritt). */
  update(next: Project): void;
};

export type PlanImage = { name: string; image: string; width: number; height: number };
