import ExpoModulesCore
import PDFKit
import RoomPlan
import UIKit

struct ScanOptions: Record {
  @Field var multiRoom: Bool = true
}

public class RoomScannerModule: Module {
  /// Es kann immer nur ein Scan gleichzeitig laufen.
  private weak var activeScan: RoomCaptureViewController?

  public func definition() -> ModuleDefinition {
    Name("RoomScanner")

    /// true auf Geräten mit LiDAR (z. B. iPhone 12 Pro und neuer, iPad Pro).
    Function("isSupported") { () -> Bool in
      return RoomCaptureSession.isSupported
    }

    /// Startet den Scan im Vollbild. Ergebnis siehe `RPScanResult` in RoomScanner.types.ts.
    /// Bei Abbruch wird mit `ERR_CANCELED` abgelehnt.
    AsyncFunction("startCapture") { (options: ScanOptions, promise: Promise) in
      guard RoomCaptureSession.isSupported else {
        promise.reject("ERR_UNSUPPORTED", "Dieses Gerät hat keinen LiDAR-Sensor. RoomPlan wird nicht unterstützt.")
        return
      }
      guard self.activeScan == nil else {
        promise.reject("ERR_BUSY", "Es läuft bereits ein Scan.")
        return
      }
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_NO_VIEW", "Die Scan-Ansicht konnte nicht geöffnet werden.")
        return
      }
      let controller = RoomCaptureViewController(multiRoom: options.multiRoom) { result in
        switch result {
        case .success(let payload):
          promise.resolve(payload)
        case .canceled:
          promise.reject("ERR_CANCELED", "Scan abgebrochen.")
        case .failure(let message):
          promise.reject("ERR_SCAN", message)
        }
      }
      controller.modalPresentationStyle = .fullScreen
      self.activeScan = controller
      presenter.present(controller, animated: true)
    }.runOnQueue(.main)

    /// Rendert eine PDF-Seite als JPEG (für Grundrisse). maxSize = längste Kante in Pixeln.
    AsyncFunction("renderPdfPage") { (uri: String, pageIndex: Int, maxSize: Double, promise: Promise) in
      guard let url = URL(string: uri), let document = PDFDocument(url: url) else {
        promise.reject("ERR_PDF", "Die PDF-Datei konnte nicht geöffnet werden.")
        return
      }
      let index = max(0, min(pageIndex, document.pageCount - 1))
      guard let page = document.page(at: index) else {
        promise.reject("ERR_PDF", "Die PDF-Seite \(pageIndex + 1) existiert nicht.")
        return
      }
      let bounds = page.bounds(for: .mediaBox)
      // Seitendrehung berücksichtigen
      let rotated = page.rotation % 180 != 0
      let pageW = rotated ? bounds.height : bounds.width
      let pageH = rotated ? bounds.width : bounds.height
      let factor = CGFloat(maxSize) / max(pageW, pageH)
      let size = CGSize(width: floor(pageW * factor), height: floor(pageH * factor))
      let image = page.thumbnail(of: size, for: .mediaBox)
      guard let data = image.jpegData(compressionQuality: 0.85) else {
        promise.reject("ERR_PDF", "Die PDF-Seite konnte nicht gerendert werden.")
        return
      }
      let out = FileManager.default.temporaryDirectory.appendingPathComponent("plan-\(UUID().uuidString).jpg")
      do {
        try data.write(to: out)
      } catch {
        promise.reject("ERR_PDF", error.localizedDescription)
        return
      }
      promise.resolve([
        "uri": out.absoluteString,
        "width": Double(image.size.width * image.scale),
        "height": Double(image.size.height * image.scale),
        "pageCount": document.pageCount,
      ])
    }
  }
}
