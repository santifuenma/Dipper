import Foundation

// Lo que dicen Inicio, Historial, Ver tarjeta y Ver categoría con las cifras del servidor. Las mismas frases y reglas que
// public/js/views/inicio.js, ver-categoria.js, planSheet() (components.js) y compareText() (format.js).

public extension Charge {
    /// Lo que nombra un gasto: su concepto y, si no tiene, el comercio.
    var title: String { (concept ?? "").isEmpty ? merchant : concept! }
    /// El comercio, cuando va aparte y se ha puesto.
    var place: String? { (concept ?? "").isEmpty || noMerchant == 1 ? nil : merchant }
}

public extension UpcomingCharge {
    var title: String { (concept ?? "").isEmpty ? merchant : concept! }
    var detail: String { (amountCents < 0 ? "Llega el " : "Se cobra el ") + Format.dateText(occurredAt) }
}

public extension Category {
    var hasBudget: Bool { budgetCents > 0 }
    var spent: Int { spentCents ?? 0 }
    /// Lo que queda con las cifras que se ven (nunca "0 € de más").
    var left: Int { Format.leftShown(budgetCents, spent) }
    var isOver: Bool { hasBudget && left < 0 }
    /// La cifra grande: lo que queda o lo que sobra de gasto; sin presupuesto, lo gastado.
    var shownCents: Int { hasBudget ? abs(left) : spent }
    /// Lo que va detrás de la cifra, o nil sin presupuesto.
    var word: String? { !hasBudget ? nil : isOver ? "de más" : left == 100 ? "restante" : "restantes" }
    var budgetText: String { hasBudget ? "de \(Format.eurosInt(budgetCents)) €" : "sin presupuesto" }
    /// Hasta dónde sube el líquido, de 0 a 1.
    var level: Double { hasBudget ? max(0, min(1, Double(spent) / Double(budgetCents))) : 0 }

    /// Debajo de la cifra en Ver categoría: "gastado 210 € este mes".
    func spentText(in m: MonthResponse) -> String {
        "gastado " + (hasBudget ? Format.eurosInt(spent) + " € " : "") + (m.isCurrent ? "este mes" : "en " + Format.monthLabel(m.month))
    }

    /// Solo si otras categorías se han pasado: entonces aquí se puede gastar menos de lo que queda.
    func warning(in m: MonthResponse) -> String? {
        guard m.isCurrent, hasBudget, left > 0, (cutCents ?? 0) != 0 else { return nil }
        let room = Format.leftShown(limitCents ?? budgetCents, spent)
        return "Te has pasado en otras categorías. " + (room > 0 ? "Aquí puedes gastar \(Format.eurosInt(room))\u{a0}€ como mucho." : "Mejor no gastes más aquí.")
    }
}

public extension MonthResponse {
    /// Lo que se puede gastar: el presupuesto y, hasta que se dice que está apartado, también el ahorro.
    var budget: Int { availableCents ?? monthlyBudgetCents }
    var left: Int { Format.leftShown(budget, totalCents) }
    /// De un mes que no ha llegado también se dice lo que queda.
    private var isPast: Bool { month < current }

    /// Encima de la cifra grande: "te quedan en octubre".
    func label(now: Double = Date().timeIntervalSince1970 * 1000) -> String {
        let text = budget <= 0 ? "gastado en " : left < 0 ? (isPast ? "te pasaste en " : "te has pasado en ") : isPast ? "te quedaron en " : "te quedan en "
        return text + Format.monthLabel(month, now: now)
    }
    /// La cifra grande responde a "¿cuánto me queda?"; sin presupuesto, lo gastado.
    var bigCents: Int { budget > 0 ? abs(left) : totalCents }
    var spentText: String { budget > 0 ? "gastado \(Format.eurosInt(totalCents)) de \(Format.eurosInt(budget)) €" : "sin presupuesto" }
    /// Segmentos encendidos de 20.
    var segments: Int { budget > 0 ? max(0, min(20, Int((Double(totalCents) / Double(budget) * 20).rounded()))) : 0 }

    private var showsSavings: Bool { (savingsCents ?? 0) > 0 && (savingsDone == true || !isPast) }
    /// El enlace de la derecha lleva a Presupuesto (ahorro) o a Comparar.
    var sideIsSavings: Bool { showsSavings }
    var sideText: String {
        guard showsSavings else { let c = compareText(short: true); return c.isEmpty ? "comparar" : c }
        let saves = Format.eurosInt(savingsCents ?? 0) + " €"
        return savingsDone == true ? saves + " apartados" : "ahorro " + saves
    }
    /// Lo mismo, cuando no cabe.
    var sideShort: String { showsSavings ? "ahorro \(Format.eurosInt(savingsCents ?? 0)) €" : "comparar" }

    /// "120 € menos que en noviembre a estas alturas"; vacío si no hay mes anterior con el que comparar.
    func compareText(short: Bool = false) -> String {
        guard let p = previous else { return "" }
        let diff = Format.wholeEuros(totalCents) - Format.wholeEuros(p.totalCents)
        let name = Format.monthName(p.month)
        let than = short ? "que en \(name.prefix(3))" : "que en \(name)" + (p.sameDay ? " a estas alturas" : "")
        if diff == 0 { return (short ? "igual " : "Lo mismo ") + than }
        return "\(Format.eurosInt(abs(diff) * 100)) € \(diff > 0 ? "más" : "menos") \(than)"
    }

    /// El recorte, solo si hay algo que recortar o ya no queda de dónde.
    var activePlan: CutPlan? { plan.flatMap { $0.cutCents != 0 || $0.uncoveredCents != 0 ? $0 : nil } }
    /// "recorta 70 €" o "mes agotado".
    var planLabel: String? { activePlan.map { $0.uncoveredCents != 0 ? "mes agotado" : "recorta \(Format.eurosInt($0.cutCents)) €" } }
    var planTitle: String { (plan?.uncoveredCents ?? 0) > 0 ? "Ya no te queda dinero" : "Gasta menos este mes" }
    var planText: String {
        guard let plan else { return "" }
        func eur(_ c: Int) -> String { Format.eurosInt(c) + "\u{a0}€" }
        let who = plan.over.compactMap { category($0.categoryId)?.name }
        let names = who.count > 3 ? "\(who.count) categorías" : who.count > 1 ? who.dropLast().joined(separator: ", ") + " y " + who.last! : who.first ?? ""
        var parts: [String] = []
        if !who.isEmpty { parts.append("Te has pasado \(eur(plan.overCents)) en \(names).") }
        if plan.outsideCents != 0 { parts.append("\(who.isEmpty ? "Has" : "Además, has") gastado \(eur(plan.outsideCents)) en pagos sin categoría o en categorías sin presupuesto.") }
        if plan.uncoveredCents > 0 {
            parts.append(left < 0 ? "Este mes ya has gastado \(eur(-left)) más de lo que tenías." : "Ya has gastado todo tu presupuesto de este mes.")
        } else {
            parts.append("Para no pasarte este mes, gasta menos en estas categorías:")
        }
        return parts.joined(separator: " ")
    }

    /// La de más gasto, primero.
    var cardsBySpent: [Card] { cards.sorted { ($0.spentCents ?? 0, $1.id) > ($1.spentCents ?? 0, $0.id) } }

    static func count(_ n: Int) -> String { "\(n) \(n == 1 ? "pago" : "pagos")" }
}
