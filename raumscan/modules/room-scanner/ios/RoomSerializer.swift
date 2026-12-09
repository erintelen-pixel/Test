import Foundation
import RoomPlan
import simd

/// Wandelt RoomPlan-Ergebnisse in JSON-kompatible Dictionaries (Format: RoomScanner.types.ts).
enum RoomSerializer {
  static func matrix(_ m: simd_float4x4) -> [Double] {
    let c = [m.columns.0, m.columns.1, m.columns.2, m.columns.3]
    return c.flatMap { [Double($0.x), Double($0.y), Double($0.z), Double($0.w)] }
  }

  static func orNull(_ value: Any?) -> Any {
    if let value = value { return value }
    return NSNull()
  }

  static func vector(_ v: simd_float3) -> [Double] {
    [Double(v.x), Double(v.y), Double(v.z)]
  }

  static func surface(_ s: CapturedRoom.Surface) -> [String: Any] {
    var d: [String: Any] = [
      "id": s.identifier.uuidString,
      "transform": matrix(s.transform),
      "dimensions": vector(s.dimensions),
      "confidence": String(describing: s.confidence),
      "polygon": s.polygonCorners.map(vector),
      "parentId": orNull(s.parentIdentifier?.uuidString),
    ]
    switch s.category {
    case .wall:
      d["category"] = "wall"
    case .door(let isOpen):
      d["category"] = "door"
      d["isOpen"] = isOpen
    case .window:
      d["category"] = "window"
    case .opening:
      d["category"] = "opening"
    case .floor:
      d["category"] = "floor"
    @unknown default:
      d["category"] = "unknown"
    }
    return d
  }

  static func object(_ o: CapturedRoom.Object) -> [String: Any] {
    [
      "id": o.identifier.uuidString,
      "category": String(describing: o.category),
      "transform": matrix(o.transform),
      "dimensions": vector(o.dimensions),
      "confidence": String(describing: o.confidence),
    ]
  }

  static func section(_ s: CapturedRoom.Section) -> [String: Any] {
    [
      "label": String(describing: s.label),
      "center": vector(s.center),
    ]
  }

  static func room(_ r: CapturedRoom) -> [String: Any] {
    [
      "id": UUID().uuidString,
      "walls": r.walls.map(surface),
      "doors": r.doors.map(surface),
      "windows": r.windows.map(surface),
      "openings": r.openings.map(surface),
      "floors": r.floors.map(surface),
      "objects": r.objects.map(object),
      "sections": r.sections.map(section),
    ]
  }

  static func structure(_ s: CapturedStructure) -> [String: Any] {
    [
      "id": "structure",
      "walls": s.walls.map(surface),
      "doors": s.doors.map(surface),
      "windows": s.windows.map(surface),
      "openings": s.openings.map(surface),
      "floors": s.floors.map(surface),
      "objects": s.objects.map(object),
      "sections": s.sections.map(section),
    ]
  }
}
