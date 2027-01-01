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

/// Tarjeta de pago. `large` = detalle y formularios (ancho completo, 164 de alto, radio 28, con círculos decorativos);
/// si no, la del abanico del Inicio (204 de ancho, 120 de alto). `badge` = pastilla blanca abajo a la derecha del detalle.
public struct PaymentCard: View {
    let card: Card
    var large = false
    var spentCents: Int?
    var height: CGFloat
    var badge: String?
    var digitsOverride: String?

    public init(_ card: Card, large: Bool = false, spentCents: Int? = nil, height: CGFloat? = nil, badge: String? = nil, digits: String? = nil) {
        self.card = card; self.large = large; self.spentCents = spentCents
        self.height = height ?? (large ? 164 : 120); self.badge = badge; self.digitsOverride = digits
    }

    public var body: some View {
        let fg = CardStyle.fg(card.color)
        let radius: CGFloat = large ? 28 : 20
        let circle: CGFloat = large ? 24 : 18
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: radius).fill(Color.tinte(card.color))
                .overlay(alignment: .topLeading) {
                    if large {
                        // Dos círculos decorativos: luz arriba a la derecha y sombra abajo a la izquierda (no cambian el tamaño).
                        ZStack(alignment: .topLeading) {
                            Circle().fill(Color(light: RGB(0xFFFFFF, opacity: 0.26), dark: Theme.Tokens.lineSoft.dark)).frame(width: 200, height: 200).offset(x: 217, y: -54)
                            Circle().fill(Color(hex: 0x1B1B1F, opacity: 0.07)).frame(width: 150, height: 150).offset(x: -38, y: height - 80)
                        }
                    }
                }
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    Text(card.name).font(.dipper(large ? (height < 150 ? 24 : 26) : 17, .heavy)).tracking(large ? -0.5 : -0.2).foregroundStyle(fg).lineLimit(1)
                    Spacer()
                    HStack(spacing: large ? -10 : -8) {
                        Circle().strokeBorder(fg, lineWidth: 1.8).frame(width: circle, height: circle)
                        Circle().fill(fg).frame(width: circle, height: circle)
                    }
                }
                Spacer(minLength: 4)
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: large ? 9 : 9) {
                        RoundedRectangle(cornerRadius: large ? 7 : 5).strokeBorder(fg, lineWidth: 1.5).frame(width: large ? 36 : 26, height: large ? 26 : 19)
                        Text(digitsOverride ?? "···· \(card.last4 ?? "")").font(.dipper(large ? 24 : 14, large ? .bold : .semibold)).tracking(large ? 3 : 0).foregroundStyle(fg)
                    }
                    Spacer()
                    if large, let badge {
                        HStack(spacing: 6) { IconView(.applePay, size: 14); Text(badge).font(DipperFont.label(13)) }
                            .foregroundStyle(Theme.ink).padding(.horizontal, 11).frame(height: 28).background(.white, in: Capsule()).papel()
                    } else if let spentCents, !large {
                        Text(Format.eurosInt(spentCents) + " €").font(DipperFont.title(15)).foregroundStyle(Theme.ink)
                            .padding(.horizontal, 10).frame(height: 26).background(.white.opacity(0.9), in: Capsule()).papel()
                    }
                }
            }
            .padding(large ? EdgeInsets(top: 18, leading: 20, bottom: 17, trailing: 20) : EdgeInsets(top: 14, leading: 14, bottom: 14, trailing: 14))
        }
        .frame(width: large ? nil : 204, height: height)
        .frame(maxWidth: large ? .infinity : nil)
        .clipShape(RoundedRectangle(cornerRadius: radius))
        .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(CardStyle.border(card.color), lineWidth: Theme.lineWidth))
    }
}

/// Líquido: un rectángulo con el borde superior en "bultitos" redondos (círculos de 9 cada 22) que se desplazan,
/// como `.fill::before` de la PWA. `level` (0…1) es la altura; `shift` (0…22) lo que han avanzado los bultitos.
struct WaveShape: Shape {
    var level: Double
    var shift: CGFloat
    var animatableData: Double { get { level } set { level = newValue } }

    func path(in rect: CGRect) -> Path {
        var p = Path()
        guard level > 0 else { return p }
        let top = rect.height * (1 - level)
        p.addRect(CGRect(x: 0, y: top, width: rect.width, height: rect.height - top))
        var x = -22 + shift + 11
        while x < rect.width + 22 {
            p.addEllipse(in: CGRect(x: x - 9, y: top + 1 - 9, width: 18, height: 18))
            x += 22
        }
        return p
    }
}

/// Recuadro que se llena desde abajo con el color de la categoría según lo gastado (tope 100 %).
public struct LiquidBox<Content: View>: View {
    let color: String
    let fraction: Double
    var radius: CGFloat = 20
    var borderColor: Color = Theme.lineSoft
    @ViewBuilder let content: Content
    @State private var shown = false
    /// Con 0 gastado se siguen viendo las olitas, pero poquito (una franja baja).
    private static var minLevel: Double { 0.05 }

    /// `color`: el de la categoría ("#CDF56B"); se pinta con su `tinte`.
    public init(color: String, fraction: Double, radius: CGFloat = 20, borderColor: Color = Theme.lineSoft, @ViewBuilder content: () -> Content) {
        self.color = color; self.fraction = fraction; self.radius = radius; self.borderColor = borderColor; self.content = content()
    }

    public var body: some View {
        ZStack {
            Theme.tile
            TimelineView(.animation(minimumInterval: 1 / 30)) { ctx in
                // 22 puntos cada 4 s, en línea recta (drift de la PWA).
                let shift = CGFloat((ctx.date.timeIntervalSinceReferenceDate / 4).truncatingRemainder(dividingBy: 1)) * 22
                WaveShape(level: shown ? max(Self.minLevel, min(1, fraction)) : 0, shift: shift)
                    .fill(Color.tinte(color))
                    .animation(.timingCurve(0.2, 0.9, 0.3, 1, duration: 0.9), value: shown)
                    .animation(.timingCurve(0.2, 0.9, 0.3, 1, duration: 0.7), value: fraction)
            }
            content
        }
        .clipShape(RoundedRectangle(cornerRadius: radius))
        .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(borderColor, lineWidth: Theme.lineWidth))
        .onAppear { shown = true }
    }
}

/// Barra de 20 segmentos: gastado ÷ presupuesto del mes. Se llena de izquierda a derecha al aparecer y al cambiar.
public struct SegmentBar: View {
    let fraction: Double
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var progress: Double = 0
    public init(fraction: Double) { self.fraction = fraction }
    public var body: some View {
        let lit = Int((max(0, min(1, fraction)) * 20 * (reduce ? 1 : progress)).rounded())
        HStack(spacing: 3) {
            ForEach(0..<20, id: \.self) { i in
                RoundedRectangle(cornerRadius: 4).fill(i < lit ? Theme.ink : Theme.track)
                    .frame(height: 14)
                    .scaleEffect(i < lit ? 1 : 0.9)
                    .animation(.spring(response: 0.3, dampingFraction: 0.6), value: i < lit)
            }
        }
        .onAppear { withAnimation(.easeOut(duration: 1.0)) { progress = 1 } }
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
            if mode != .card { CategoryCircle(category, size: 40) }
            VStack(alignment: .leading, spacing: 0) {
                Text(charge.merchant).font(DipperFont.label(16)).foregroundStyle(Theme.ink).lineLimit(1)
                if let concept = charge.concept, !concept.isEmpty {
                    Text(concept).font(DipperFont.body(13)).foregroundStyle(Theme.ink).lineLimit(1)
                }
                HStack(spacing: 6) {
                    if mode == .card {
                        Circle().fill(Color(hexString: card?.color ?? "#FFFFFF")).frame(width: 10, height: 10)
                            .overlay(Circle().strokeBorder(Theme.ink.opacity(0.3), lineWidth: 1))
                    }
                    Text(subtitle).font(DipperFont.text(13)).foregroundStyle(Theme.muted).lineLimit(1)
                }
                .padding(.top, 1)
                if mode == .history, Format.dayKey(charge.occurredAt) != Format.dayKey(charge.createdAt) {
                    Text("Pago del \(Format.dayFull(charge.occurredAt))").font(DipperFont.text(12)).foregroundStyle(Theme.faint)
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
                            row(c).staggerIn(i, step: 0.04, offset: 10, scale: 1)
                            if i < g.charges.count - 1 { Theme.lineSoft.frame(height: Theme.lineWidth) }
                        }
                    }
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                }
            }
        }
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

/// Cuánto se ha pasado una categoría (`.de-mas`): pastilla oscura en los dos modos, con letra melocotón.
public struct OverPill: View {
    let text: String
    public init(_ text: String) { self.text = text }
    public var body: some View {
        Text(text).font(DipperFont.title(12)).foregroundStyle(Color(hex: 0xFFC2A1)).lineLimit(1).padding(.horizontal, 8).padding(.vertical, 3)
            .background(Color(light: Theme.Tokens.ink.light, dark: Theme.Tokens.bg.dark), in: Capsule())
    }
}
