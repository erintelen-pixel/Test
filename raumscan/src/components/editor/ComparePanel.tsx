import { useState } from 'react';

import { autoAlignPlan, calibratePlan, deviationLevel, fmtCm, fmtDeg, fmtM, planToWorld, projectBounds, type WallDeviation } from '@/lib/geometry';
import { type PlanOverlay, type Project, type Vec2 } from '@/lib/model';

import { Icon } from './icons';
import { Num } from './Inspector';
import type { DocOps, PlanImage, Sel, Tool } from './types';

type Props = {
  doc: Project;
  ops: DocOps;
  tool: Tool;
  setTool: (t: Tool) => void;
  selection: Sel;
  onSelect: (s: Sel) => void;
  deviations: WallDeviation[];
  calibration: [Vec2, Vec2] | null;
  clearCalibration: () => void;
  onImportPlan: () => Promise<PlanImage | null>;
  onFit: () => void;
};

/** Ermittelt die Bildgröße und verkleinert sehr große Bilder (Speicher, Sync). */
export async function normalizeImage(img: PlanImage, maxSize = 4000): Promise<PlanImage> {
  const el = new Image();
  el.src = img.image;
  await el.decode();
  const w = el.naturalWidth || img.width;
  const h = el.naturalHeight || img.height;
  if (!w || !h) throw new Error('Bild konnte nicht gelesen werden.');
  if (Math.max(w, h) <= maxSize && img.width) return { ...img, width: w, height: h };
  const f = Math.min(1, maxSize / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * f);
  canvas.height = Math.round(h * f);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
  return { ...img, image: canvas.toDataURL('image/jpeg', 0.85), width: canvas.width, height: canvas.height };
}

/** Erzeugt ein Overlay aus einem geladenen Bild und legt es grob über den Scan. */
export function createOverlay(img: PlanImage, doc: Project): PlanOverlay {
  const b = projectBounds(doc);
  // Schätzung: Planbreite ≈ 1,3 × Breite des Scans, sonst 1 px = 1 cm
  const scale = b ? ((b.max.x - b.min.x) * 1.3) / img.width || 0.01 : 0.01;
  const origin = b
    ? { x: (b.min.x + b.max.x) / 2 - (img.width * scale) / 2, y: (b.min.y + b.max.y) / 2 - (img.height * scale) / 2 }
    : { x: 0, y: 0 };
  return { name: img.name, image: img.image, width: img.width, height: img.height, scale, calibrated: false, origin, rotation: 0, opacity: 0.6, refLines: [] };
}

export default function ComparePanel(p: Props) {
  const { doc, ops, tool, setTool } = p;
  const plan = doc.plan;
  const [busy, setBusy] = useState(false);
  const [meters, setMeters] = useState('');
  const [alignInfo, setAlignInfo] = useState<string | null>(null);

  const setPlan = (patch: Partial<PlanOverlay>) => plan && ops.edit({ ...doc, plan: { ...plan, ...patch } });
  const toggle = (t: Tool) => setTool(tool === t ? 'select' : t);

  const load = async () => {
    setBusy(true);
    try {
      const raw = await p.onImportPlan();
      if (raw) {
        const img = await normalizeImage(raw);
        ops.edit({ ...doc, plan: createOverlay(img, doc) });
        setTool('calibrate');
        setTimeout(p.onFit, 50);
      }
    } catch (e) {
      setAlignInfo(`Grundriss konnte nicht geladen werden: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  if (!plan) {
    return (
      <section className="insp-section">
        <header>
          <h3>Grundriss vergleichen</h3>
        </header>
        <p>Lade einen Grundriss als PDF oder Bild (JPG, PNG). Er wird über den Scan gelegt, kalibriert und ausgerichtet. Danach siehst du die Abweichungen jeder Wand.</p>
        <button className="primary" disabled={busy} onClick={load}>
          <Icon name="upload" size={18} /> {busy ? 'Wird geladen …' : 'Grundriss laden'}
        </button>
        {alignInfo && <p className="muted">{alignInfo}</p>}
      </section>
    );
  }

  const devs = p.deviations;
  const matched = devs.filter((d) => d.refId);
  const lengthDiffs = matched.filter((d) => d.refLength != null).map((d) => d.length - d.refLength!);
  const maxOffset = Math.max(0, ...matched.map((d) => d.offset ?? 0));
  const avgLen = lengthDiffs.length ? lengthDiffs.reduce((s, x) => s + Math.abs(x), 0) / lengthDiffs.length : 0;
  const wallNo = new Map(doc.walls.map((w, i) => [w.id, i + 1]));
  const worst = (d: WallDeviation) => Math.max(d.refLength != null ? Math.abs(d.length - d.refLength) : 0, d.offset ?? 0);
  const sorted = [...matched].sort((a, b) => worst(b) - worst(a));

  const calibPx = p.calibration ? Math.hypot(p.calibration[1].x - p.calibration[0].x, p.calibration[1].y - p.calibration[0].y) : 0;

  return (
    <>
      <section className="insp-section">
        <header>
          <h3>1 · Grundriss</h3>
          <div className="row-gap">
            <button className="icon" title="Anderen Grundriss laden" onClick={load} disabled={busy}>
              <Icon name="upload" size={18} />
            </button>
            <button className="icon danger" title="Grundriss entfernen" onClick={() => (ops.edit({ ...doc, plan: undefined }), setTool('select'))}>
              <Icon name="trash" size={18} />
            </button>
          </div>
        </header>
        <p className="muted">
          {plan.name} · {plan.width}×{plan.height} px
        </p>
        <label className="field">
          <span>Deckkraft {Math.round(plan.opacity * 100)} %</span>
          <input type="range" min={0.1} max={1} step={0.05} value={plan.opacity} onChange={(e) => setPlan({ opacity: Number(e.target.value) })} />
        </label>
      </section>

      <section className="insp-section">
        <header>
          <h3>2 · Maßstab</h3>
          {plan.calibrated && <span className="badge ok">kalibriert</span>}
        </header>
        <p className="muted">
          {plan.calibrated ? `1 Pixel = ${(plan.scale * 1000).toFixed(2)} mm` : 'Noch nicht kalibriert: Maßstab ist nur geschätzt.'}
        </p>
        <button className={tool === 'calibrate' ? 'active' : ''} onClick={() => toggle('calibrate')}>
          Zwei Punkte mit bekanntem Abstand antippen
        </button>
        {p.calibration && (
          <div className="calib">
            <p>
              Abstand im Plan: {calibPx.toFixed(0)} px. Wie lang ist diese Strecke in Wirklichkeit (laut Bemaßung)?
            </p>
            <div className="grid2">
              <label className="field">
                <span>Länge</span>
                <div className="num">
                  <input
                    autoFocus
                    inputMode="decimal"
                    placeholder="z. B. 5,00"
                    value={meters}
                    onChange={(e) => setMeters(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                  <em>m</em>
                </div>
              </label>
              <button
                className="primary"
                onClick={() => {
                  const m = parseFloat(meters.replace(',', '.'));
                  if (!(m > 0)) return;
                  ops.edit({ ...doc, plan: calibratePlan(plan, p.calibration![0], p.calibration![1], m) });
                  p.clearCalibration();
                  setMeters('');
                  setTool('movePlan');
                }}>
                Übernehmen
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="insp-section">
        <header>
          <h3>3 · Ausrichten</h3>
        </header>
        <div className="btn-row">
          <button className={tool === 'movePlan' ? 'active' : ''} onClick={() => toggle('movePlan')}>
            Plan verschieben
          </button>
          <button className={tool === 'rotatePlan' ? 'active' : ''} onClick={() => toggle('rotatePlan')}>
            Plan drehen
          </button>
        </div>
        <div className="grid2">
          <Num
            label="Drehung"
            unit="°"
            digits={2}
            value={(plan.rotation * 180) / Math.PI}
            onChange={(v) => {
              // um Planmitte drehen
              const c = planToWorld(plan, { x: plan.width / 2, y: plan.height / 2 });
              const next = { ...plan, rotation: (v * Math.PI) / 180 };
              const c2 = planToWorld(next, { x: plan.width / 2, y: plan.height / 2 });
              setPlan({ rotation: next.rotation, origin: { x: plan.origin.x + c.x - c2.x, y: plan.origin.y + c.y - c2.y } });
            }}
          />
          <div className="btn-row tight">
            {[-90, 90, 180].map((a) => (
              <button
                key={a}
                onClick={() => {
                  const c = planToWorld(plan, { x: plan.width / 2, y: plan.height / 2 });
                  const next = { ...plan, rotation: plan.rotation + (a * Math.PI) / 180 };
                  const c2 = planToWorld(next, { x: plan.width / 2, y: plan.height / 2 });
                  setPlan({ rotation: next.rotation, origin: { x: plan.origin.x + c.x - c2.x, y: plan.origin.y + c.y - c2.y } });
                }}>
                {a > 0 ? `+${a}` : a}°
              </button>
            ))}
          </div>
        </div>
        <button
          className="primary"
          disabled={!plan.calibrated || !plan.refLines.length || !doc.walls.length}
          onClick={() => {
            const { plan: next, rms } = autoAlignPlan(plan, doc.walls);
            if (!Number.isFinite(rms)) {
              setAlignInfo('Keine Zuordnung gefunden. Plan erst grob von Hand auflegen (< 1 m, < 20°).');
              return;
            }
            ops.edit({ ...doc, plan: next });
            setAlignInfo(`Ausgerichtet · mittlerer Restabstand ${fmtCm(rms)}`);
          }}>
          <Icon name="magic" size={18} /> Automatisch ausrichten
        </button>
        {alignInfo && <p className="muted">{alignInfo}</p>}
        {(!plan.calibrated || !plan.refLines.length) && <p className="hint">Automatisch ausrichten braucht einen kalibrierten Plan und abgezeichnete Soll-Wände (Schritt 4).</p>}
      </section>

      <section className="insp-section">
        <header>
          <h3>4 · Soll-Wände abzeichnen</h3>
          <span className="badge">{plan.refLines.length}</span>
        </header>
        <p className="muted">Zeichne die Wandlinien des Plans nach (Wandmitte oder Innenkante, wie beim Scan: RoomPlan misst Innenflächen).</p>
        <div className="btn-row">
          <button className={tool === 'trace' ? 'active' : ''} onClick={() => toggle('trace')}>
            Soll-Wände zeichnen
          </button>
          {p.selection?.kind === 'ref' && (
            <button
              className="danger"
              onClick={() => {
                setPlan({ refLines: plan.refLines.filter((l) => l.id !== p.selection!.id) });
                p.onSelect(null);
              }}>
              Linie löschen
            </button>
          )}
          {plan.refLines.length > 0 && (
            <button className="danger" onClick={() => setPlan({ refLines: [] })}>
              Alle löschen
            </button>
          )}
        </div>
      </section>

      <section className="insp-section">
        <header>
          <h3>5 · Abweichungen</h3>
        </header>
        {!plan.calibrated ? (
          <p className="muted">Erst kalibrieren.</p>
        ) : !matched.length ? (
          <p className="muted">Noch keine Wand einer Soll-Linie zugeordnet. Plan ausrichten und Soll-Wände abzeichnen.</p>
        ) : (
          <>
            <dl className="stats">
              <dt>Zugeordnete Wände</dt>
              <dd>
                {matched.length} von {devs.length}
              </dd>
              <dt>Ø Längenabweichung</dt>
              <dd>{fmtCm(avgLen)}</dd>
              <dt>Max. Versatz</dt>
              <dd>{fmtCm(maxOffset)}</dd>
            </dl>
            <table className="devs">
              <thead>
                <tr>
                  <th>Wand</th>
                  <th>Scan</th>
                  <th>Plan</th>
                  <th>Δ Länge</th>
                  <th>Versatz</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((d) => {
                  const dl = d.refLength != null ? d.length - d.refLength : null;
                  return (
                    <tr key={d.wallId} className={p.selection?.id === d.wallId ? 'sel' : ''} onClick={() => p.onSelect({ kind: 'wall', id: d.wallId })}>
                      <td>W{wallNo.get(d.wallId)}</td>
                      <td>{fmtM(d.length)}</td>
                      <td>{d.refLength != null ? fmtM(d.refLength) : '–'}</td>
                      <td className={`lvl-${deviationLevel(dl)}`}>{dl != null ? `${dl >= 0 ? '+' : ''}${fmtCm(dl)}` : '–'}</td>
                      <td className={`lvl-${deviationLevel(d.offset)}`} title={d.angleDeg != null ? `Winkel ${fmtDeg(d.angleDeg)}` : ''}>
                        {d.offset != null ? fmtCm(d.offset) : '–'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="hint">Grün ≤ 3 cm, gelb ≤ 10 cm, rot darüber. Wände ohne passende Soll-Linie werden grau dargestellt.</p>
          </>
        )}
      </section>
    </>
  );
}
