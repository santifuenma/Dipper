import SwiftUI

// Piezas que enseñan datos: tarjeta de pago, recuadro con líquido, barra de segmentos, filas de movimientos.

public extension Color {
    /// "#CDF56B" → Color
    init(hexString: String) {
        let h = hexString.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        self.init(hex: UInt32(h, radix: 16) ?? 0x1B1B1F)
    }
}

/// Los seis colores de tarjeta (CARD_COLORS en la PWA): fondo y color del texto encima.
public enum CardStyle {
    public static let all: [(bg: String, fg: String, name: String)] = [
        ("#FF6B4A", "#1B1B1F", "Tomate"), ("#FFC93C", "#1B1B1F", "Mostaza"), ("#3F5BFF", "#FFFFFF", "Cobalto"),
        ("#1B1B1F", "#FFFFFF", "Tinta"), ("#7A4DF5", "#FFFFFF", "Violeta"), ("#6FE0AA", "#1B1B1F", "Menta"),
    ]
    public static func fg(_ bg: String) -> Color { Color(hexString: (all.first { $0.bg.caseInsensitiveCompare(bg) == .orderedSame } ?? all[0]).fg) }
    /// Borde: en las negras, gris claro para que dos seguidas se distingan.
    public static func border(_ bg: String) -> Color {
        bg.caseInsensitiveCompare("#1B1B1F") == .orderedSame ? Color(hex: Theme.Hex.blackCardBorder) : Theme.line
    }
}

/// Tarjeta de pago. `large` = detalle (ancho completo, 164 de alto); si no, la del abanico del Inicio.
public struct PaymentCard: View {
    let card: Card
    var large = false
    var spentCents: Int?
    var height: CGFloat

    public init(_ card: Card, large: Bool = false, spentCents: Int? = nil, height: CGFloat = 120) {
        self.card = card; self.large = large; self.spentCents = spentCents; self.height = height
    }

    public var body: some View {
        let fg = CardStyle.fg(card.color)
        let radius: CGFloat = large ? 28 : 20
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: radius).fill(Color(hexString: card.color))
            VStack(alignment: .leading) {
                HStack {
                    Text(card.name).font(DipperFont.title(large ? 24 : 17)).foregroundStyle(fg).lineLimit(1)
                    Spacer()
                    HStack(spacing: large ? -10 : -7) {
                        Circle().stroke(fg, lineWidth: 1.8).frame(width: large ? 24 : 18, height: large ? 24 : 18)
                        Circle().fill(fg).frame(width: large ? 24 : 18, height: large ? 24 : 18)
                    }
                }
                Spacer(minLength: 4)
                HStack(alignment: .bottom) {
                    RoundedRectangle(cornerRadius: 4).stroke(fg, lineWidth: 1.5).frame(width: large ? 36 : 26, height: large ? 26 : 19)
                    Text("···· \(card.last4 ?? "")").font(.system(size: large ? 24 : 14, weight: large ? .bold : .semibold)).tracking(large ? 3 : 0).foregroundStyle(fg)
                    Spacer()
                    if let spentCents, !large {
                        Text(Format.eurosInt(spentCents) + " €").font(DipperFont.label(13)).foregroundStyle(Theme.ink)
                            .padding(.horizontal, 8).padding(.vertical, 3).background(.white.opacity(0.9), in: Capsule())
                    }
                }
            }
            .padding(large ? EdgeInsets(top: 16, leading: 18, bottom: 16, trailing: 18) : EdgeInsets(top: 14, leading: 14, bottom: 14, trailing: 14))
        }
        .frame(width: large ? nil : 204, height: large ? 164 : height)
        .frame(maxWidth: large ? .infinity : nil)
        .overlay(RoundedRectangle(cornerRadius: radius).stroke(CardStyle.border(card.color), lineWidth: Theme.lineWidth))
    }
}

/// Ola horizontal que se mueve; `level` (0…1) es la altura del líquido.
struct WaveShape: Shape {
    var level: Double
    var phase: Double
    var animatableData: Double { get { level } set { level = newValue } }

    func path(in rect: CGRect) -> Path {
        var p = Path()
        let top = rect.height * (1 - level)
        let amp: CGFloat = level <= 0 ? 0 : 3
        p.move(to: CGPoint(x: 0, y: rect.height))
        p.addLine(to: CGPoint(x: 0, y: top))
        var x: CGFloat = 0
        while x <= rect.width {
            p.addLine(to: CGPoint(x: x, y: top + amp * sin(Double(x) / 22 + phase)))
            x += 3
        }
        p.addLine(to: CGPoint(x: rect.width, y: rect.height))
        p.closeSubpath()
        return p
    }
}

/// Recuadro blanco que se llena desde abajo con el color de la categoría según lo gastado (tope 100 %).
public struct LiquidBox<Content: View>: View {
    let color: Color
    let fraction: Double
    var radius: CGFloat = 20
    var borderColor: Color = Theme.lineSoft
    @ViewBuilder let content: Content
    @State private var shown = false

    public init(color: Color, fraction: Double, radius: CGFloat = 20, borderColor: Color = Theme.lineSoft, @ViewBuilder content: () -> Content) {
        self.color = color; self.fraction = fraction; self.radius = radius; self.borderColor = borderColor; self.content = content()
    }

    public var body: some View {
        ZStack {
            Theme.surface
            TimelineView(.animation(minimumInterval: 1 / 30)) { ctx in
                WaveShape(level: shown ? max(0, min(1, fraction)) : 0, phase: ctx.date.timeIntervalSinceReferenceDate * 2)
                    .fill(color)
                    .animation(.easeOut(duration: 0.9), value: shown)
            }
            content
        }
        .clipShape(RoundedRectangle(cornerRadius: radius))
        .overlay(RoundedRectangle(cornerRadius: radius).stroke(borderColor, lineWidth: Theme.lineWidth))
        .onAppear { shown = true }
    }
}

/// Barra de 20 segmentos: gastado ÷ presupuesto del mes.
public struct SegmentBar: View {
    let fraction: Double
    public init(fraction: Double) { self.fraction = fraction }
    public var body: some View {
        let lit = Int((max(0, min(1, fraction)) * 20).rounded())
        HStack(spacing: 3) {
            ForEach(0..<20, id: \.self) { i in
                RoundedRectangle(cornerRadius: 3).fill(i < lit ? (fraction >= 1 ? Theme.danger : Theme.ink) : Theme.ink.opacity(0.12))
                    .frame(height: 14)
            }
        }
        .accessibilityLabel("\(Int((fraction * 100).rounded())) % del presupuesto gastado")
    }
}

/// Círculo de color con el icono de la categoría; sin categoría, punteado con aviso.
public struct CategoryCircle: View {
    let category: Category?
    var size: CGFloat = 40
    public init(_ category: Category?, size: CGFloat = 40) { self.category = category; self.size = size }
    public var body: some View {
        ZStack {
            if let category {
                Circle().fill(Color(hexString: category.color))
                IconView(category: category.icon, size: size * 0.5).foregroundStyle(Theme.ink)
            } else {
                Circle().stroke(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [3, 3]))
                IconView(.alert, size: size * 0.5).foregroundStyle(Theme.ink)
            }
        }
        .frame(width: size, height: size)
    }
}

public struct SectionLabel: View {
    let text: String
    public init(_ text: String) { self.text = text }
    public var body: some View { Text(text).font(DipperFont.label(13)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading) }
}

/// Fila de un pago. Modo categoría (círculo + "Categoría · hora"), tarjeta (punto + "hora · ···· 1234") o historial.
public struct ChargeRow: View {
    public enum Mode { case category, card, history }
    let charge: Charge
    let category: Category?
    let card: Card?
    let mode: Mode

    public init(_ charge: Charge, category: Category?, card: Card?, mode: Mode) {
        self.charge = charge; self.category = category; self.card = card; self.mode = mode
    }

    private var subtitle: String {
        switch mode {
        case .category: return "\(category?.name ?? "Sin categoría") · \(Format.time(charge.occurredAt))"
        case .card: return "\(Format.time(charge.occurredAt)) · ···· \(card?.last4 ?? "----")"
        case .history: return [category?.name ?? "Sin categoría", card?.name ?? "Efectivo", Format.time(charge.createdAt)].joined(separator: " · ")
        }
    }

    public var body: some View {
        HStack(spacing: 12) {
            if mode == .card {
                Circle().fill(Color(hexString: card?.color ?? "#FFFFFF")).frame(width: 10, height: 10)
                    .overlay(Circle().stroke(Theme.ink.opacity(0.3), lineWidth: 1))
            } else {
                CategoryCircle(category, size: 40)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(charge.merchant).font(DipperFont.title(16)).foregroundStyle(Theme.ink).lineLimit(1)
                if let concept = charge.concept, !concept.isEmpty {
                    Text(concept).font(DipperFont.body(13)).foregroundStyle(Theme.ink).lineLimit(1)
                }
                Text(subtitle).font(DipperFont.body(13)).foregroundStyle(Theme.muted).lineLimit(1)
                if mode == .history, Format.dayKey(charge.occurredAt) != Format.dayKey(charge.createdAt) {
                    Text("Pago del \(Format.dayFull(charge.occurredAt))").font(DipperFont.body(12)).foregroundStyle(Theme.faint)
                }
            }
            Spacer(minLength: 8)
            Text(Format.euros(charge.amountCents)).font(DipperFont.title(17)).foregroundStyle(Theme.ink)
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .contentShape(Rectangle())
    }
}

/// Pagos agrupados por día: título del grupo y una caja con las filas separadas por una línea fina.
public struct ChargeList<Row: View>: View {
    let groups: [(title: String, charges: [Charge])]
    @ViewBuilder let row: (Charge) -> Row

    public init(_ charges: [Charge], key: @escaping (Charge) -> Double = { $0.occurredAt }, @ViewBuilder row: @escaping (Charge) -> Row) {
        self.groups = Format.groupByDay(charges, key: key); self.row = row
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(groups, id: \.title) { g in
                VStack(alignment: .leading, spacing: 6) {
                    SectionLabel(g.title)
                    VStack(spacing: 0) {
                        ForEach(Array(g.charges.enumerated()), id: \.element.id) { i, c in
                            row(c)
                            if i < g.charges.count - 1 { Divider().overlay(Theme.ink.opacity(0.08)).padding(.leading, 14) }
                        }
                    }
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).stroke(Theme.line, lineWidth: Theme.lineWidth))
                }
            }
        }
    }
}

/// Pastilla (fecha, mes, "quedan X €", "Visa · 64 €").
public struct Pill<Lead: View>: View {
    let text: String
    var fill: Color = Theme.surface
    let lead: Lead
    public init(_ text: String, fill: Color = Theme.surface, @ViewBuilder lead: () -> Lead) { self.text = text; self.fill = fill; self.lead = lead() }
    public var body: some View {
        HStack(spacing: 6) { lead; Text(text).font(DipperFont.label(14)).foregroundStyle(Theme.ink) }
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(fill, in: Capsule()).overlay(Capsule().stroke(Theme.line, lineWidth: Theme.lineWidth))
    }
}
public extension Pill where Lead == EmptyView {
    init(_ text: String, fill: Color = Theme.surface) { self.init(text, fill: fill) { EmptyView() } }
}
