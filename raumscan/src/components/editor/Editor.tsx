'use dom';

import './editor.css';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLatest } from '@/hooks/use-latest';
import { compareWithPlan, deviationLevel, fmtM, type WallDeviation } from '@/lib/geometry';
import type { Project, Vec2 } from '@/lib/model';

import ComparePanel from './ComparePanel';
import { EXPORT_FORMATS, exportProject, type ExportFile, type ExportFormat } from './exporters';
import { Icon } from './icons';
import Inspector from './Inspector';
import PlanView from './PlanView';
import ThreeView, { type ThreeViewHandle } from './ThreeView';
import type { DocOps, Mode, PlanImage, Sel, Tool } from './types';

export type EditorProps = {
  /** Ausgangsstand. Ein anderes Projekt (andere id) setzt den Editor zurück. */
  project: Project;
  initialMode?: Mode;
  /** Autospeichern (verzögert nach Änderungen). */
  onChange: (project: Project) => Promise<void>;
  onExport: (file: ExportFile) => Promise<void>;
  /** Öffnet die Dateiauswahl für einen Grundriss (PDF/Bild) und liefert das Bild. */
  onImportPlan: () => Promise<PlanImage | null>;
  dom?: import('expo/dom').DOMProps;
};

const HISTORY_LIMIT = 100;

const TOOLS_PLAN: { id: Tool; label: string; icon: string }[] = [
  { id: 'select', label: 'Auswählen', icon: 'select' },
  { id: 'wall', label: 'Wand', icon: 'wall' },
  { id: 'room', label: 'Raum', icon: 'room' },
  { id: 'measure', label: 'Messen', icon: 'measure' },
];
const TOOLS_COMPARE: { id: Tool; label: string; icon: string }[] = [
  { id: 'select', label: 'Auswählen', icon: 'select' },
  { id: 'calibrate', label: 'Kalibrieren', icon: 'calibrate' },
  { id: 'movePlan', label: 'Plan schieben', icon: 'movePlan' },
  { id: 'rotatePlan', label: 'Plan drehen', icon: 'rotatePlan' },
  { id: 'trace', label: 'Soll-Wand', icon: 'trace' },
  { id: 'measure', label: 'Messen', icon: 'measure' },
];

const TOOL_HINTS: Partial<Record<Tool, string>> = {
  wall: 'Punkte antippen, um Wände zu zeichnen. Doppeltippen oder Esc beendet.',
  room: 'Ecken des Bodens antippen. Ersten Punkt erneut antippen oder Enter schließt den Raum.',
  measure: 'Zwei Punkte antippen. Rastet an Ecken ein.',
  calibrate: 'Zwei Punkte im Plan antippen, deren Abstand du kennst (z. B. Enden einer Maßkette).',
  trace: 'Wandlinien des Plans nachzeichnen. Doppeltippen beendet die Linie.',
  movePlan: 'Plan mit dem Finger/der Maus verschieben.',
  rotatePlan: 'Um die Planmitte drehen (Alt: ohne Raster).',
  moveScan: 'Ausgewählten Scan verschieben.',
  rotateScan: 'Ausgewählten Scan um seine Mitte drehen.',
};

export default function Editor(props: EditorProps) {
  const [doc, setDoc] = useState<Project>(props.project);
  const docRef = useLatest(doc);
  const undo = useRef<Project[]>([]);
  const redo = useRef<Project[]>([]);
  /** Größe der Undo/Redo-Stapel (für die Buttons). */
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  const syncHist = useCallback(() => setHist({ undo: undo.current.length, redo: redo.current.length }), []);
  const [mode, setMode] = useState<Mode>(props.initialMode ?? 'plan');
  const [tool, setTool] = useState<Tool>('select');
  const [rawSel, setSel] = useState<Sel>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);
  const [showPlan, setShowPlan] = useState(false);
  const [wallOpacity, setWallOpacity] = useState(1);
  const [transformMode, setTransformMode] = useState<'translate' | 'rotate'>('translate');
  const [calibration, setCalibration] = useState<[Vec2, Vec2] | null>(null);
  const [measure, setMeasure] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [savedDoc, setSavedDoc] = useState<Project>(props.project);
  const [saveError, setSaveError] = useState(false);
  const saveState = saveError ? 'error' : savedDoc === doc ? 'saved' : 'pending';
  const threeRef = useRef<ThreeViewHandle>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const viewCenterRef = useRef<Vec2>({ x: 0, y: 0 });

  // Anderes Projekt geladen → zurücksetzen (Zustand beim Rendern anpassen statt im Effect)
  const [loadedId, setLoadedId] = useState(props.project.id);
  if (props.project.id !== loadedId) {
    setLoadedId(props.project.id);
    setDoc(props.project);
    setSavedDoc(props.project);
    setHist({ undo: 0, redo: 0 });
    setSel(null);
    setFitSignal((n) => n + 1);
  }
  useEffect(() => {
    undo.current = [];
    redo.current = [];
  }, [loadedId]);

  // ------------------------------------------------------------------ Undo
  const ops: DocOps = useMemo(() => {
    const begin = () => {
      undo.current.push(docRef.current);
      if (undo.current.length > HISTORY_LIMIT) undo.current.shift();
      redo.current = [];
      syncHist();
    };
    const update = (next: Project) => {
      const stamped = { ...next, updatedAt: new Date().toISOString() };
      docRef.current = stamped; // sofort, damit ein folgendes begin() den neuen Stand sieht
      setDoc(stamped);
    };
    return { begin, update, edit: (next: Project) => (begin(), update(next)) };
  }, [docRef, syncHist]);

  const doUndo = useCallback(() => {
    const prev = undo.current.pop();
    if (!prev) return;
    redo.current.push(docRef.current);
    docRef.current = prev;
    setDoc(prev);
    syncHist();
  }, [docRef, syncHist]);
  const doRedo = useCallback(() => {
    const next = redo.current.pop();
    if (!next) return;
    undo.current.push(docRef.current);
    docRef.current = next;
    setDoc(next);
    syncHist();
  }, [docRef, syncHist]);

  // ------------------------------------------------------------------ Autospeichern
  const onChangeRef = useLatest(props.onChange);
  useEffect(() => {
    if (doc === savedDoc) return;
    const t = setTimeout(() => {
      onChangeRef
        .current(doc)
        .then(() => {
          setSavedDoc(doc);
          setSaveError(false);
        })
        .catch(() => setSaveError(true));
    }, 700);
    return () => clearTimeout(t);
  }, [doc, savedDoc, onChangeRef]);

  // ------------------------------------------------------------------ Auswahl (nur, solange das Element existiert)
  const sel: Sel = useMemo(() => {
    const s = rawSel;
    if (!s) return null;
    const exists =
      (s.kind === 'wall' && doc.walls.some((x) => x.id === s.id)) ||
      (s.kind === 'opening' && doc.openings.some((x) => x.id === s.id)) ||
      (s.kind === 'object' && doc.objects.some((x) => x.id === s.id)) ||
      (s.kind === 'room' && doc.rooms.some((x) => x.id === s.id)) ||
      (s.kind === 'scan' && doc.scans.some((x) => x.id === s.id)) ||
      (s.kind === 'ref' && !!doc.plan?.refLines.some((x) => x.id === s.id));
    return exists ? s : null;
  }, [doc, rawSel]);

  function deleteSelection() {
    if (!sel) return;
    const d = docRef.current;
    if (sel.kind === 'wall') ops.edit({ ...d, walls: d.walls.filter((w) => w.id !== sel.id), openings: d.openings.filter((o) => o.wallId !== sel.id) });
    else if (sel.kind === 'opening') ops.edit({ ...d, openings: d.openings.filter((o) => o.id !== sel.id) });
    else if (sel.kind === 'object') ops.edit({ ...d, objects: d.objects.filter((o) => o.id !== sel.id) });
    else if (sel.kind === 'room') ops.edit({ ...d, rooms: d.rooms.filter((o) => o.id !== sel.id) });
    else if (sel.kind === 'ref' && d.plan) ops.edit({ ...d, plan: { ...d.plan, refLines: d.plan.refLines.filter((l) => l.id !== sel.id) } });
    else return;
    setSel(null);
  }

  // ------------------------------------------------------------------ Tastatur
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        doRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelection();
      } else if (e.key === 'Escape') {
        if (tool !== 'select') changeTool('select');
        else setSel(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ------------------------------------------------------------------ Vergleich
  const deviations: WallDeviation[] = useMemo(() => (doc.plan ? compareWithPlan(doc.plan, doc.walls) : []), [doc.plan, doc.walls]);
  const devMap = useMemo(() => new Map(deviations.map((d) => [d.wallId, d])), [deviations]);
  const wallColors = useMemo(() => {
    if (mode !== 'compare' && !(mode === '3d' && showPlan)) return undefined;
    const col = { ok: '#86efac', warn: '#fcd34d', bad: '#fca5a5', none: '#e2e8f0' } as const;
    const out: Record<string, string> = {};
    for (const d of deviations) {
      if (!d.refId) continue;
      const worst = Math.max(Math.abs(d.offset ?? 0), d.refLength != null ? Math.abs(d.length - d.refLength) : 0);
      out[d.wallId] = col[deviationLevel(worst)];
    }
    return out;
  }, [deviations, mode, showPlan]);

  // ------------------------------------------------------------------ Modus
  function changeTool(t: Tool) {
    setTool(t);
    if (t !== 'measure') setMeasure(null);
  }

  const switchMode = (m: Mode) => {
    setMode(m);
    changeTool('select');
    setCalibration(null);
    setExportOpen(false);
  };

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const runExport = async (fmt: ExportFormat) => {
    setExportOpen(false);
    try {
      const file = await exportProject(docRef.current, fmt);
      await props.onExport(file);
    } catch (e) {
      flash(`Export fehlgeschlagen: ${(e as Error).message}`);
    }
  };

  const tools = mode === 'compare' ? TOOLS_COMPARE : mode === 'plan' ? TOOLS_PLAN : [];
  const hint = TOOL_HINTS[tool];

  return (
    <div className="editor">
      <div className="topbar">
        <div className="segmented">
          {(
            [
              ['plan', '2D-Plan'],
              ['3d', '3D'],
              ['compare', 'Vergleich'],
            ] as const
          ).map(([m, label]) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => switchMode(m)}>
              {label}
            </button>
          ))}
        </div>
        <div className="spacer" />
        <span className={`save ${saveState}`} title="Speicherstatus">
          {saveState === 'saved' ? 'Gespeichert' : saveState === 'pending' ? 'Speichert …' : 'Nicht gespeichert'}
        </span>
        <button className="icon" title="Rückgängig (Strg+Z)" disabled={!hist.undo} onClick={doUndo}>
          <Icon name="undo" />
        </button>
        <button className="icon" title="Wiederholen (Strg+Umschalt+Z)" disabled={!hist.redo} onClick={doRedo}>
          <Icon name="redo" />
        </button>
        <div className="menu-wrap">
          <button className="icon" title="Exportieren" onClick={() => setExportOpen((o) => !o)}>
            <Icon name="download" />
          </button>
          {exportOpen && (
            <div className="menu">
              {EXPORT_FORMATS.map((f) => (
                <button key={f.id} onClick={() => runExport(f.id)}>
                  <strong>{f.label}</strong>
                  <span>{f.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button className={`icon ${panelOpen ? 'on' : ''}`} title="Seitenleiste" onClick={() => setPanelOpen((o) => !o)}>
          <Icon name="panel" />
        </button>
      </div>

      <div className={`body ${panelOpen ? 'with-panel' : ''}`}>
        <div className="main" ref={mainRef}>
          {mode === '3d' ? (
            <ThreeView
              ref={threeRef}
              doc={doc}
              selection={sel}
              onSelect={setSel}
              ops={ops}
              wallColors={wallColors}
              wallOpacity={wallOpacity}
              showPlan={showPlan}
              transformMode={transformMode}
            />
          ) : (
            <PlanView
              doc={doc}
              mode={mode}
              tool={tool}
              setTool={changeTool}
              selection={sel}
              onSelect={setSel}
              ops={ops}
              deviations={mode === 'compare' ? devMap : null}
              showPlan={showPlan}
              fitSignal={fitSignal}
              onCalibrationPoints={(pts) => {
                setCalibration(pts);
                setPanelOpen(true);
              }}
              onMeasure={setMeasure}
              centerRef={viewCenterRef}
            />
          )}

          {/* Werkzeugleiste */}
          {tools.length > 0 && (
            <div className="toolbar">
              {tools.map((t) => (
                <button
                  key={t.id}
                  className={tool === t.id ? 'on' : ''}
                  title={t.label}
                  disabled={mode === 'compare' && t.id !== 'select' && t.id !== 'measure' && !doc.plan}
                  onClick={() => changeTool(t.id)}>
                  <Icon name={t.icon} />
                  <span>{t.label}</span>
                </button>
              ))}
              <button title="Alles zeigen" onClick={() => setFitSignal((n) => n + 1)}>
                <Icon name="fit" />
                <span>Zoom</span>
              </button>
            </div>
          )}
          {mode === '3d' && (
            <div className="toolbar">
              <button title="Ansicht zurücksetzen" onClick={() => threeRef.current?.resetView()}>
                <Icon name="fit" />
                <span>Ansicht</span>
              </button>
              <button title="Von oben" onClick={() => threeRef.current?.topView()}>
                <Icon name="top" />
                <span>Oben</span>
              </button>
              <button className={wallOpacity < 1 ? 'on' : ''} title="Wände durchsichtig" onClick={() => setWallOpacity((o) => (o < 1 ? 1 : 0.35))}>
                <Icon name="eye" />
                <span>Wände</span>
              </button>
              {sel?.kind === 'object' && (
                <>
                  <button className={transformMode === 'translate' ? 'on' : ''} onClick={() => setTransformMode('translate')}>
                    <Icon name="movePlan" />
                    <span>Schieben</span>
                  </button>
                  <button className={transformMode === 'rotate' ? 'on' : ''} onClick={() => setTransformMode('rotate')}>
                    <Icon name="rotatePlan" />
                    <span>Drehen</span>
                  </button>
                </>
              )}
            </div>
          )}

          {(hint || measure != null) && (
            <div className="hintbar">
              {measure != null ? (
                <>
                  Abstand: <strong>{fmtM(measure)}</strong>
                </>
              ) : (
                hint
              )}
            </div>
          )}
          {doc.plan && mode !== 'compare' && (
            <label className="plan-toggle">
              <input type="checkbox" checked={showPlan} onChange={(e) => setShowPlan(e.target.checked)} /> Grundriss einblenden
            </label>
          )}
          {toast && <div className="toast">{toast}</div>}
          {!doc.walls.length && mode !== 'compare' && (
            <div className="empty">
              <p>Noch keine Wände.</p>
              <p>Scanne einen Raum in der iPhone-App oder zeichne Wände mit dem Werkzeug „Wand“.</p>
            </div>
          )}
        </div>

        {panelOpen && (
          <aside className="panel">
            {mode === 'compare' && (
              <ComparePanel
                doc={doc}
                ops={ops}
                tool={tool}
                setTool={changeTool}
                selection={sel}
                onSelect={setSel}
                deviations={deviations}
                calibration={calibration}
                clearCalibration={() => setCalibration(null)}
                onImportPlan={props.onImportPlan}
                onFit={() => setFitSignal((n) => n + 1)}
              />
            )}
            {(mode !== 'compare' || (sel && sel.kind !== 'ref')) && (
              <Inspector
                doc={doc}
                selection={sel}
                onSelect={setSel}
                ops={ops}
                tool={tool}
                setTool={changeTool}
                viewCenter={() => viewCenterRef.current}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
