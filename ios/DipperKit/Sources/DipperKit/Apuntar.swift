import Foundation

// Apuntar y corregir gastos: las mismas reglas que public/js/views/nuevo-gasto.js y sharedSheet() (components.js).

/// Lo que se manda al apuntar un gasto. `clientKey` es suya para siempre: reenviarlo no lo apunta dos veces.
public struct NewExpense: Codable, Equatable, Sendable {
    public var amountCents: Int
    public var sharedCents: Int
    public var merchant: String
    public var concept: String
    public var categoryId: Int
    public var cardId: Int?
    public var date: Double
    public var repeats: Bool
    public var endMonth: String?
    public var clientKey: String

    enum CodingKeys: String, CodingKey {
        case amountCents, sharedCents, merchant, concept, categoryId, cardId, date, endMonth, clientKey
        case repeats = "repeat"
    }

    public init(amountCents: Int, sharedCents: Int = 0, merchant: String = "", concept: String, categoryId: Int, cardId: Int?,
                date: Double, repeats: Bool = false, endMonth: String? = nil, clientKey: String = UUID().uuidString) {
        self.amountCents = amountCents; self.sharedCents = sharedCents; self.merchant = merchant; self.concept = concept
        self.categoryId = categoryId; self.cardId = cardId; self.date = date.rounded(); self.repeats = repeats
        self.endMonth = endMonth; self.clientKey = clientKey
    }
}

/// Lo que necesita Nuevo gasto (`GET /charges/new`). Se guarda en el iPhone para poder apuntar sin conexión.
public struct ExpenseForm: Codable, Equatable, Sendable {
    public let categories: [Category]
    public let cards: [Card]
    public let merchants: [MerchantChoice]
    /// La tarjeta del último gasto a mano.
    public let cardId: Int?
}

public struct CreatedExpense: Decodable, Sendable {
    public let id: Int
    /// Ya estaba apuntado: había llegado sin que lo supiéramos.
    public let already: Bool?
}

public enum Reparto {
    /// Lo que te devuelven al pagar `paid` entre `parts`, a partes iguales.
    public static func back(_ paid: Int, parts: Int) -> Int { paid - Int((Double(paid) / Double(parts)).rounded()) }
}

/// El importe de un gasto nuevo: lo escrito, si es una devolución y cuánto devuelven los demás.
public struct ExpenseAmount: Equatable, Sendable {
    public static let max = 100_000_000   // 1.000.000 €, como en el servidor

    public var input = AmountInput() { didSet { settle() } }
    public var refund = false { didSet { settle() } }
    public private(set) var shared = 0
    /// Entre cuántos se ha repartido; nil si lo que devuelven se ha escrito a mano.
    public private(set) var parts: Int?

    public init(text: String = "") { input = AmountInput(text: text) }

    /// Uno ya apuntado, otra vez en el teclado.
    public init(amountCents: Int, sharedCents: Int) {
        input = AmountInput(text: AmountInput.typed(cents: amountCents + sharedCents))
        refund = amountCents < 0
        shared = sharedCents
    }

    public var paid: Int { input.cents }
    /// Lo que cuenta es tu parte: lo pagado menos lo que ponen los demás.
    public var cents: Int { paid * (refund ? -1 : 1) - shared }
    public var valid: Bool { paid > 0 && paid <= Self.max }

    public mutating func share(_ cents: Int, parts: Int?) {
        shared = cents
        self.parts = parts
    }

    /// Si cambia el importe se rehace el reparto; si lo de los demás ya no cabe, se quita.
    private mutating func settle() {
        if let parts { shared = Reparto.back(paid, parts: parts) }
        if refund || shared >= paid { shared = 0; parts = nil }
    }

    /// La cifra grande. Con una cuenta a medias, lo que va dando.
    public var shown: String {
        let value = input.isSum && paid < 0 ? "−" + Cuentas.grouped(AmountInput.typed(cents: paid)) : input.display
        return (refund && paid > 0 ? "−" : "") + value
    }
    /// Las cifras largas, más pequeñas.
    public var scale: Double {
        let n = shown.count
        return n <= 5 ? 1 : n <= 6 ? 0.86 : n <= 8 ? 0.66 : n <= 10 ? 0.53 : 0.4
    }

    /// Lo que dice el botón del primer paso.
    public var next: String {
        if paid > Self.max { return "Es demasiado dinero" }
        if valid { return "Elegir categoría" }
        return input.isSum && !(input.text.last.map(Cuentas.signs.contains) ?? false) ? "La cuenta tiene que dar más de 0 €" : "Escribe el importe"
    }
}

public extension Category {
    /// Cómo quedaría con un gasto más.
    struct Ending: Equatable, Sendable { public let what: String, over: Bool, cents: Int, level: Double }

    func ending(adding cents: Int) -> Ending {
        let total = spent + cents
        guard hasBudget else { return Ending(what: "habrás gastado", over: false, cents: total, level: 0) }
        let left = Format.leftShown(budgetCents, total)
        return Ending(what: left < 0 ? "te pasarás" : left == 100 ? "te quedará" : "te quedarán", over: left < 0, cents: abs(left),
                      level: Swift.max(0, min(1, Double(total) / Double(budgetCents))))
    }

    /// Una palabra tan larga que no cabe en su recuadro ("Suscripciones"): va más pequeña para que no se parta.
    var hasLongWord: Bool { name.split(separator: " ").contains { $0.count > 11 } }
}

public extension MonthResponse {
    /// Cómo queda la categoría tras apuntar algo en ella; nil si no tiene presupuesto.
    func afterSaving(_ categoryId: Int) -> String? {
        guard let c = category(categoryId), c.hasBudget else { return nil }
        if c.left >= 0 { return "\(c.left == 100 ? "queda" : "quedan") \(Format.eurosInt(c.left)) €" }
        return "te has pasado \(Format.eurosInt(-c.left)) €" + ((plan?.cutCents ?? 0) > 0 ? " · recorta \(Format.eurosInt(plan!.cutCents)) €" : "")
    }
}

public extension [MerchantChoice] {
    private static func fold(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_ES")).trimmingCharacters(in: .whitespaces)
    }
    /// Los que contienen el texto, sin mirar tildes ni mayúsculas. `exact`: también el que se llama justo así.
    func matching(_ text: String, exact: Bool = true) -> [MerchantChoice] {
        let t = Self.fold(text)
        return t.isEmpty ? [] : filter { let n = Self.fold($0.name); return n.contains(t) && (exact || n != t) }
    }
    static func same(_ a: String, _ b: String) -> Bool { fold(a) == fold(b) }
}

public extension Format {
    /// El mediodía de ese día, en hora de Madrid.
    static func noon(_ ms: Double) -> Double {
        let c = calendar.dateComponents([.year, .month, .day], from: date(ms))
        return (calendar.date(from: DateComponents(year: c.year, month: c.month, day: c.day, hour: 12)) ?? date(ms)).timeIntervalSince1970 * 1000
    }
    /// "Hoy", "Ayer" o "12 oct", para una ficha estrecha.
    static func dayShort(_ ms: Double, now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        let p = dayTitle(ms, now: now).split(separator: " ")
        return p.count > 1 ? p.dropFirst().joined(separator: " ") : String(p[0])
    }
    /// El día `day` de ese mes, o el último si no llega: "28 de febrero".
    static func dayOfMonth(_ day: Int, _ month: String) -> String {
        let p = month.split(separator: "-").compactMap { Int($0) }
        let first = calendar.date(from: DateComponents(year: p[0], month: p[1], day: 1, hour: 12))!
        return "\(min(day, calendar.range(of: .day, in: .month, for: first)!.count)) de \(monthName(month))"
    }
    /// Cuántos meses hay de uno a otro, contando los dos.
    static func monthCount(from a: String, to b: String) -> Int {
        func n(_ m: String) -> Int { (Int(m.prefix(4)) ?? 0) * 12 + (Int(m.suffix(2)) ?? 0) }
        return n(b) - n(a) + 1
    }
}
