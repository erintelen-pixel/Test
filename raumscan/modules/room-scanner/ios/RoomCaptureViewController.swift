import ARKit
import RoomPlan
import UIKit

enum ScanOutcome {
  case success([String: Any])
  case canceled
  case failure(String)
}

/// Vollbild-Scan mit Apples RoomCaptureView.
///
/// Ablauf: Raum scannen → „Raum abschließen“ → RoomPlan verarbeitet den Raum →
/// „Weiterer Raum“ (gleiche ARSession, also gleiches Koordinatensystem) oder „Übernehmen“.
/// Beim Übernehmen werden mehrere Räume mit `StructureBuilder` zu einem Gebäude zusammengeführt.
final class RoomCaptureViewController: UIViewController, RoomCaptureViewDelegate {
  private let multiRoom: Bool
  private var completion: ((ScanOutcome) -> Void)?

  private let arSession = ARSession()
  private var captureView: RoomCaptureView!
  private let configuration = RoomCaptureSession.Configuration()
  private var rooms: [CapturedRoom] = []
  private var isScanning = false
  private var isFinishing = false

  private let statusLabel = UILabel()
  private let primaryButton = UIButton(type: .system)
  private let secondaryButton = UIButton(type: .system)
  private let cancelButton = UIButton(type: .system)
  private let spinner = UIActivityIndicatorView(style: .large)

  init(multiRoom: Bool, completion: @escaping (ScanOutcome) -> Void) {
    self.multiRoom = multiRoom
    self.completion = completion
    super.init(nibName: nil, bundle: nil)
  }

  required init?(coder: NSCoder) {
    self.multiRoom = false
    super.init(coder: coder)
  }

  // MARK: - Lifecycle

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black

    captureView = RoomCaptureView(frame: view.bounds, arSession: arSession)
    captureView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    captureView.delegate = self
    view.addSubview(captureView)

    setupControls()
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    if !isScanning && rooms.isEmpty { startRoom() }
  }

  override var prefersStatusBarHidden: Bool { true }

  // MARK: - UI

  private func setupControls() {
    func style(_ b: UIButton, filled: Bool) {
      var config = filled ? UIButton.Configuration.filled() : UIButton.Configuration.tinted()
      config.cornerStyle = .capsule
      config.buttonSize = .large
      config.baseBackgroundColor = filled ? UIColor(red: 0.05, green: 0.55, blue: 0.95, alpha: 1) : .white
      config.baseForegroundColor = filled ? .white : .white
      b.configuration = config
      b.translatesAutoresizingMaskIntoConstraints = false
      view.addSubview(b)
    }
    style(primaryButton, filled: true)
    style(secondaryButton, filled: false)
    style(cancelButton, filled: false)
    cancelButton.setTitle("Abbrechen", for: .normal)

    primaryButton.addTarget(self, action: #selector(primaryTapped), for: .touchUpInside)
    secondaryButton.addTarget(self, action: #selector(secondaryTapped), for: .touchUpInside)
    cancelButton.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)

    statusLabel.translatesAutoresizingMaskIntoConstraints = false
    statusLabel.textColor = .white
    statusLabel.font = .preferredFont(forTextStyle: .headline)
    statusLabel.textAlignment = .center
    statusLabel.numberOfLines = 2
    statusLabel.backgroundColor = UIColor.black.withAlphaComponent(0.45)
    statusLabel.layer.cornerRadius = 12
    statusLabel.layer.masksToBounds = true
    view.addSubview(statusLabel)

    spinner.translatesAutoresizingMaskIntoConstraints = false
    spinner.color = .white
    spinner.hidesWhenStopped = true
    view.addSubview(spinner)

    let g = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      cancelButton.topAnchor.constraint(equalTo: g.topAnchor, constant: 8),
      cancelButton.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 16),

      statusLabel.topAnchor.constraint(equalTo: cancelButton.bottomAnchor, constant: 12),
      statusLabel.centerXAnchor.constraint(equalTo: g.centerXAnchor),
      statusLabel.widthAnchor.constraint(lessThanOrEqualTo: g.widthAnchor, constant: -32),
      statusLabel.heightAnchor.constraint(greaterThanOrEqualToConstant: 36),

      primaryButton.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -16),
      primaryButton.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -16),
      primaryButton.leadingAnchor.constraint(equalTo: g.centerXAnchor, constant: 6),

      secondaryButton.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -16),
      secondaryButton.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 16),
      secondaryButton.trailingAnchor.constraint(equalTo: g.centerXAnchor, constant: -6),

      spinner.centerXAnchor.constraint(equalTo: g.centerXAnchor),
      spinner.centerYAnchor.constraint(equalTo: g.centerYAnchor),
    ])
  }

  private func setStatus(_ text: String) {
    statusLabel.text = "  \(text)  "
  }

  private func updateControls() {
    if isFinishing {
      primaryButton.isHidden = true
      secondaryButton.isHidden = true
      cancelButton.isEnabled = false
      return
    }
    cancelButton.isEnabled = true
    if isScanning {
      primaryButton.isHidden = false
      primaryButton.setTitle("Raum abschließen", for: .normal)
      secondaryButton.isHidden = true
      setStatus(rooms.isEmpty ? "Raum langsam abfilmen: Wände, Ecken, Türen, Möbel" : "Raum \(rooms.count + 1) scannen")
    } else {
      primaryButton.isHidden = rooms.isEmpty
      primaryButton.setTitle(rooms.count > 1 ? "\(rooms.count) Räume übernehmen" : "Übernehmen", for: .normal)
      secondaryButton.isHidden = !multiRoom || rooms.isEmpty
      secondaryButton.setTitle("Weiterer Raum", for: .normal)
    }
  }

  // MARK: - Aktionen

  private func startRoom() {
    isScanning = true
    captureView.captureSession.run(configuration: configuration)
    updateControls()
  }

  @objc private func primaryTapped() {
    if isScanning {
      isScanning = false
      primaryButton.isHidden = true
      setStatus("Raum wird verarbeitet …")
      spinner.startAnimating()
      // ARSession weiterlaufen lassen, damit der nächste Raum im selben Koordinatensystem liegt.
      captureView.captureSession.stop(pauseARSession: false)
    } else {
      finish()
    }
  }

  @objc private func secondaryTapped() {
    startRoom()
  }

  @objc private func cancelTapped() {
    if isScanning { captureView.captureSession.stop() }
    arSession.pause()
    complete(.canceled)
  }

  // MARK: - RoomCaptureViewDelegate

  func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
    return true
  }

  func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
    spinner.stopAnimating()
    if let error = error {
      setStatus("Fehler: \(error.localizedDescription)")
    } else {
      rooms.append(processedResult)
      setStatus(rooms.count == 1 ? "1 Raum erfasst" : "\(rooms.count) Räume erfasst")
    }
    updateControls()
  }

  // MARK: - Ergebnis

  private func finish() {
    guard !rooms.isEmpty else { return }
    isFinishing = true
    updateControls()
    setStatus("Gebäude wird zusammengesetzt …")
    spinner.startAnimating()
    arSession.pause()

    let rooms = self.rooms
    Task { @MainActor in
      var structure: CapturedStructure? = nil
      if rooms.count > 1 {
        do {
          let builder = StructureBuilder(options: [.beautifyObjects])
          structure = try await builder.capturedStructure(from: rooms)
        } catch {
          // Zusammenführen fehlgeschlagen → Räume einzeln übergeben (gleiches Koordinatensystem)
          structure = nil
        }
      }
      let usdz = self.exportUSDZ(rooms: rooms, structure: structure)
      var payload: [String: Any] = [
        "rooms": rooms.map(RoomSerializer.room),
        "usdzUri": RoomSerializer.orNull(usdz),
        "structure": NSNull(),
      ]
      if let structure = structure {
        payload["structure"] = RoomSerializer.structure(structure)
      }
      self.complete(.success(payload))
    }
  }

  private func exportUSDZ(rooms: [CapturedRoom], structure: CapturedStructure?) -> String? {
    do {
      let dir = try FileManager.default
        .url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        .appendingPathComponent("scans", isDirectory: true)
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      let url = dir.appendingPathComponent("scan-\(UUID().uuidString).usdz")
      if let structure = structure {
        try structure.export(to: url)
      } else if let room = rooms.first {
        try room.export(to: url)
      }
      return url.absoluteString
    } catch {
      return nil
    }
  }

  private func complete(_ outcome: ScanOutcome) {
    guard let completion = completion else { return }
    self.completion = nil
    dismiss(animated: true) {
      completion(outcome)
    }
  }
}
