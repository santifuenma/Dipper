import Foundation

// Respuestas de la API (ver README › API). Importes en céntimos, fechas en milisegundos.

public struct Card: Codable, Equatable, Identifiable, Sendable {
    public let id: Int
    public let name: String
    public let last4: String?
    public let walletName: String?
    public let color: String
    // Solo en /api/month:
    public let spentCents: Int?
    public let percentOfTotal: Int?
    public let byCategory: [CategoryShare]?

    public struct CategoryShare: Codable, Equatable, Sendable { public let categoryId: Int; public let spentCents: Int }

    public init(id: Int, name: String, last4: String?, walletName: String?, color: String,
                spentCents: Int? = nil, percentOfTotal: Int? = nil, byCategory: [CategoryShare]? = nil) {
        self.id = id; self.name = name; self.last4 = last4; self.walletName = walletName; self.color = color
        self.spentCents = spentCents; self.percentOfTotal = percentOfTotal; self.byCategory = byCategory
    }
}

public struct Category: Codable, Equatable, Identifiable, Sendable {
    public let id: Int
    public let icon: String
    public let name: String
    public let color: String
    public let budgetCents: Int
    public let charges: Int?
    // Solo en /api/month:
    public let spentCents: Int?
    public let leftCents: Int?
    public let perDayCents: Int?
    public let byCard: [CardShare]?

    public struct CardShare: Codable, Equatable, Sendable { public let cardId: Int; public let spentCents: Int }
}

public struct Charge: Codable, Equatable, Identifiable, Sendable {
    public let id: Int
    public let amountCents: Int
    public let merchant: String
    public let merchantRaw: String?
    public let cardId: Int?
    public let walletCard: String?
    public let categoryId: Int?
    public let status: String
    public let source: String
    public let occurredAt: Double
    public let createdAt: Double
    public let concept: String?

    public var isPending: Bool { status == "pending" }
    public var isApplePay: Bool { source == "applepay" }
}

public struct MonthResponse: Codable, Equatable, Sendable {
    public let month: String
    public let current: String
    public let latest: String
    public let charges: [Charge]
    public let chargesTotalCents: Int
    public let monthlyBudgetCents: Int
    public let pendingCount: Int
    public let totalCents: Int
    public let leftCents: Int
    public let daysLeft: Int
    public let cards: [Card]
    public let categories: [Category]

    public var isCurrent: Bool { month == current }
    public func card(_ id: Int?) -> Card? { cards.first { $0.id == id } }
    public func category(_ id: Int?) -> Category? { categories.first { $0.id == id } }
}

public struct HistoryResponse: Codable, Equatable, Sendable {
    public let charges: [Charge]
    public let cards: [Card]
    public let categories: [Category]
}

public struct ChargeDetailResponse: Codable, Equatable, Sendable {
    public let charge: Charge
    public let card: Card?
    public let cards: [Card]
    public let categories: [Category]
    /// "Tus comercios": los nombres que ya usa, del más usado al menos.
    public let merchants: [MerchantChoice]?
}

// MARK: - Formato (como public/js/format.js, siempre en hora de Madrid)

public enum Format {
    public static let tz = TimeZone(identifier: "Europe/Madrid")!
    static var calendar: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = tz; c.locale = Locale(identifier: "es_ES"); return c }

    public static func thousands(_ n: Int) -> String {
        var s = String(n), out = ""
        while s.count > 3 { out = "." + s.suffix(3) + out; s = String(s.dropLast(3)) }
        return s + out
    }

    /// 123450 → "1.234,50 €"
    public static func euros(_ cents: Int) -> String {
        let abs = Swift.abs(cents)
        return (cents < 0 ? "-" : "") + thousands(abs / 100) + "," + String(format: "%02d", abs % 100) + " €"
    }

    /// 128450 → "1.285" (euros redondeados)
    public static func eurosInt(_ cents: Int) -> String {
        let r = Int((Double(Swift.abs(cents)) / 100).rounded())
        return (cents < 0 ? "-" : "") + thousands(r)
    }

    static func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

    public static func dayKey(_ ms: Double) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date(ms))
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }

    public static func monthKey(_ ms: Double) -> String { String(dayKey(ms).prefix(7)) }

    public static func time(_ ms: Double) -> String {
        let c = calendar.dateComponents([.hour, .minute], from: date(ms))
        return String(format: "%02d:%02d", c.hour!, c.minute!)
    }

    static let weekdays = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"]
    static let shortMonths = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"]

    /// "hoy", "ayer" o "lun 12 oct"
    public static func dayLabel(_ ms: Double, now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        let d = dayKey(ms)
        if d == dayKey(now) { return "hoy" }
        if d == dayKey(now - 86_400_000) { return "ayer" }
        let c = calendar.dateComponents([.weekday, .day, .month], from: date(ms))
        return "\(weekdays[c.weekday! - 1]) \(c.day!) \(shortMonths[c.month! - 1])"
    }

    /// "Hoy" / "Ayer" / "Lun 12 oct" (cabeceras de grupo)
    public static func dayTitle(_ ms: Double, now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        let l = dayLabel(ms, now: now)
        return l.prefix(1).uppercased() + l.dropFirst()
    }

    /// "Hoy", "Ayer" o "12 nov 2026"
    public static func dayFull(_ ms: Double, now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        let l = dayLabel(ms, now: now)
        if l == "hoy" || l == "ayer" { return l.prefix(1).uppercased() + l.dropFirst() }
        let c = calendar.dateComponents([.year, .day, .month], from: date(ms))
        return "\(c.day!) \(shortMonths[c.month! - 1]) \(c.year!)"
    }

    /// "hoy · 18:42"
    public static func when(_ ms: Double, now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        dayLabel(ms, now: now) + " · " + time(ms)
    }

    static let months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

    /// "2026-10" → "octubre" (o "octubre 2025" si no es este año)
    public static func monthLabel(_ m: String, now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        let p = m.split(separator: "-").compactMap { Int($0) }
        let thisYear = Int(monthKey(now).prefix(4))!
        return months[p[1] - 1] + (p[0] == thisYear ? "" : " \(p[0])")
    }

    public static func shiftMonth(_ m: String, by delta: Int) -> String {
        let p = m.split(separator: "-").compactMap { Int($0) }
        let idx = p[0] * 12 + (p[1] - 1) + delta
        return String(format: "%04d-%02d", idx / 12, idx % 12 + 1)
    }

    /// Agrupa pagos por día (en el orden recibido), con el título del grupo.
    public static func groupByDay(_ charges: [Charge], key: (Charge) -> Double = { $0.occurredAt },
                                  now: Double = Date().timeIntervalSince1970 * 1000) -> [(title: String, charges: [Charge])] {
        var out: [(String, String, [Charge])] = []
        for c in charges {
            let k = dayKey(key(c))
            if let i = out.firstIndex(where: { $0.0 == k }) { out[i].2.append(c) }
            else { out.append((k, dayTitle(key(c), now: now), [c])) }
        }
        return out.map { (title: $0.1, charges: $0.2) }
    }
}
