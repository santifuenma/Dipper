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
    public var sharedCents: Int?
    /// "No, son distintos": deja de avisar de que parece repetido.
    public var notRepeated = false
    /// Al deshacer un cambio de categoría que no había movido el comercio recordado, se deja como está.
    public var keepRule = false
    public init(categoryId: Int? = nil, cardId: Int?? = nil, merchant: String? = nil, concept: String? = nil, amountCents: Int? = nil, dateMs: Double? = nil,
                sharedCents: Int? = nil, notRepeated: Bool = false, keepRule: Bool = false) {
        self.categoryId = categoryId; self.cardId = cardId; self.merchant = merchant
        self.concept = concept; self.amountCents = amountCents; self.dateMs = dateMs
        self.sharedCents = sharedCents; self.notRepeated = notRepeated; self.keepRule = keepRule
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
        if let sharedCents { b["sharedCents"] = .int(sharedCents) }
        if notRepeated { b["notRepeated"] = .bool(true) }
        if keepRule { b["keepRule"] = .bool(true) }
        return b
    }
}

public struct CardsResponse: Decodable, Sendable { public let cards: [Card]; public let walletNames: [String]? }
public struct CardResponse: Decodable, Sendable { public let card: Card }
public struct CategoryResponse: Decodable, Sendable { public let category: Category }
public struct CategoriesResponse: Decodable, Sendable { public let categories: [Category] }
struct UpdatedResponse: Decodable { let ruleMoved: Bool? }
struct Suggestion: Decodable { let categoryId: Int? }

public enum Choices {
    public static let categoryIcons = ["sup", "com", "tra", "oci", "rop", "sus"]
    /// Hoja "Nueva categoría": todos los iconos, empezando elegido el séptimo (los seis primeros son los de las categorías de partida).
    public static let allIcons = CategoryIcon.keys
    public static let categoryColors = ["#CDF56B", "#FFC2A1", "#A9D8FF", "#FFA8D2", "#CDB6FF", "#98EBC6"]
    public static let cardColors = CardStyle.all.map(\.bg)
}

public extension DataStore {
    /// Pago: cambiar categoría, tarjeta, importe, concepto, fecha o nombre del comercio. Dice si el comercio recordado cambió también de categoría.
    @discardableResult
    func updateCharge(_ id: Int, _ patch: ChargePatch) async throws -> Bool {
        let body = patch.body
        guard !body.isEmpty else { return false }
        let r: UpdatedResponse = try await post("/charges/\(id)", body: body)
        invalidate()
        return r.ruleMoved ?? false
    }

    /// Apunta un gasto. Con mala cobertura no se queda esperando: a los 10 s se da por perdida la conexión (y se guarda en la cola).
    @discardableResult
    func createCharge(_ expense: NewExpense) async throws -> CreatedExpense {
        let r: CreatedExpense = try await post("/charges", body: expense, timeout: 10)
        invalidate()
        return r
    }

    /// `undo`: recién apuntado. Si era de cada mes, se va también el gasto fijo que se creó con él.
    func deleteCharge(_ id: Int, undo: Bool = false) async throws {
        _ = try await post("/charges/\(id)/delete", body: undo ? ["undo": JSONValue.bool(true)] : [:], as: OK.self)
        invalidate()
    }

    /// Deshace un borrado (el servidor lo guarda 30 días).
    func restoreCharge(_ id: Int) async throws {
        _ = try await post("/charges/\(id)/restore", body: [String: JSONValue](), as: OK.self)
        invalidate()
    }

    /// La categoría que le toca a un comercio que se escribe a mano, entre las que se usan ese mes.
    func suggestCategory(merchant: String, month: String) async throws -> Int? {
        let name = merchant.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        return try await get("/suggest?mes=\(month)&comercio=\(name)", as: Suggestion.self).categoryId
    }

    func loadCards() async throws -> CardsResponse { try await get("/cards") }
    func loadCategories() async throws -> [Category] { try await get("/categories", as: CategoriesResponse.self).categories }

    func saveCard(id: Int?, name: String, last4: String, walletName: String, color: String) async throws {
        let b: [String: JSONValue] = ["name": .string(name), "last4": .string(last4), "walletName": .string(walletName), "color": .string(color)]
        _ = try await post(id.map { "/cards/\($0)" } ?? "/cards", body: b, as: CardResponse.self)
        invalidate()
    }

    func deleteCard(_ id: Int) async throws {
        _ = try await post("/cards/\(id)/delete", body: [String: JSONValue](), as: OK.self)
        invalidate()
    }

    @discardableResult
    func saveCategory(id: Int?, name: String, icon: String, color: String) async throws -> Category {
        let b: [String: JSONValue] = ["name": .string(name), "icon": .string(icon), "color": .string(color)]
        let r = try await post(id.map { "/categories/\($0)" } ?? "/categories", body: b, as: CategoryResponse.self)
        invalidate()
        return r.category
    }

    func deleteCategory(_ id: Int) async throws {
        _ = try await post("/categories/\(id)/delete", body: [String: JSONValue](), as: OK.self)
        invalidate()
    }

    /// Guarda el orden entero (todos los ids, en orden).
    func reorderCategories(_ ids: [Int]) async throws {
        _ = try await post("/categories/order", body: ["ids": JSONValue.array(ids.map { .int($0) })], as: OK.self)
        invalidate()
    }

    func saveBudget(monthlyCents: Int, perCategory: [(id: Int, cents: Int)]) async throws {
        let cats = perCategory.map { JSONValue.object(["id": .int($0.id), "budgetCents": .int($0.cents)]) }
        _ = try await post("/budget", body: ["monthlyBudgetCents": JSONValue.int(monthlyCents), "categories": .array(cats)], as: OK.self)
        invalidate()
    }
}

/// Importe que se escribe con el teclado: coma, hasta 2 decimales, máximo 6 cifras enteras y, si se quiere, cuentas ("27×2").
public struct AmountInput: Equatable, Sendable {
    public private(set) var text = ""
    public var allowsDecimals = true
    public init(text: String = "", allowsDecimals: Bool = true) { self.text = text; self.allowsDecimals = allowsDecimals }

    public enum Key: Hashable, Sendable { case digit(Int), comma, delete, sign(Character) }

    public mutating func press(_ key: Key) {
        switch key {
        case .delete: if !text.isEmpty { text.removeLast() }
        case .comma: if allowsDecimals { text = Cuentas.press(text, ",") }
        case .digit(let d): text = Cuentas.press(text, Character(String(d)))
        case .sign(let s): text = Cuentas.press(text, s)
        }
    }

    /// Un importe como se escribiría: 1250 → "12,50", 1200 → "12".
    public static func typed(cents: Int) -> String {
        let c = abs(cents)
        return c % 100 == 0 ? String(c / 100) : "\(c / 100)," + String(format: "%02d", c % 100)
    }

    public var isSum: Bool { Cuentas.isSum(text) }

    /// Céntimos (0 si está vacío). Con una cuenta, su resultado.
    public var cents: Int { Cuentas.cents(text) }

    /// La cifra grande: "1234" → "1.234". Con una cuenta a medias, lo que va dando.
    public var display: String {
        if text.isEmpty { return "0" }
        return Cuentas.grouped(isSum ? Self.typed(cents: max(0, cents)) : text)
    }

    /// La cuenta, para leerla encima de la cifra: "27 × 2". Vacía si no hay ninguna.
    public var sum: String { isSum ? Cuentas.shown(text) : "" }
}
