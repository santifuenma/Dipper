import Foundation
import Observation

/// Datos de pantalla con la idea de la PWA (`swr()`): enseñar al instante lo último que se sabe y
/// actualizar por detrás. Un cambio (POST) vacía lo guardado, así que nunca se ve algo anterior a tu cambio.
@MainActor @Observable
public final class DataStore {
    public private(set) var months: [String: MonthResponse] = [:]
    public private(set) var generation = 0
    /// La última consulta no llegó al servidor: lo que se ve es lo guardado.
    public private(set) var offline = false
    /// De cuándo es lo último que llegó del mes en marcha.
    public private(set) var dataAt: Date?

    let api: APIClient
    private let defaults: UserDefaults
    private static let coldKey = "dipper_cold"
    private static let coldAtKey = "dipper_cold_at"

    public init(api: APIClient, defaults: UserDefaults = .standard) {
        self.api = api
        self.defaults = defaults
        if let data = defaults.data(forKey: Self.coldKey), let m = try? JSONDecoder().decode(MonthResponse.self, from: data) {
            // Arranque en frío: el Inicio, tal y como se vio la última vez.
            months[Self.key(m.month, nil, nil)] = m
            months[Self.key(nil, nil, nil)] = m
            dataAt = defaults.object(forKey: Self.coldAtKey) as? Date
        }
    }

    static func key(_ month: String?, _ card: Int?, _ category: Int?) -> String {
        // 0 es un filtro más: los que no tienen tarjeta o categoría.
        "\(month ?? "")|\(card.map(String.init) ?? "")|\(category.map(String.init) ?? "")"
    }

    /// Lo último que se sabe de ese mes (y filtro), o nil.
    public func cached(month: String? = nil, card: Int? = nil, category: Int? = nil) -> MonthResponse? {
        months[Self.key(month, card, category)]
    }

    /// Pide el mes (el actual si es nil) y lo guarda. Lanza si falla; quien llama decide si avisar.
    @discardableResult
    public func loadMonth(_ month: String? = nil, card: Int? = nil, category: Int? = nil) async throws -> MonthResponse {
        let gen = generation
        var path = "/month"
        var q: [String] = []
        if let month { q.append("month=\(month)") }
        if let card { q.append("tarjeta=\(card)") }
        if let category { q.append("categoria=\(category)") }
        if !q.isEmpty { path += "?" + q.joined(separator: "&") }
        let m: MonthResponse = try await get(path)
        if gen == generation {
            months[Self.key(month, card, category)] = m
            months[Self.key(m.month, card, category)] = m
            if card == nil, category == nil, m.isCurrent, let data = try? JSONEncoder().encode(m) {
                let now = Date()
                dataAt = now
                defaults.set(data, forKey: Self.coldKey)
                defaults.set(now, forKey: Self.coldAtKey)
            }
        }
        return m
    }

    /// Busca en los pagos de todos los meses (comercio, concepto, categoría, tarjeta o importe).
    public func search(_ text: String) async throws -> SearchResponse {
        // Solo letras y números sin escapar: "&", "+" o "%" cambiarían la consulta.
        try await get("/search?q=" + (text.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""))
    }

    public func loadApplePayStatus() async throws -> ApplePayStatus { try await api.get("/applepay/status") }

    /// Apunta si hay conexión o no.
    private func get<T: Decodable>(_ path: String) async throws -> T {
        do {
            let r: T = try await api.get(path)
            if offline { offline = false }
            return r
        } catch {
            // Una consulta cancelada (se ha pasado a otra pantalla) no es falta de conexión.
            let lost = (error as? APIError)?.status == nil && !Task.isCancelled
            if !Task.isCancelled, offline != lost { offline = lost }
            throw error
        }
    }

    /// Volver a pedir lo que se está viendo, sin borrarlo mientras llega (al volver a la app).
    public func refresh() { generation += 1 }

    public func loadCharge(_ id: Int) async throws -> ChargeDetailResponse { try await api.get("/charges/\(id)") }

    /// Tras cualquier cambio: vaciar lo guardado (la siguiente consulta vuelve a pedirlo todo).
    public func invalidate() {
        generation += 1
        months = [:]
    }

    /// Al salir de la cuenta no debe quedar nada de ella en el dispositivo.
    public func forget() {
        invalidate()
        defaults.removeObject(forKey: Self.coldKey)
        defaults.removeObject(forKey: Self.coldAtKey)
        dataAt = nil
    }
}
