import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';

import { useLatest } from '@/hooks/use-latest';
import { projectBounds } from '@/lib/geometry';
import type { Project } from '@/lib/model';

import { buildProjectGroup, disposeGroup, type Pickable } from './scene';
import type { DocOps, Sel } from './types';

export type ThreeViewHandle = { topView(): void; resetView(): void };

type Props = {
  doc: Project;
  selection: Sel;
  onSelect: (s: Sel) => void;
  ops: DocOps;
  wallColors?: Record<string, string>;
  wallOpacity: number;
  showPlan: boolean;
  transformMode: 'translate' | 'rotate';
  ref?: Ref<ThreeViewHandle>;
};

type Ctx = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  orbit: OrbitControls;
  gizmo: TransformControls;
  content: THREE.Group | null;
  proxy: THREE.Object3D;
  raf: number;
  needsRender: boolean;
};

export default function ThreeView(props: Props) {
  const { doc, selection, wallColors, wallOpacity, showPlan, transformMode, ref } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const ctx = useRef<Ctx | null>(null);
  const latest = useLatest(props);
  const framed = useRef<string | null>(null);

  const frame = (top = false) => {
    const c = ctx.current;
    if (!c) return;
    const b = projectBounds(latest.current.doc) ?? { min: { x: -2, y: -2 }, max: { x: 2, y: 2 } };
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.y + b.max.y) / 2;
    const span = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, 3);
    c.orbit.target.set(cx, 0.8, cz);
    if (top) c.camera.position.set(cx, span * 1.35 + 2, cz + 0.001);
    else c.camera.position.set(cx + span * 0.55, span * 0.75 + 2, cz + span * 0.95);
    c.orbit.update();
    c.needsRender = true;
  };

  useImperativeHandle(ref, () => ({ topView: () => frame(true), resetView: () => frame(false) }));

  // Einmalige Initialisierung
  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(getComputedStyle(host).getPropertyValue('--bg-3d').trim() || '#e9eef3');
    scene.add(new THREE.HemisphereLight('#ffffff', '#b9b4aa', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 1.4);
    sun.position.set(8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    scene.add(sun);
    const grid = new THREE.GridHelper(60, 60, '#b8c2cc', '#d5dce2');
    grid.position.y = -0.002;
    scene.add(grid);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.maxPolarAngle = Math.PI * 0.495;

    const gizmo = new TransformControls(camera, renderer.domElement);
    gizmo.setSize(1.1);
    gizmo.setTranslationSnap(0.01);
    gizmo.setRotationSnap(THREE.MathUtils.degToRad(5));
    scene.add(gizmo.getHelper());
    const proxy = new THREE.Object3D();
    scene.add(proxy);

    const c: Ctx = { renderer, scene, camera, orbit, gizmo, content: null, proxy, raf: 0, needsRender: true };
    ctx.current = c;

    gizmo.addEventListener('dragging-changed', (e) => {
      orbit.enabled = !e.value;
      const sel = latest.current.selection;
      if (e.value) latest.current.ops.begin();
      else if (sel?.kind === 'object') {
        // Ergebnis übernehmen
        const d = latest.current.doc;
        latest.current.ops.update({
          ...d,
          objects: d.objects.map((o) =>
            o.id === sel.id
              ? {
                  ...o,
                  position: { x: round(proxy.position.x), y: round(proxy.position.z) },
                  rotation: proxy.rotation.y,
                }
              : o,
          ),
        });
      }
    });
    gizmo.addEventListener('objectChange', () => {
      // Live-Vorschau: Mesh des Objekts direkt mitbewegen
      const sel = latest.current.selection;
      const obj = sel && c.content?.getObjectByName(`obj:${sel.id}`);
      if (obj) {
        obj.position.x = proxy.position.x;
        obj.position.z = proxy.position.z;
        obj.rotation.y = proxy.rotation.y;
      }
      c.needsRender = true;
    });
    orbit.addEventListener('change', () => (c.needsRender = true));

    // Auswahl per Tippen (ohne Ziehen)
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = gizmo.axis ? null : { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || gizmo.dragging) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5;
      down = null;
      if (moved) return;
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const hits = c.content ? ray.intersectObject(c.content, true) : [];
      const hit = hits.find((h) => h.object.userData.pick);
      const pick = hit?.object.userData.pick as Pickable | undefined;
      latest.current.onSelect(pick ? { kind: pick.kind, id: pick.id } : null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      c.needsRender = true;
    });
    ro.observe(host);

    const loop = () => {
      c.raf = requestAnimationFrame(loop);
      const moving = orbit.update();
      if (c.needsRender || moving) {
        renderer.render(scene, camera);
        c.needsRender = false;
      }
    };
    loop();

    return () => {
      cancelAnimationFrame(c.raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      gizmo.detach();
      gizmo.dispose();
      orbit.dispose();
      if (c.content) disposeGroup(c.content);
      renderer.dispose();
      host.removeChild(renderer.domElement);
      ctx.current = null;
    };
    // einmalige Initialisierung; aktuelle Props über `latest`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Szene bei Änderungen neu aufbauen
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    if (c.content) {
      c.scene.remove(c.content);
      disposeGroup(c.content);
    }
    const sel = selection;
    const group = buildProjectGroup(doc, {
      selectedId: sel?.id ?? null,
      wallColors,
      wallOpacity,
      showPlan,
    });
    // Möbel-Gruppen benennen, damit der Gizmo sie live bewegen kann
    group.getObjectByName('Einrichtung')?.children.forEach((child) => {
      const pick = child.userData.pick as Pickable | undefined;
      if (pick) child.name = `obj:${pick.id}`;
    });
    c.content = group;
    c.scene.add(group);

    // Gizmo an ausgewähltes Möbelstück
    const f = sel?.kind === 'object' ? doc.objects.find((o) => o.id === sel.id) : undefined;
    if (f) {
      c.proxy.position.set(f.position.x, f.elevation + f.size.h / 2, f.position.y);
      c.proxy.rotation.set(0, f.rotation, 0);
      c.gizmo.attach(c.proxy);
      c.gizmo.setMode(transformMode);
      c.gizmo.showX = transformMode === 'translate';
      c.gizmo.showZ = transformMode === 'translate';
      c.gizmo.showY = transformMode === 'rotate';
    } else c.gizmo.detach();

    if (framed.current !== doc.id) {
      framed.current = doc.id;
      frame(false);
    }
    c.needsRender = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, selection, wallColors, wallOpacity, showPlan, transformMode]);

  return <div ref={hostRef} className="three-host" />;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
