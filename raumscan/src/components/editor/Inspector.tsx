import { useState, type ReactNode } from 'react';

import {
  clampOpening,
  deleteWall,
  fmtM,
  fmtM2,
  groupCenter,
  normAngle,
  pointInPolygon,
  polygonArea,
  polygonPerimeter,
  projectArea,
  setWallLength,
  splitWall,
  transformGroup,
  wallLength,
  wallPieces,
} from '@/lib/geometry';
import {
  CATEGORY_DEFAULT_SIZE,
  CATEGORY_LABELS,
  OPENING_DEFAULTS,
  OPENING_LABELS,
  uid,
  type Furniture,
  type FurnitureCategory,
  type OpeningType,
  type Project,
  type Vec2,
} from '@/lib/model';

import { Icon } from './icons';
import type { DocOps, Sel, Tool } from './types';

type Props = {
  doc: Project;
  selection: Sel;
  onSelect: (s: Sel) => void;
  ops: DocOps;
  tool: Tool;
  setTool: (t: Tool) => void;
  /** Mittelpunkt der aktuellen Ansicht – dort werden neue Möbel eingefügt. */
  viewCenter: () => Vec2;
};

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

/** Zahlenfeld, das erst bei Enter/Verlassen übernimmt. */
export function Num(props: { label: string; value: number; unit?: string; step?: number; min?: number; digits?: number; onChange: (v: number) => void; disabled?: boolean }) {
  const digits = props.digits ?? 2;
  const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(digits) : '');
  // Während der Eingabe eigener Text, sonst immer der aktuelle Wert
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text == null) return;
    const v = parseFloat(text.replace(',', '.'));
    setText(null);
    if (!Number.isFinite(v) || (props.min != null && v < props.min)) return;
    if (Math.abs(v - props.value) > 1e-9) props.onChange(v);
  };
  return (
    <label className="field">
      <span>{props.label}</span>
      <div className="num">
        <input
          inputMode="decimal"
          value={text ?? fmt(props.value)}
          disabled={props.disabled}
          onFocus={() => setText(fmt(props.value))}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            e.stopPropagation();
          }}
        />
        {props.unit && <em>{props.unit}</em>}
      </div>
    </label>
  );
}

function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="insp-section">
      <header>
        <h3>{title}</h3>
        {actions}
      </header>
      {children}
    </section>
  );
}

export default function Inspector({ doc, selection, onSelect, ops, tool, setTool, viewCenter }: Props) {
  const sel = selection;

  const addFurniture = (category: FurnitureCategory) => {
    const c = viewCenter();
    const f: Furniture = {
      id: uid('f'),
      group: 'manuell',
      category,
      position: { x: Math.round(c.x * 100) / 100, y: Math.round(c.y * 100) / 100 },
      elevation: category === 'television' ? 0.9 : 0,
      rotation: 0,
      size: { ...CATEGORY_DEFAULT_SIZE[category] },
    };
    ops.edit({ ...doc, objects: [...doc.objects, f] });
    onSelect({ kind: 'object', id: f.id });
  };

  // ---------------------------------------------------------------- Wand
  if (sel?.kind === 'wall') {
    const w = doc.walls.find((x) => x.id === sel.id);
    if (!w) return null;
    const L = wallLength(w);
    const ops_ = doc.openings.filter((o) => o.wallId === w.id);
    const setW = (patch: Partial<typeof w>) => ops.edit({ ...doc, walls: doc.walls.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) });
    const addOpening = (type: OpeningType) => {
      const def = OPENING_DEFAULTS[type];
      const o = clampOpening({ id: uid('o'), wallId: w.id, type, offset: L / 2, ...def }, w);
      ops.edit({ ...doc, openings: [...doc.openings, o] });
      onSelect({ kind: 'opening', id: o.id });
    };
    const area = wallPieces(w, doc.openings).reduce((s, p) => s + (p.x1 - p.x0) * (p.y1 - p.y0), 0);
    return (
      <Section title="Wand" actions={<DeleteBtn onClick={() => (ops.edit(deleteWall(doc, w.id)), onSelect(null))} />}>
        <LengthField doc={doc} wallId={w.id} length={L} ops={ops} />
        <div className="grid2">
          <Num label="Höhe" unit="m" value={w.height} min={0.1} onChange={(v) => setW({ height: v })} />
          <Num label="Dicke" unit="m" value={w.thickness} min={0.01} digits={3} onChange={(v) => setW({ thickness: v })} />
        </div>
        <p className="muted">Wandfläche (ohne Öffnungen): {fmtM2(area)}</p>
        <div className="btn-row">
          <button onClick={() => addOpening('door')}>+ Tür</button>
          <button onClick={() => addOpening('window')}>+ Fenster</button>
          <button onClick={() => addOpening('opening')}>+ Durchgang</button>
        </div>
        <div className="btn-row">
          <button onClick={() => ops.edit(splitWall(doc, w.id, 0.5, uid('w')))}>Wand in der Mitte teilen</button>
        </div>
        {ops_.length > 0 && (
          <ul className="list">
            {ops_.map((o) => (
              <li key={o.id}>
                <button className="link" onClick={() => onSelect({ kind: 'opening', id: o.id })}>
                  {OPENING_LABELS[o.type]} · {fmtM(o.width)} × {fmtM(o.height)}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="hint">Tipp: Endpunkte ziehen ändert Länge und Winkel, die Wand selbst ziehen verschiebt sie parallel. Angrenzende Wände und Böden gehen mit.</p>
      </Section>
    );
  }

  // ---------------------------------------------------------------- Öffnung
  if (sel?.kind === 'opening') {
    const o = doc.openings.find((x) => x.id === sel.id);
    const w = o && doc.walls.find((x) => x.id === o.wallId);
    if (!o || !w) return null;
    const set = (patch: Partial<typeof o>) =>
      ops.edit({ ...doc, openings: doc.openings.map((x) => (x.id === o.id ? clampOpening({ ...x, ...patch }, w) : x)) });
    return (
      <Section
        title={OPENING_LABELS[o.type]}
        actions={<DeleteBtn onClick={() => (ops.edit({ ...doc, openings: doc.openings.filter((x) => x.id !== o.id) }), onSelect(null))} />}>
        <label className="field">
          <span>Art</span>
          <select value={o.type} onChange={(e) => set({ type: e.target.value as OpeningType, sill: e.target.value === 'window' ? Math.max(o.sill, 0.5) : 0 })}>
            {Object.entries(OPENING_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="grid2">
          <Num label="Breite" unit="m" value={o.width} min={0.1} onChange={(v) => set({ width: v })} />
          <Num label="Höhe" unit="m" value={o.height} min={0.1} onChange={(v) => set({ height: v })} />
          <Num label="Brüstung" unit="m" value={o.sill} min={0} onChange={(v) => set({ sill: v })} disabled={o.type !== 'window'} />
          <Num label="Abstand Wandanfang" unit="m" value={o.offset - o.width / 2} min={0} onChange={(v) => set({ offset: v + o.width / 2 })} />
        </div>
        <button className="link" onClick={() => onSelect({ kind: 'wall', id: w.id })}>
          ← zur Wand ({fmtM(wallLength(w))})
        </button>
      </Section>
    );
  }

  // ---------------------------------------------------------------- Möbel
  if (sel?.kind === 'object') {
    const f = doc.objects.find((x) => x.id === sel.id);
    if (!f) return null;
    const set = (patch: Partial<Furniture>) => ops.edit({ ...doc, objects: doc.objects.map((x) => (x.id === f.id ? { ...x, ...patch } : x)) });
    return (
      <Section
        title={f.label || CATEGORY_LABELS[f.category]}
        actions={
          <div className="row-gap">
            <button
              className="icon"
              title="Duplizieren"
              onClick={() => {
                const copy = { ...f, id: uid('f'), position: { x: f.position.x + 0.3, y: f.position.y + 0.3 } };
                ops.edit({ ...doc, objects: [...doc.objects, copy] });
                onSelect({ kind: 'object', id: copy.id });
              }}>
              <Icon name="copy" size={18} />
            </button>
            <DeleteBtn onClick={() => (ops.edit({ ...doc, objects: doc.objects.filter((x) => x.id !== f.id) }), onSelect(null))} />
          </div>
        }>
        <label className="field">
          <span>Kategorie</span>
          <select value={f.category} onChange={(e) => set({ category: e.target.value as FurnitureCategory })}>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Bezeichnung</span>
          <input value={f.label ?? ''} placeholder={CATEGORY_LABELS[f.category]} onChange={(e) => set({ label: e.target.value || undefined })} onKeyDown={(e) => e.stopPropagation()} />
        </label>
        <div className="grid3">
          <Num label="Breite" unit="m" value={f.size.w} min={0.01} onChange={(v) => set({ size: { ...f.size, w: v } })} />
          <Num label="Tiefe" unit="m" value={f.size.d} min={0.01} onChange={(v) => set({ size: { ...f.size, d: v } })} />
          <Num label="Höhe" unit="m" value={f.size.h} min={0.01} onChange={(v) => set({ size: { ...f.size, h: v } })} />
        </div>
        <div className="grid3">
          <Num label="Drehung" unit="°" digits={1} value={normDeg(deg(f.rotation))} onChange={(v) => set({ rotation: normAngle(rad(v)) })} />
          <Num label="X" unit="m" value={f.position.x} onChange={(v) => set({ position: { ...f.position, x: v } })} />
          <Num label="Y" unit="m" value={f.position.y} onChange={(v) => set({ position: { ...f.position, y: v } })} />
        </div>
        <div className="grid2">
          <Num label="Über Boden" unit="m" value={f.elevation} min={0} onChange={(v) => set({ elevation: v })} />
          <label className="field">
            <span>Farbe</span>
            <input type="color" value={f.color ?? '#b8a9c9'} onChange={(e) => set({ color: e.target.value })} />
          </label>
        </div>
        <div className="btn-row">
          <button onClick={() => set({ rotation: normAngle(f.rotation + Math.PI / 2) })}>↻ 90°</button>
          <button onClick={() => set({ size: { ...f.size, w: f.size.d, d: f.size.w } })}>Breite ⇄ Tiefe</button>
        </div>
      </Section>
    );
  }

  // ---------------------------------------------------------------- Raum
  if (sel?.kind === 'room') {
    const r = doc.rooms.find((x) => x.id === sel.id);
    if (!r) return null;
    return (
      <Section title="Raum" actions={<DeleteBtn onClick={() => (ops.edit({ ...doc, rooms: doc.rooms.filter((x) => x.id !== r.id) }), onSelect(null))} />}>
        <label className="field">
          <span>Name</span>
          <input
            value={r.name}
            onChange={(e) => ops.edit({ ...doc, rooms: doc.rooms.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)) })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </label>
        <dl className="stats">
          <dt>Fläche</dt>
          <dd>{fmtM2(polygonArea(r.polygon))}</dd>
          <dt>Umfang</dt>
          <dd>{fmtM(polygonPerimeter(r.polygon))}</dd>
          <dt>Ecken</dt>
          <dd>{r.polygon.length}</dd>
        </dl>
        <p className="hint">Der Boden folgt automatisch, wenn du Wandecken verschiebst. Mit dem Werkzeug „Raum“ kannst du einen Boden neu zeichnen.</p>
        <button className="link" onClick={() => onSelect(null)}>
          Auswahl aufheben
        </button>
        <RoomContents doc={doc} roomId={r.id} onSelect={onSelect} />
      </Section>
    );
  }

  // ---------------------------------------------------------------- Scan (Gruppe)
  if (sel?.kind === 'scan') {
    const s = doc.scans.find((x) => x.id === sel.id);
    if (!s) return null;
    const pivot = groupCenter(doc, s.group);
    return (
      <Section title={s.name}>
        <p className="muted">
          {doc.walls.filter((w) => w.group === s.group).length} Wände · {doc.objects.filter((o) => o.group === s.group).length} Objekte ·{' '}
          {new Date(s.createdAt).toLocaleString('de-DE')}
        </p>
        <p className="hint">Scans aus verschiedenen Durchgängen haben eigene Koordinaten. Verschiebe oder drehe einen Scan, bis er an die anderen anschließt.</p>
        <div className="btn-row">
          <button className={tool === 'moveScan' ? 'active' : ''} onClick={() => setTool(tool === 'moveScan' ? 'select' : 'moveScan')}>
            Verschieben (ziehen)
          </button>
          <button className={tool === 'rotateScan' ? 'active' : ''} onClick={() => setTool(tool === 'rotateScan' ? 'select' : 'rotateScan')}>
            Drehen (ziehen)
          </button>
        </div>
        <div className="btn-row">
          {[-90, -5, -1, 1, 5, 90].map((a) => (
            <button key={a} onClick={() => ops.edit(transformGroup(doc, s.group, { x: 0, y: 0 }, rad(a), pivot))}>
              {a > 0 ? `+${a}°` : `${a}°`}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Name</span>
          <input
            value={s.name}
            onChange={(e) => ops.edit({ ...doc, scans: doc.scans.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)) })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </label>
        <button
          className="danger"
          onClick={() => {
            ops.edit({
              ...doc,
              scans: doc.scans.filter((x) => x.id !== s.id),
              walls: doc.walls.filter((w) => w.group !== s.group),
              openings: doc.openings.filter((o) => doc.walls.some((w) => w.id === o.wallId && w.group !== s.group)),
              objects: doc.objects.filter((o) => o.group !== s.group),
              rooms: doc.rooms.filter((r) => r.group !== s.group),
            });
            onSelect(null);
            setTool('select');
          }}>
          Scan mit allen Elementen löschen
        </button>
      </Section>
    );
  }

  // ---------------------------------------------------------------- Projekt
  return (
    <>
      <Section title="Projekt">
        <label className="field">
          <span>Name</span>
          <input value={doc.name} onChange={(e) => ops.edit({ ...doc, name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        </label>
        <dl className="stats">
          <dt>Räume</dt>
          <dd>{doc.rooms.length}</dd>
          <dt>Wohnfläche (Böden)</dt>
          <dd>{fmtM2(projectArea(doc))}</dd>
          <dt>Wände</dt>
          <dd>
            {doc.walls.length} · {fmtM(doc.walls.reduce((s, w) => s + wallLength(w), 0))}
          </dd>
          <dt>Türen / Fenster</dt>
          <dd>
            {doc.openings.filter((o) => o.type === 'door').length} / {doc.openings.filter((o) => o.type === 'window').length}
          </dd>
          <dt>Einrichtung</dt>
          <dd>{doc.objects.length} Objekte</dd>
        </dl>
      </Section>
      {doc.rooms.length > 0 && (
        <Section title="Räume">
          <ul className="list">
            {doc.rooms.map((r) => (
              <li key={r.id}>
                <button className="link" onClick={() => onSelect({ kind: 'room', id: r.id })}>
                  {r.name}
                </button>
                <span>{fmtM2(polygonArea(r.polygon))}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {doc.scans.length > 0 && (
        <Section title="Scans">
          <ul className="list">
            {doc.scans.map((s) => (
              <li key={s.id}>
                <button className="link" onClick={() => onSelect({ kind: 'scan', id: s.id })}>
                  {s.name}
                </button>
                <span>{new Date(s.createdAt).toLocaleDateString('de-DE')}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Einrichtung hinzufügen">
        <div className="palette">
          {(Object.keys(CATEGORY_LABELS) as FurnitureCategory[]).map((c) => (
            <button key={c} onClick={() => addFurniture(c)}>
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Bedienung">
        <ul className="hint-list">
          <li>Antippen wählt Wände, Türen, Möbel und Räume aus.</li>
          <li>Ziehen auf freier Fläche verschiebt die Ansicht, zwei Finger oder Mausrad zoomen.</li>
          <li>„Wand“: Punkte nacheinander antippen; Doppeltippen beendet. Rastet an Ecken, 15°-Winkeln und 1 cm ein.</li>
          <li>Entf löscht, Strg+Z / Strg+Umschalt+Z für Rückgängig/Wiederholen.</li>
        </ul>
      </Section>
    </>
  );
}

function LengthField({ doc, wallId, length, ops }: { doc: Project; wallId: string; length: number; ops: DocOps }) {
  const [anchor, setAnchor] = useState<'a' | 'b' | 'center'>('a');
  return (
    <div className="grid2">
      <Num label="Länge" unit="m" value={length} min={0.05} onChange={(v) => ops.edit(setWallLength(doc, wallId, v, anchor))} />
      <label className="field">
        <span>Fest bleibt</span>
        <select value={anchor} onChange={(e) => setAnchor(e.target.value as typeof anchor)}>
          <option value="a">Anfang</option>
          <option value="b">Ende</option>
          <option value="center">Mitte</option>
        </select>
      </label>
    </div>
  );
}

function RoomContents({ doc, roomId, onSelect }: { doc: Project; roomId: string; onSelect: (s: Sel) => void }) {
  const r = doc.rooms.find((x) => x.id === roomId)!;
  const inside = doc.objects.filter((o) => pointInPolygon(o.position, r.polygon));
  if (!inside.length) return null;
  return (
    <>
      <h4>Einrichtung im Raum</h4>
      <ul className="list">
        {inside.map((o) => (
          <li key={o.id}>
            <button className="link" onClick={() => onSelect({ kind: 'object', id: o.id })}>
              {o.label || CATEGORY_LABELS[o.category]}
            </button>
            <span>
              {o.size.w.toFixed(2)} × {o.size.d.toFixed(2)} m
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function DeleteBtn({ onClick }: { onClick: () => void }) {
  return (
    <button className="icon danger" title="Löschen" onClick={onClick}>
      <Icon name="trash" size={18} />
    </button>
  );
}

const normDeg = (d: number) => {
  let r = d % 360;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  return r;
};
