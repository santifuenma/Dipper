import Foundation

/// Un pago de Apple Pay tal como lo entrega Atajos. Se guarda con los textos originales y con su fecha fija:
/// el servidor calcula la huella con ellos, así que reenviar la cola nunca duplica un pago.
public struct QueuedPayment: Codable, Equatable, Sendable {
    public let importe: String
    public let comercio: String
    public let tarjeta: String
    public let fecha: String
}

public struct SentPayments: Decodable, Sendable { public let recibidos: Int?; public let nuevos: Int? }

/// Cola de pagos en el dispositivo: la acción de Atajos guarda primero y envía después, así que no se pierde
/// ningún pago aunque no haya conexión (equivale a la cola en iCloud de la PWA, pero dentro de la app).
public actor PaymentQueue {
    public enum Outcome: Equatable, Sendable {
        case sent(Int)          // enviados y borrados de la cola
        case kept(Int)          // siguen en la cola (sin conexión o sesión caducada)
        case dropped(Int)       // el servidor los rechazó por no ser válidos
    }

    private let defaults: UserDefaults
    private let key: String

    public init(defaults: UserDefaults = .standard, key: String = "dipper_payment_queue") {
        self.defaults = defaults; self.key = key
    }

    public var pending: [QueuedPayment] {
        defaults.data(forKey: key).flatMap { try? JSONDecoder().decode([QueuedPayment].self, from: $0) } ?? []
    }

    private func store(_ list: [QueuedPayment]) {
        if list.isEmpty { defaults.removeObject(forKey: key) }
        else if let d = try? JSONEncoder().encode(list) { defaults.set(d, forKey: key) }
    }

    static func iso(_ date: Date) -> String {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: date)
    }

    /// Guarda el pago (siempre con fecha: la de llegada si Atajos no la manda).
    @discardableResult
    public func enqueue(importe: String, comercio: String, tarjeta: String, fecha: String? = nil, now: Date = Date()) -> QueuedPayment {
        let p = QueuedPayment(importe: importe.trimmingCharacters(in: .whitespacesAndNewlines),
                              comercio: comercio.trimmingCharacters(in: .whitespacesAndNewlines),
                              tarjeta: tarjeta.trimmingCharacters(in: .whitespacesAndNewlines),
                              fecha: (fecha?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 } ?? Self.iso(now))
        store(pending + [p])
        return p
    }

    /// Envía lo que haya en la cola (máximo 200 por envío, como el servidor).
    @discardableResult
    public func flush(using api: APIClient) async -> Outcome {
        let batch = Array(pending.prefix(200))
        guard !batch.isEmpty else { return .sent(0) }
        let body = batch.map { ["importe": $0.importe, "comercio": $0.comercio, "tarjeta": $0.tarjeta, "fecha": $0.fecha] }
        do {
            _ = try await api.post("/pagos", body: body, as: SentPayments.self)
            store(Array(pending.dropFirst(batch.count)))
            return .sent(batch.count)
        } catch let e as APIError where e.status == 400 {
            store(Array(pending.dropFirst(batch.count)))      // sin importe válido: no se reintenta
            return .dropped(batch.count)
        } catch {
            return .kept(pending.count)                       // sin red, 401 o error del servidor: se reintenta luego
        }
    }
}
