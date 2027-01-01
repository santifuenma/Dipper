import SwiftUI
import DipperKit

/// Abanico de tarjetas: plegadas, la de más gasto del mes va a la izquierda y encima y las demás asoman por su derecha, repartidas hasta
/// el borde. Al tocarlas se despliegan en fila; tocar fuera las pliega. Lo pagado sin tarjeta cierra el abanico, así suman el total del mes.
struct Abanico: View {
    let m: MonthResponse
    @Binding var open: Bool
    let unfolding: () -> Void
    @Binding var path: [Route]

    private static let width: CGFloat = 204, gap: CGFloat = 12
    private var short: Bool { Pantalla.alto <= 720 }
    private var height: CGFloat { short ? 76 : min(120, Pantalla.dvh(14)) }

    private struct Item: Identifiable { let id: Int, name: String, digits: String, color: String?, cents: Int }
    private var items: [Item] {
        var out = m.cardsBySpent.map { Item(id: $0.id, name: $0.name, digits: "···· \($0.last4 ?? "")", color: $0.color, cents: $0.spentCents ?? 0) }
        if !out.isEmpty, let cash = m.noCardCents, cash != 0 { out.append(Item(id: 0, name: "Sin tarjeta", digits: "Efectivo y otros", color: nil, cents: cash)) }
        return out
    }

    var body: some View {
        let items = items, n = items.count
        let spread = open || n <= 1
        let peek = n > 1 ? max(26, (min(Pantalla.ancho, 480) - 40 - Self.width) / CGFloat(n - 1)) : 0
        ScrollViewReader { proxy in
            ScrollView(.horizontal) {
                ZStack(alignment: .topLeading) {
                    Color.clear.frame(width: 1, height: 1).id("inicio")
                    if items.isEmpty { add } else {
                        ForEach(Array(items.enumerated()), id: \.element.id) { i, c in
                            FanCard(name: c.name, digits: c.digits, color: c.color, cents: c.cents, height: height, short: short,
                                    peek: !spread && i > 0 ? peek : nil)
                                .shadow(color: spread || i == n - 1 ? .clear : Self.shade, radius: 6, x: 6)
                                .contentShape(RoundedRectangle(cornerRadius: 20))
                                .onTapGesture { tap(c, count: n) }
                                .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton)
                                .offset(x: CGFloat(i) * (spread ? Self.width + Self.gap : peek))
                                .animation(.timingCurve(0.3, 1.25, 0.5, 1, duration: 0.6).delay(Double(spread ? i : n - 1 - i) * 0.035), value: open)
                                .zIndex(Double(n - i))
                        }
                    }
                }
                .frame(width: n == 0 ? Self.width : spread ? CGFloat(n) * Self.width + CGFloat(n - 1) * Self.gap : Self.width + CGFloat(n - 1) * peek,
                       height: height, alignment: .topLeading)
                .padding(EdgeInsets(top: 10, leading: 20, bottom: 6, trailing: 20))
            }
            .scrollIndicators(.hidden).scrollDisabled(!open).scrollTargetBehavior(CardByCard(step: Self.width + Self.gap))
            .frame(height: height + 16)
            .onChange(of: open) { _, now in
                if !now { withAnimation(.easeInOut(duration: 0.3)) { proxy.scrollTo("inicio", anchor: .leading) } }
            }
        }
    }

    private static let shade = Color(light: Theme.Tokens.track.light, dark: RGB(0x000000, opacity: 0.4))

    private func tap(_ c: Item, count: Int) {
        // Plegadas, el primer toque solo las despliega.
        guard open || count == 1 else { unfolding(); open = true; return }
        path.append(c.id == 0 ? .historial(.card(0)) : .tarjeta(c.id))
    }

    private var add: some View {
        Button { path.append(.tarjetaForm(nil)) } label: {
            VStack(spacing: 6) { IconView(.plus, size: 24); Text("Añadir tu primera tarjeta").font(DipperFont.label(14)) }
                .foregroundStyle(Theme.ink).frame(width: Self.width, height: height)
                .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
                .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

/// Al soltar, la fila se para con una tarjeta al principio.
private struct CardByCard: ScrollTargetBehavior {
    let step: CGFloat
    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        let end = max(0, context.contentSize.width - context.containerSize.width)
        target.rect.origin.x = min(end, max(0, (target.rect.minX / step).rounded() * step))
    }
}

/// Una tarjeta del abanico, de 204 de ancho. `peek`: si está detrás, lo que asoma; sus textos se corren hasta ahí o, si no caben, no se ven.
private struct FanCard: View {
    let name: String
    let digits: String
    let color: String?
    let cents: Int
    let height: CGFloat
    let short: Bool
    let peek: CGFloat?

    var body: some View {
        let fits = (peek ?? 0) >= 120
        let shift = peek != nil && fits ? 204 - peek! : 0
        let shape = RoundedRectangle(cornerRadius: 20)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
                Text(name).font(.dipper(17, .heavy)).tracking(-0.2).lineLimit(1)
                    .frame(maxWidth: peek != nil && fits ? peek! - (color == nil ? 28 : 64) : .infinity, alignment: .leading)
                    .offset(x: shift).opacity(peek != nil && !fits ? 0 : 1)
                Spacer(minLength: 0)
                if color != nil { CardMark(size: 18, line: 2, overlap: 8) }
            }
            Spacer(minLength: 0)
            HStack(alignment: .bottom, spacing: 6) {
                VStack(alignment: .leading, spacing: 7) {
                    if color != nil, !short { RoundedRectangle(cornerRadius: 5).strokeBorder(lineWidth: 2).frame(width: 26, height: 19) }
                    Text(digits).font(DipperFont.body(14)).tracking(color == nil ? 0 : 1.5).lineLimit(color == nil ? 2 : 1)
                }
                .offset(x: shift).opacity(peek != nil && !fits ? 0 : 1)
                Spacer(minLength: 0)
                // Plegadas, solo la de encima enseña lo gastado.
                Text("\(Format.eurosInt(cents)) €").font(DipperFont.title(15)).foregroundStyle(Theme.ink).fixedSize()
                    .padding(.horizontal, 10).padding(.vertical, 4).background(Theme.surface, in: Capsule()).opacity(peek == nil ? 1 : 0)
            }
        }
        .foregroundStyle(color.map { CardStyle.fg($0) } ?? Theme.ink)
        .padding(.horizontal, 14 + Theme.lineWidth).padding(.vertical, (short ? 9 : 14) + Theme.lineWidth)
        .frame(width: 204, height: height)
        .background(color.map { Color.tinte($0) } ?? Theme.surface, in: shape)
        .overlay(shape.strokeBorder(color.map { CardStyle.border($0) } ?? Theme.line, lineWidth: Theme.lineWidth))
        .clipShape(shape)
    }
}
