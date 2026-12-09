import { requireOptionalNativeModule } from 'expo';

import type { RPScanResult, ScanOptions } from './src/RoomScanner.types';

export * from './src/RoomScanner.types';

type RoomScannerNative = {
  isSupported(): boolean;
  startCapture(options: ScanOptions): Promise<RPScanResult>;
  renderPdfPage(uri: string, pageIndex: number, maxSize: number): Promise<{ uri: string; width: number; height: number; pageCount: number }>;
};

/**
 * Natives RoomPlan-Modul. `null` im Browser, auf Android und in Expo Go,
 * also überall dort, wo kein eigener iOS-Build mit diesem Modul läuft.
 */
const native = requireOptionalNativeModule<RoomScannerNative>('RoomScanner');

export const RoomScanner = {
  /** Modul ist eingebaut (eigener iOS-Build). */
  available: native != null,
  /** Gerät hat LiDAR und unterstützt RoomPlan. */
  isSupported(): boolean {
    try {
      return native?.isSupported() ?? false;
    } catch {
      return false;
    }
  },
  /** Startet den Scan. Gibt `null` zurück, wenn abgebrochen wurde. */
  async startCapture(options: ScanOptions = {}): Promise<RPScanResult | null> {
    if (!native) throw new Error('Scannen ist nur in der iPhone-App möglich.');
    try {
      return await native.startCapture({ multiRoom: options.multiRoom ?? true });
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_CANCELED') return null;
      throw e;
    }
  },
  renderPdfPage(uri: string, pageIndex = 0, maxSize = 3000) {
    if (!native) throw new Error('PDF-Rendering ist hier nicht verfügbar.');
    return native.renderPdfPage(uri, pageIndex, maxSize);
  },
};
