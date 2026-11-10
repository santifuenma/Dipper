import Foundation

// Escrituras (Fase 3). Cada una vacía lo guardado al terminar: nunca se enseña algo anterior a tu propio cambio.

/// JSON mínimo para cuerpos con campos opcionales (hay que poder mandar `null`, p. ej. tarjeta = Efectivo).
public enum JSONValue: Encodable, Equatable, Sendable {
    case string(String), int(Int), double(Double), bool(Bool), null, array([JSONValue]), object([String: JSONValue])

    public func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .string(let v): try c.encode(v)
        case .int(let v): try c.encode(v)
        case .double(let v): try c.encode(v)
        case .bool(let v): try c.encode(v)
        case .null: try c.encodeNil()
        case .array(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        }
    }
}

public struct ChargePatch: Sendable {
    public var categoryId: Int?
    public var cardId: Int??            // .some(nil) = sin tarjeta (Efectivo)
    public var merchant: String?
    public var concept: String?
    public var amountCents: Int?
    public var dateMs: Double?
    public init(categoryId: Int? = nil, cardId: Int?? = nil, merchant: String? = nil, concept: String? = nil, amountCents: Int? = nil, dateMs: Double? = nil) {
        self.categoryId = categoryId; self.cardId = cardId; self.merchant = merchant
        self.concept = concept; self.amountCents = amountCents; self.dateMs = dateMs
    }

    public var isEmpty: Bool { body.isEmpty }

    var body: [String: JSONValue] {
        var b: [String: JSONValue] = [:]
        if let categoryId { b["categoryId"] = .int(categoryId) }
        if let cardId { b["cardId"] = cardId.map { .int($0) } ?? .null }
        if let merchant { b["merchant"] = .string(merchant) }
        if let concept { b["concept"] = .string(concept) }
        if let amountCents { b["amountCents"] = .int(amountCents) }
        if let dateMs { b["date"] = .double(dateMs.rounded()) }
        return b
    }
}

public struct CardsResponse: Decodable, Sendable { public let cards: [Card]; public let walletNames: [String]? }
public struct CardResponse: Decodable, Sendable { public let card: Card }
public struct CategoryResponse: Decodable, Sendable { public let category: Category }
public struct CategoriesResponse: Decodable, Sendable { public let categories: [Category] }
struct CreatedResponse: Decodable { let id: Int }

public enum Choices {
    public static let categoryIcons = ["sup", "com", "tra", "oci", "rop", "sus"]
    public static let categoryColors = ["#CDF56B", "#FFC2A1", "#A9D8FF", "#FFA8D2", "#CDB6FF", "#98EBC6"]
    public static let cardColors = CardStyle.all.map(\.bg)
}

public extension DataStore {
    /// Pago: cambiar categoría, tarjeta, importe, concepto, fecha o nombre del comercio.
    func updateCharge(_ id: Int, _ patch: ChargePatch) async throws {
        let body = patch.body
        guard !body.isEmpty else { return }
        _ = try await api.post("/charges/\(id)", body: body, as: OK.self)
        invalidate()
    }

    @discardableResult
    func createCharge(amountCents: Int, merchant: String, concept: String, categoryId: Int, cardId: Int?, dateMs: Double?) async throws -> Int {
        var b: [String: JSONValue] = ["amountCents": .int(amountCents), "merchant": .string(merchant), "categoryId": .int(categoryId), "concept": .string(concept)]
        if let cardId { b["cardId"] = .int(cardId) }
        if let dateMs { b["date"] = .double(dateMs.rounded()) }
        let r: CreatedResponse = try await api.post("/charges", body: b)
        invalidate()
        return r.id
    }

    func deleteCharge(_ id: Int) async throws {
        _ = try await api.post("/charges/\(id)/delete", body: [String: JSONValue](), as: OK.self)
        invalidate()
    }

    func loadCards() async throws -> CardsResponse { try await api.get("/cards") }
    func loadCategories() async throws -> [Category] { try await api.get("/categories", as: CategoriesResponse.self).categories }

    func saveCard(id: Int?, name: String, last4: String, walletName: String, color: String) async throws {
        let b: [String: JSONValue] = ["name": .string(name), "last4": .string(last4), "walletName": .string(walletName), "color": .string(color)]
        _ = try await api.post(id.map { "/cards/\($0)" } ?? "/cards", body: b, as: CardResponse.self)
        invalidate()
    }

    func deleteCard(_ id: Int) async throws {
        _ = try await api.post("/cards/\(id)/delete", body: [String: JSONValue](), as: OK.self)
        invalidate()
    }

    func saveCategory(id: Int?, name: String, icon: String, color: String) async throws {
        let b: [String: JSONValue] = ["name": .string(name), "icon": .string(icon), "color": .string(color)]
        _ = try await api.post(id.map { "/categories/\($0)" } ?? "/categories", body: b, as: CategoryResponse.self)
        invalidate()
    }

    func deleteCategory(_ id: Int) async throws {
        _ = try await api.post("/categories/\(id)/delete", body: [String: JSONValue](), as: OK.self)
        invalidate()
    }

    /// Guarda el orden entero (todos los ids, en orden).
    func reorderCategories(_ ids: [Int]) async throws {
        _ = try await api.post("/categories/order", body: ["ids": JSONValue.array(ids.map { .int($0) })], as: OK.self)
        invalidate()
    }

    func saveBudget(monthlyCents: Int, perCategory: [(id: Int, cents: Int)]) async throws {
        let cats = perCategory.map { JSONValue.object(["id": .int($0.id), "budgetCents": .int($0.cents)]) }
        _ = try await api.post("/budget", body: ["monthlyBudgetCents": JSONValue.int(monthlyCents), "categories": .array(cats)], as: OK.self)
        invalidate()
    }
}

/// Importe que se escribe con el teclado numérico (coma y hasta 2 decimales, máximo 6 cifras enteras).
public struct AmountInput: Equatable, Sendable {
    public private(set) var text = ""
    public var allowsDecimals = true
    public init(text: String = "", allowsDecimals: Bool = true) { self.text = text; self.allowsDecimals = allowsDecimals }

    public enum Key: Equatable, Sendable { case digit(Int), comma, delete }

    public mutating func press(_ key: Key) {
        switch key {
        case .delete: if !text.isEmpty { text.removeLast() }
        case .comma:
            guard allowsDecimals, !text.contains(",") else { return }
            text += text.isEmpty ? "0," : ","
        case .digit(let d):
            let parts = text.split(separator: ",", omittingEmptySubsequences: false)
            if text.contains(",") { guard parts.count == 2, parts[1].count < 2 else { return } }
            else {
                guard (parts.first?.count ?? 0) < 6 else { return }
                if text == "0" { text = "" }
            }
            text += String(d)
        }
    }

    /// Texto inicial para editar un importe existente: 1250 → "12,5", 1200 → "12".
    public static func initialText(cents: Int) -> String {
        let c = abs(cents)
        if c % 100 == 0 { return String(c / 100) }
        var dec = String(format: "%02d", c % 100)
        if dec.hasSuffix("0") { dec.removeLast() }
        return "\(c / 100),\(dec)"
    }

    /// Céntimos (0 si está vacío).
    public var cents: Int {
        let parts = text.split(separator: ",", omittingEmptySubsequences: false)
        let euros = Int(parts.first ?? "") ?? 0
        let dec = parts.count > 1 ? String(parts[1]).padding(toLength: 2, withPad: "0", startingAt: 0) : "00"
        return euros * 100 + (Int(dec) ?? 0)
    }

    /// Texto para enseñar: "12,5" → "12,5"; con miles "1234" → "1.234".
    public var display: String {
        if text.isEmpty { return "0" }
        let parts = text.split(separator: ",", omittingEmptySubsequences: false)
        let whole = Format.thousands(Int(parts[0]) ?? 0)
        return parts.count > 1 ? whole + "," + parts[1] : whole
    }
}
