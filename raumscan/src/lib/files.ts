import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { RoomScanner } from '../../modules/room-scanner';
import type { PlanImage } from '../components/editor/types';

/**
 * Dateifunktionen für iOS/Android. Web-Variante: files.web.ts.
 */

export type ExportFile = { name: string; mime: string; base64: string };

/** Speichert eine Datei im Cache und öffnet das Teilen-Menü (AirDrop, Dateien, Mail …). */
export async function shareFile(file: ExportFile): Promise<void> {
  const f = new File(Paths.cache, file.name);
  if (f.exists) f.delete();
  f.create();
  await f.write(file.base64, { encoding: 'base64' });
  await Sharing.shareAsync(f.uri, { mimeType: file.mime, dialogTitle: file.name });
}

export async function shareUri(uri: string, mimeType?: string): Promise<void> {
  await Sharing.shareAsync(uri, { mimeType });
}

/** Grundriss (PDF oder Bild) auswählen und als data:-URL liefern. */
export async function pickPlanImage(): Promise<PlanImage | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const isPdf = asset.mimeType === 'application/pdf' || asset.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    if (!RoomScanner.available) throw new Error('PDF-Grundrisse benötigen den eigenen iOS-Build (nicht Expo Go). Bitte als Bild exportieren.');
    const page = await RoomScanner.renderPdfPage(asset.uri, 0, 3200);
    const b64 = await new File(page.uri).base64();
    return { name: asset.name, image: `data:image/jpeg;base64,${b64}`, width: Math.round(page.width), height: Math.round(page.height) };
  }
  const b64 = await new File(asset.uri).base64();
  const mime = asset.mimeType ?? 'image/jpeg';
  // Größe ermitteln macht der Editor (Bild wird dort ohnehin dekodiert) – hier nur Platzhalter
  return { name: asset.name, image: `data:${mime};base64,${b64}`, width: 0, height: 0 };
}

/** Projektdatei (.json) auswählen und als Text liefern. */
export async function pickTextFile(): Promise<{ name: string; text: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  return { name: asset.name, text: await new File(asset.uri).text() };
}
