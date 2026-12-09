import * as DocumentPicker from 'expo-document-picker';

import type { PlanImage } from '../components/editor/types';

export type ExportFile = { name: string; mime: string; base64: string };

/** Im Browser: Datei herunterladen. */
export async function shareFile(file: ExportFile): Promise<void> {
  const bin = atob(file.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function shareUri(uri: string): Promise<void> {
  window.open(uri, '_blank');
}

function readAsDataURL(f: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}

type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(src: { data: ArrayBuffer }): { promise: Promise<PdfDoc> };
};
type PdfDoc = { numPages: number; getPage(n: number): Promise<PdfPage> };
type PdfPage = {
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown; canvas?: HTMLCanvasElement }): { promise: Promise<void> };
};

let pdfjs: Promise<PdfJs> | null = null;
function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjs) {
    const base = `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}`.replace(/\/$/, '');
    // Am Bundler vorbei laden (pdf.js liegt in public/pdfjs, siehe scripts/copy-pdfjs.mjs)
    const dynImport = new Function('u', 'return import(u)') as (u: string) => Promise<PdfJs>;
    pdfjs = dynImport(`${base}/pdfjs/pdf.min.mjs`).then((m) => {
      m.GlobalWorkerOptions.workerSrc = `${base}/pdfjs/pdf.worker.min.mjs`;
      return m;
    });
  }
  return pdfjs;
}

async function renderPdf(file: Blob, maxSize = 3200): Promise<{ image: string; width: number; height: number }> {
  const lib = await loadPdfJs();
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const page = await doc.getPage(1);
  const v1 = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: maxSize / Math.max(v1.width, v1.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return { image: canvas.toDataURL('image/jpeg', 0.85), width: canvas.width, height: canvas.height };
}

export async function pickPlanImage(): Promise<PlanImage | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], base64: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  const isPdf = asset.mimeType === 'application/pdf' || asset.name.toLowerCase().endsWith('.pdf');
  if (isPdf) return { name: asset.name, ...(await renderPdf(blob)) };
  return { name: asset.name, image: await readAsDataURL(blob), width: 0, height: 0 };
}

export async function pickTextFile(): Promise<{ name: string; text: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', '.json', 'text/plain'], base64: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  return { name: asset.name, text: await blob.text() };
}
