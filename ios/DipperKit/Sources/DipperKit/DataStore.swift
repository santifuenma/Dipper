import Foundation
import Observation

/// Datos de pantalla con la idea de la PWA (`swr()`): enseñar al instante lo último que se sabe y
/// actualizar por detrás. Un cambio (POST) vacía lo guardado, así que nunca se ve algo anterior a tu cambio.
@MainActor @Observable
public final class DataStore {
    public private(set) var months: [String: MonthResponse] = [:]
    public private(set) var history: HistoryResponse?
    public private(set) var generation = 0

    private let api: APIClient
    private let defaults: UserDefaults
    private static let coldKey = "dipper_cold"

    public init(api: APIClient, defaults: UserDefaults = .standard) {
        self.api = api
        self.defaults = defaults
        if let data = defaults.data(forKey: Self.coldKey), let m = try? JSONDecoder().decode(MonthResponse.self, from: data) {
            months[Self.key(m.month, nil, nil)] = m   // arranque en frío: el Inicio del último mes visto
        }
    }

    static func key(_ month: String?, _ card: Int?, _ category: Int?) -> String {
        "\(month ?? "")|\(card ?? 0)|\(category ?? 0)"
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
        let m: MonthResponse = try await api.get(path)
        if gen == generation {
            months[Self.key(month, card, category)] = m
            months[Self.key(m.month, card, category)] = m
            if card == nil, category == nil, let data = try? JSONEncoder().encode(m) { defaults.set(data, forKey: Self.coldKey) }
        }
        return m
    }

    @discardableResult
    public func loadHistory() async throws -> HistoryResponse {
        let gen = generation
        let h: HistoryResponse = try await api.get("/history")
        if gen == generation { history = h }
        return h
    }

    public func loadCharge(_ id: Int) async throws -> ChargeDetailResponse { try await api.get("/charges/\(id)") }

    /// Tras cualquier cambio: vaciar lo guardado (la siguiente consulta vuelve a pedirlo todo).
    public func invalidate() {
        generation += 1
        months = [:]
        history = nil
    }

    /// Al salir de la cuenta no debe quedar nada de ella en el dispositivo.
    public func forget() {
        invalidate()
        defaults.removeObject(forKey: Self.coldKey)
    }
}
