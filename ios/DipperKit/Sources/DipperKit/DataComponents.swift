import SwiftUI

// Piezas que enseñan datos: tarjeta de pago, recuadro con líquido, barra de segmentos, filas de movimientos.

/// Los seis colores de tarjeta (CARD_COLORS en la PWA): fondo y color del texto encima. En oscuro el fondo es su `tinte`, la letra
/// es siempre clara y el borde, el de todo (`paintCard()` y `.tarjeta`).
public enum CardStyle {
    public static let all: [(bg: String, fg: String, name: String)] = [
        ("#FF6B4A", "#1B1B1F", "Tomate"), ("#FFC93C", "#1B1B1F", "Mostaza"), ("#3F5BFF", "#FFFFFF", "Cobalto"),
        ("#1B1B1F", "#FFFFFF", "Tinta"), ("#7A4DF5", "#FFFFFF", "Violeta"), ("#6FE0AA", "#1B1B1F", "Menta"),
    ]
    public static func fg(_ bg: String) -> Color {
        Color(light: RGB((all.first { $0.bg.caseInsensitiveCompare(bg) == .orderedSame } ?? all[0]).fg), dark: Theme.Tokens.ink.dark)
    }
    /// Borde: en las negras, gris claro para que dos seguidas se distingan.
    public static func border(_ bg: String) -> Color {
        bg.caseInsensitiveCompare("#1B1B1F") == .orderedSame ? Color(light: RGB(0x6A6A74), dark: Theme.Tokens.line.dark) : Theme.line
    }
}

/// Los dos círculos que llevan las tarjetas arriba a la derecha.
public struct CardMark: View {
    let size: CGFloat, line: CGFloat, overlap: CGFloat
    public init(size: CGFloat, line: CGFloat, overlap: CGFloat) { self.size = size; self.line = line; self.overlap = overlap }
    public var body: some View {
        HStack(spacing: -overlap) {
            Circle().strokeBorder(lineWidth: line).frame(width: size, height: size)
            Circle().frame(width: size, height: size)
        }
        .accessibilityHidden(true)
    }
}

/// Tarjeta de pago grande (Ver tarjeta y su formulario): ancho completo, 164 de alto, radio 28, con dos círculos decorativos.
/// `badge` = pastilla con visto abajo a la derecha. Las del abanico de Inicio son `FanCard`.
public struct PaymentCard: View {
    let card: Card
    let height: CGFloat
    let badge: String?
    let digits: String

    public init(_ card: Card, height: CGFloat = 164, badge: String? = nil, digits: String? = nil) {
        self.card = card; self.height = height; self.badge = badge; self.digits = digits ?? "···· \(card.last4 ?? "")"
    }

    public var body: some View {
        let shape = RoundedRectangle(cornerRadius: 28)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Text(card.name).font(.dipper(26, .heavy)).tracking(-0.5).lineLimit(1)
                Spacer(minLength: 0)
                CardMark(size: 24, line: 2.5, overlap: 10)
            }
            Spacer(minLength: 4)
            HStack(alignment: .bottom, spacing: 8) {
                VStack(alignment: .leading, spacing: 10) {
                    RoundedRectangle(cornerRadius: 7).strokeBorder(lineWidth: 2.5).frame(width: 36, height: 26)
                    Text(digits).font(.dipper(24, .bold)).tracking(3).lineLimit(1)
                }
                Spacer(minLength: 0)
                if let badge {
                    HStack(spacing: 6) { IconView(.check, size: 14); Text(badge).font(DipperFont.label(13)).lineLimit(1) }
                        .foregroundStyle(Theme.ink).padding(.horizontal, 11).padding(.vertical, 6).background(Theme.surface, in: Capsule())
                }
            }
        }
        .foregroundStyle(CardStyle.fg(card.color))
        .padding(.horizontal, 18 + Theme.lineWidth).padding(.vertical, 16 + Theme.lineWidth)
        .frame(maxWidth: .infinity).frame(height: height)
        .background(alignment: .topTrailing) {
            Circle().fill(Color(light: RGB(0xFFFFFF, opacity: 0.28), dark: Theme.Tokens.lineSoft.dark)).frame(width: 200, height: 200).offset(x: 56, y: -56)
        }
        .background(alignment: .bottomLeading) { Circle().fill(Theme.lineSoft).frame(width: 150, height: 150).offset(x: -40, y: 70) }
        .background(Color.tinte(card.color))
        .clipShape(shape)
        .overlay(shape.strokeBorder(CardStyle.border(card.color), lineWidth: Theme.lineWidth))
    }
}

/// Líquido: un rectángulo con el borde superior en "bultitos" redondos (círculos de 9 cada 22) que se desplazan, como `.fill` de la web.
/// `level` (0…1) es la altura justa; `lift`, los puntos de más o de menos; `grow` va de 0 (sin salir) a 1 (en su sitio).
struct WaveShape: Shape {
    var level: Double
    var lift: CGFloat = 0
    var grow: Double
    var shift: CGFloat
    var animatableData: AnimatablePair<Double, Double> {
        get { AnimatablePair(level, grow) }
        set { level = newValue.first; grow = newValue.second }
    }

    func path(in rect: CGRect) -> Path {
        var p = Path()
        guard grow > 0 else { return p }
        // Antes de salir espera 12 puntos por debajo, para que no asome la ola.
        let top = rect.height - (rect.height * level + lift) * grow + 12 * (1 - grow)
        if top < rect.height { p.addRect(CGRect(x: 0, y: top, width: rect.width, height: rect.height - top)) }
        var x = -22 + shift + 11
        while x < rect.width + 22 {
            p.addEllipse(in: CGRect(x: x - 9, y: top + 1 - 9, width: 18, height: 18))
            x += 22
        }
        return p
    }
}

/// Recuadro que se llena desde abajo con el color de la categoría: marca exactamente lo gastado (tope 100 %). Sin gasto queda la ola abajo.
public struct LiquidBox<Content: View>: View {
    let color: String
    let fraction: Double
    let lift: CGFloat
    let radius: CGFloat
    let borderColor: Color
    let content: Content
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce

    /// `color`: el de la categoría ("#CDF56B"); se pinta con su `tinte`. `lift`: cuánto sube o baja la ola si no hay gasto.
    public init(color: String, fraction: Double, lift: CGFloat = 0, radius: CGFloat = 20, borderColor: Color = Theme.lineSoft, @ViewBuilder content: () -> Content) {
        self.color = color; self.fraction = max(0, min(1, fraction)); self.lift = fraction > 0 ? 0 : lift
        self.radius = radius; self.borderColor = borderColor; self.content = content()
    }

    public var body: some View {
        ZStack {
            Theme.tile
            TimelineView(.animation(minimumInterval: 1 / 30, paused: reduce)) { ctx in
                // 22 puntos cada 4 s, en línea recta (drift de la web).
                let shift = CGFloat((ctx.date.timeIntervalSinceReferenceDate / 4).truncatingRemainder(dividingBy: 1)) * 22
                WaveShape(level: fraction, lift: lift, grow: shown || reduce ? 1 : 0, shift: shift)
                    .fill(Color.tinte(color))
                    .animation(.timingCurve(0.2, 0.9, 0.3, 1, duration: 0.9), value: shown)
                    .animation(.timingCurve(0.2, 0.9, 0.3, 1, duration: 0.5), value: fraction)
            }
            content
        }
        .clipShape(RoundedRectangle(cornerRadius: radius))
        .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(borderColor, lineWidth: Theme.lineWidth))
        .onAppear { shown = true }
    }
}

/// Barra de 20 segmentos: gastado ÷ presupuesto del mes. Se encienden uno a uno al aparecer y cada vez que cambia `turn` (el mes).
public struct SegmentBar: View {
    let fraction: Double
    let turn: String
    public init(fraction: Double, turn: String = "") { self.fraction = fraction; self.turn = turn }
    public var body: some View {
        let lit = Int((max(0, min(1, fraction)) * 20).rounded())
        HStack(spacing: 3) { ForEach(0..<20, id: \.self) { Segment(on: $0 < lit, index: $0) } }
            .frame(height: 14).id(turn)
            .accessibilityElement().accessibilityLabel("\(Int((fraction * 100).rounded())) % del presupuesto gastado")
    }

    private struct Segment: View {
        let on: Bool, index: Int
        @State private var shown = false
        @Environment(\.accessibilityReduceMotion) private var reduce
        var body: some View {
            RoundedRectangle(cornerRadius: 4).fill(on ? Theme.ink : Theme.track)
                .scaleEffect(y: shown || reduce ? 1 : 0.2).opacity(shown || reduce ? 1 : 0.2)
                .onAppear { withAnimation(.timingCurve(0.3, 1.5, 0.5, 1, duration: 0.42).delay(Double(index) * 0.018)) { shown = true } }
        }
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
                IconView(category: category.icon, size: size * 0.5).foregroundStyle(Theme.ink).papel()
            } else {
                Circle().strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [3, 3]))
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

/// Fila de un pago. Modo categoría (círculo + "Categoría · hora") o tarjeta (punto + "hora · ···· 1234").
public struct ChargeRow: View {
    public enum Mode: Sendable { case category, card }
    let charge: Charge
    let category: Category?
    let card: Card?
    let mode: Mode

    public init(_ charge: Charge, category: Category?, card: Card?, mode: Mode) {
        self.charge = charge; self.category = category; self.card = card; self.mode = mode
    }

    private var subtitle: String {
        switch mode {
        case .category: return "\(category?.name ?? "Elegir categoría") · \(charge.isFixed ? "fijo" : Format.time(charge.occurredAt))"
        case .card: return Format.time(charge.occurredAt) + (card.map { " · ···· \($0.last4 ?? "")" } ?? charge.walletCard.map { " · " + $0 } ?? "")
        }
    }

    public var body: some View {
        HStack(spacing: 12) {
            if mode == .category { CategoryCircle(category, size: 40) }
            VStack(alignment: .leading, spacing: 0) {
                Text(charge.title).font(DipperFont.label(16)).foregroundStyle(Theme.ink)
                if let place = charge.place { Text(place).font(DipperFont.body(13)).foregroundStyle(Theme.muted) }
                HStack(spacing: 6) {
                    if mode == .card {
                        Circle().fill(card.map { Color(hexString: $0.color) } ?? Theme.surface).frame(width: 10, height: 10)
                            .overlay(Circle().strokeBorder(Theme.line, lineWidth: 1))
                    }
                    Text(subtitle).font(DipperFont.text(13)).foregroundStyle(Theme.muted)
                }
            }
            .lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: 3) {
                Text(Format.euros(charge.amountCents)).font(DipperFont.title(17)).foregroundStyle(Theme.ink)
                if let shared = charge.sharedCents, shared != 0 {
                    Text("de " + Format.euros(charge.amountCents + shared)).font(DipperFont.body(13)).foregroundStyle(Theme.muted)
                }
                if charge.repeatedOf != nil {
                    Text("¿repetido?").font(DipperFont.label(12)).foregroundStyle(Theme.ink).padding(.horizontal, 7).padding(.vertical, 3)
                        .overlay(Capsule().strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [3, 3])))
                }
            }
            .fixedSize()
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .contentShape(Rectangle())
    }
}

/// Pagos agrupados por día: título del grupo y una caja con las filas separadas por una línea fina.
/// `totals`: junto al día, lo gastado en él si hubo más de un pago.
public struct ChargeList: View {
    let groups: [(title: String, charges: [Charge])]
    let categories: [Category]
    let cards: [Card]
    let mode: ChargeRow.Mode
    let totals: Bool
    let open: (Charge) -> Void

    public init(_ charges: [Charge], categories: [Category], cards: [Card], mode: ChargeRow.Mode, totals: Bool = false, open: @escaping (Charge) -> Void) {
        self.groups = Format.groupByDay(charges); self.categories = categories; self.cards = cards
        self.mode = mode; self.totals = totals; self.open = open
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(groups, id: \.title) { g in
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 12) {
                        SectionLabel(g.title)
                        if totals, g.charges.count > 1 {
                            Text(Format.euros(g.charges.reduce(0) { $0 + $1.amountCents })).font(DipperFont.label(13)).foregroundStyle(Theme.ink).fixedSize()
                        }
                    }
                    VStack(spacing: 0) {
                        ForEach(Array(g.charges.enumerated()), id: \.element.id) { i, c in
                            Button { open(c) } label: {
                                ChargeRow(c, category: categories.first { $0.id == c.categoryId }, card: cards.first { $0.id == c.cardId }, mode: mode)
                            }
                            .buttonStyle(PressStyle())
                            if i < g.charges.count - 1 { Theme.lineSoft.frame(height: Theme.lineWidth) }
                        }
                    }
                    .padding(Theme.lineWidth)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                }
            }
        }
        .padding(.top, 10)
    }
}

/// Lista punteada (`dashedList()`): lo que aún no cuenta en ninguna cifra. Las filas sin `action` no se tocan.
public struct DashedList: View {
    public struct Row {
        let category: Category?, name: String, sub: String, error: String?, cents: Int, action: (() -> Void)?
        public init(category: Category?, name: String, sub: String, error: String? = nil, cents: Int, action: (() -> Void)? = nil) {
            self.category = category; self.name = name; self.sub = sub; self.error = error; self.cents = cents; self.action = action
        }
    }
    let title: String
    let rows: [Row]
    public init(_ title: String, rows: [Row]) { self.title = title; self.rows = rows }

    public var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionLabel(title)
            VStack(spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                    if let action = r.action { Button(action: action) { line(r) }.buttonStyle(PressStyle()) } else { line(r) }
                    if i < rows.count - 1 { Theme.lineSoft.frame(height: Theme.lineWidth) }
                }
            }
            .padding(Theme.lineWidth)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20))
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
        }
        .padding(.top, 10)
    }

    private func line(_ r: Row) -> some View {
        HStack(spacing: 12) {
            CategoryCircle(r.category, size: 40)
            VStack(alignment: .leading, spacing: 0) {
                Text(r.name).font(DipperFont.label(16)).foregroundStyle(Theme.ink).lineLimit(1)
                Text(r.error ?? r.sub).font(DipperFont.text(13)).foregroundStyle(r.error == nil ? Theme.muted : Theme.danger)
                    .lineLimit(r.error == nil ? 1 : nil).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Text(Format.euros(r.cents)).font(DipperFont.title(17)).foregroundStyle(Theme.muted).fixedSize()
        }
        .padding(.horizontal, 14).padding(.vertical, 8).frame(minHeight: 56).contentShape(Rectangle())
    }
}

/// "Todavía no cobrado": lo que aún no ha llegado a su día. Solo se pueden abrir los que ya están apuntados.
public struct UpcomingList: View {
    let charges: [UpcomingCharge]
    let categories: [Category]
    let open: (Int) -> Void
    public init(_ charges: [UpcomingCharge], categories: [Category], open: @escaping (Int) -> Void) {
        self.charges = charges; self.categories = categories; self.open = open
    }
    public var body: some View {
        DashedList("Todavía no cobrado", rows: charges.map { c in
            .init(category: categories.first { $0.id == c.categoryId }, name: c.title, sub: c.detail, cents: c.amountCents, action: c.id.map { id in { open(id) } })
        })
    }
}

/// Pastilla (mes, "quedan X €", "Visa · 64 €"). `large` = 40 de alto, 15/700 (Por tarjeta); `dark` = fondo tinta y texto blanco.
public struct Pill<Lead: View>: View {
    let text: String
    var fill: Color = Theme.surface
    var large = false
    var dark = false
    let lead: Lead
    public init(_ text: String, fill: Color = Theme.surface, large: Bool = false, dark: Bool = false, @ViewBuilder lead: () -> Lead) {
        self.text = text; self.fill = fill; self.large = large; self.dark = dark; self.lead = lead()
    }
    public var body: some View {
        HStack(spacing: 8) { lead; Text(text).font(large ? DipperFont.label(15) : DipperFont.label(13)).foregroundStyle(dark ? Theme.onInk : Theme.ink) }
            .padding(.horizontal, large ? 12 : 11).frame(height: large ? 40 : 28)
            .background(dark ? Theme.ink : fill, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }
}
public extension Pill where Lead == EmptyView {
    init(_ text: String, fill: Color = Theme.surface, large: Bool = false, dark: Bool = false) { self.init(text, fill: fill, large: large, dark: dark) { EmptyView() } }
}

/// Lo que va detrás de la cifra de una categoría: "de más" en una pastilla oscura con letra melocotón (`.de-mas`, en los dos modos) y
/// "restantes" como texto. `figure`: tamaño de la cifra, para centrar la pastilla con ella.
public struct AmountWord: View {
    let text: String
    let over: Bool
    let size, figure, h, v: CGFloat
    public init(_ text: String, over: Bool, size: CGFloat = 12, figure: CGFloat = 24, h: CGFloat = 8, v: CGFloat = 3) {
        self.text = text; self.over = over; self.size = size; self.figure = figure; self.h = h; self.v = v
    }
    public var body: some View {
        if over {
            Text(text).font(DipperFont.title(size)).foregroundStyle(Color(hex: 0xFFC2A1)).lineLimit(1).padding(.horizontal, h).padding(.vertical, v)
                .background(Color(light: Theme.Tokens.ink.light, dark: Theme.Tokens.bg.dark), in: Capsule())
                .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + figure * 0.33 }
        } else {
            Text(text).font(DipperFont.label(size)).foregroundStyle(Theme.ink).lineLimit(1)
        }
    }
}
