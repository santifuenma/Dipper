import Foundation

// Por revisar: pagos de Apple Pay que esperan categoría (y a veces tarjeta). Ver docs/flujos.md › Por revisar.

public struct PendingItem: Codable, Equatable, Identifiable, Sendable {
    public let id: Int
    /// Lo que se pagó; 0 si el importe no se pudo leer.
    public var amountCents: Int
    /// Lo que te devuelven.
    public let sharedCents: Int?
    /// Cómo llegó el importe, si hay que escribirlo en euros.
    public var amountRaw: String?
    public let merchantRaw: String
    public let merchant: String
    public let occurredAt: Double
    public var card: PendingCard?
    public var walletCard: String?
    public let suggestedCategoryId: Int?
    /// Varias tarjetas se llaman igual en Wallet: hay que elegir con cuál se pagó.
    public var cardCheck: Bool
    /// La tarjeta adivinada (la última usada en ese comercio), si la hay.
    public var cardId: Int?
    public var cardOptions: [PendingCard]

    /// El nombre de Wallet que llegó no coincide con ninguna tarjeta guardada.
    public var isNewCard: Bool { card == nil && !cardCheck && !(walletCard ?? "").isEmpty }
}

public struct PendingCard: Codable, Equatable, Sendable, Identifiable {
    public let id: Int?
    public let name: String
    public let last4: String?
    public let color: String
}

public struct MerchantChoice: Codable, Equatable, Sendable { public let name: String; public let categoryId: Int? }

public struct PendingResponse: Codable, Equatable, Sendable {
    public let items: [PendingItem]
    public let categories: [Category]
    public let merchants: [MerchantChoice]
}

public struct ConfirmResponse: Decodable, Sendable { public let appliedIds: [Int] }

public extension DataStore {
    func loadPending() async throws -> PendingResponse { try await get("/pending") }

    /// Confirma la categoría de un pago. Con `remember`, el comercio se recuerda y los demás pagos
    /// pendientes del mismo comercio se colocan solos: la respuesta dice cuáles (`appliedIds`).
    /// `name` solo se manda si se editó el nombre del comercio.
    func confirmPending(_ id: Int, categoryId: Int, remember: Bool, sharedCents: Int = 0, name: String?, cardId: Int?) async throws -> [Int] {
        var b: [String: JSONValue] = ["categoryId": .int(categoryId), "remember": .bool(remember), "sharedCents": .int(sharedCents)]
        if let name { b["name"] = .string(name) }
        if let cardId { b["cardId"] = .int(cardId) }
        let r: ConfirmResponse = try await post("/pending/\(id)/confirm", body: b)
        invalidate()
        return r.appliedIds
    }

    /// Devuelve a pendientes el pago y los que se colocaron con él; si se había recordado, se olvida la regla.
    func undoPending(_ id: Int, forgetRule: Bool, appliedIds: [Int]) async throws {
        let b: [String: JSONValue] = ["forgetRule": .bool(forgetRule), "appliedIds": .array(appliedIds.map { .int($0) })]
        _ = try await post("/pending/\(id)/undo", body: b, as: OK.self)
        invalidate()
    }
}

public struct PendingCount: Decodable, Sendable { public let count: Int }

public extension APIClient {
    /// Cuántos pagos esperan categoría (para el número del icono y el aviso local).
    func pendingCount() async throws -> Int { try await get("/pending/count", as: PendingCount.self).count }
}
