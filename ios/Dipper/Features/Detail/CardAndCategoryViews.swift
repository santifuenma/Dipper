import SwiftUI
import DipperKit

/// "Movimientos" de una tarjeta o categoría: los que quepan en lo que queda de pantalla, sin scroll. "Ver todos" sale si falta alguno.
private struct Movimientos: View {
    let m: MonthResponse
    let mode: ChargeRow.Mode
    let empty: String
    let filter: HistorialFilter
    @Binding var path: [Route]

    var body: some View {
        let n = m.charges.count, waiting = !(m.upcoming ?? []).isEmpty   // los que faltan por cobrarse están en Historial
        Group {
            if n == 0 {
                VStack(alignment: .leading, spacing: 0) { title(all: waiting); EmptyNote(empty).padding(.top, 10) }
            } else {
                // Del que enseña más al que enseña uno: se queda el primero que cabe. Más de 14 no caben en ningún iPhone.
                ViewThatFits(in: .vertical) {
                    ForEach((1...min(n, 14)).reversed(), id: \.self) { k in
                        VStack(alignment: .leading, spacing: 0) {
                            title(all: k < n || waiting)
                            ChargeList(Array(m.charges.prefix(k)), categories: m.categories, cards: m.cards, mode: mode) { path.append(.pago($0.id)) }
                        }
                    }
                }
            }
        }
        .frame(maxHeight: .infinity, alignment: .top).padding(.top, 24)
    }

    private func title(all: Bool) -> some View {
        HStack(spacing: 12) {
            SectionTitle("Movimientos")
            if all {
                Button { path.append(.historial(filter)) } label: {
                    HStack(spacing: 2) { Text("Ver todos").font(DipperFont.label(15)); IconView(.chevron, size: 16) }
                        .foregroundStyle(Theme.ink).fixedSize().padding(.vertical, 12).contentShape(Rectangle()).padding(.vertical, -12)
                }
                .buttonStyle(PressStyle())
            }
        }
    }
}

/// Ver tarjeta (public/js/views/ver-tarjeta.js).
struct VerTarjetaView: View {
    let id: Int
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(Olas.self) private var olas
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let month = selection.month
        VStack(alignment: .leading, spacing: 0) {
            TopBar("Tarjeta", onBack: { dismiss() }) { RoundButton(.edit) { path.append(.tarjetaForm(id)) }.accessibilityLabel("Editar tarjeta") }
            Loadable(cached: { data.cached(month: month, card: id) }, load: { try await data.loadMonth(month, card: id) }, id: month ?? "now") { m in
                if let card = m.card(id) { content(m, card) } else { ErrorText("Esa tarjeta ya no existe.").padding(.top, 8) }
            }
        }
        .detalle().detrasDeLasOlas()
    }

    private func content(_ m: MonthResponse, _ card: Card) -> some View {
        let shares = Dictionary((card.byCategory ?? []).map { ($0.categoryId, $0.spentCents) }, uniquingKeysWith: +)
        let used = m.categories.filter { (shares[$0.id] ?? 0) != 0 }
        return VStack(alignment: .leading, spacing: 0) {
            PaymentCard(card, badge: (card.walletName ?? "").isEmpty ? nil : "Apple Pay activo").cardIn().padding(.top, 8)
            Text("con esta tarjeta en \(Format.monthLabel(m.month))").font(DipperFont.body(15)).foregroundStyle(Theme.muted).padding(.top, 16)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(Format.eurosInt(card.spentCents ?? 0)).font(.dipper(64, .heavy)).tracking(-2.5)
                Text("€").font(.dipper(28, .bold))
                Text("\(card.percentOfTotal ?? 0) % de lo gastado").font(DipperFont.label(15)).padding(.leading, 8)
            }
            .foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.6).frame(height: 64)
            if !used.isEmpty {
                SectionTitle("En qué la has usado").padding(.top, 24)
                ScrollView(.horizontal) {
                    HStack(spacing: 10) { ForEach(used) { c in tile(c, shares[c.id] ?? 0, month: selection.month) } }.padding(.vertical, 2)
                }
                .scrollIndicators(.hidden).edgeToEdgeRow().padding(.top, 8)
            }
            Movimientos(m: m, mode: .category, empty: "Todavía no hay pagos con esta tarjeta este mes.", filter: .card(id), path: $path)
        }
    }

    private func tile(_ c: DipperKit.Category, _ cents: Int, month: String?) -> some View {
        Button {
            Task { _ = try? await data.loadMonth(month, category: c.id) }
            olas.open(c) { path.append(.categoria(c.id)) }
        } label: {
            LiquidBox(color: c.color, fraction: cents <= 0 ? 0 : c.hasBudget ? Double(cents) / Double(c.budgetCents) : 1, borderColor: Theme.line) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(c.name).font(DipperFont.label(13)).lineLimit(2).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Text("\(Format.eurosInt(cents)) €").font(DipperFont.title(22)).tracking(-0.5).lineLimit(1).minimumScaleFactor(0.7)
                }
                .foregroundStyle(Theme.ink).padding(.horizontal, 12).padding(.vertical, 10)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
            .frame(width: 112, height: 96)
        }
        .buttonStyle(PressStyle())
    }
}

/// Ver categoría (public/js/views/ver-categoria.js). Entra y sale con olas de su color.
struct VerCategoriaView: View {
    let id: Int
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(Olas.self) private var olas

    var body: some View {
        let month = selection.month
        VStack(alignment: .leading, spacing: 0) {
            DetailBar(title: (data.cached(month: month, category: id) ?? data.cached(month: month))?.category(id)?.name, onBack: back) {
                RoundButton(.edit) { path.append(.categoriaForm(id)) }.accessibilityLabel("Editar categoría")
            }
            Loadable(cached: { data.cached(month: month, category: id) }, load: { try await data.loadMonth(month, category: id) }, id: month ?? "now") { m in
                if let c = m.category(id) { content(m, c) } else { ErrorText("Esa categoría ya no existe.").padding(.top, 8) }
            }
        }
        .detalle()
    }

    private func back() { olas.close(id) { if !path.isEmpty { path.removeLast() } } }

    private func content(_ m: MonthResponse, _ c: DipperKit.Category) -> some View {
        let shares = Dictionary((c.byCard ?? []).map { ($0.cardId, $0.spentCents) }, uniquingKeysWith: +)
        let used = m.cards.filter { (shares[$0.id] ?? 0) != 0 }
        return VStack(alignment: .leading, spacing: 0) {
            header(m, c).padding(.top, 8)
            if let warning = c.warning(in: m) {
                HStack(spacing: 8) {
                    IconView(.alert, size: 18)
                    Text(warning).font(DipperFont.label(14)).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .foregroundStyle(Theme.ink).padding(.horizontal, 16).padding(.vertical, 10)
                .background(Color(hex: 0xFFC2A1), in: RoundedRectangle(cornerRadius: 20))
                .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel().padding(.top, 12)
            }
            if !used.isEmpty {
                SectionTitle("Por tarjeta").padding(.top, 24)
                FlowLayout(spacing: 8) {
                    ForEach(used) { k in
                        Button { path.append(.tarjeta(k.id)) } label: {
                            HStack(spacing: 8) {
                                Circle().fill(Color(hexString: k.color)).frame(width: 16, height: 16).overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                                Text("\(k.name) · \(Format.eurosInt(shares[k.id] ?? 0)) €").font(DipperFont.label(15)).lineLimit(1)
                            }
                            .foregroundStyle(Theme.ink).padding(.leading, 10).padding(.trailing, 14).frame(height: 44)
                            .background(Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(.top, 8)
            }
            Movimientos(m: m, mode: .card, empty: "Todavía no hay pagos en esta categoría este mes.", filter: .category(id), path: $path)
        }
    }

    /// Igual que en Inicio: en grande lo que queda; sin presupuesto, lo gastado.
    private func header(_ m: MonthResponse, _ c: DipperKit.Category) -> some View {
        let amount = Format.eurosInt(c.shownCents)
        return LiquidBox(color: c.color, fraction: c.level, radius: 28, borderColor: Theme.line) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    IconView(category: c.icon, size: 34, stroke: 2)
                    Spacer()
                    Text(c.budgetText).font(DipperFont.label(16))
                }
                Spacer(minLength: 0)
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(amount).font(.dipper(amount.count > 5 ? 54 : 64, .heavy)).tracking(-2.5)
                    Text("€").font(.dipper(30, .bold))
                    if let word = c.word { AmountWord(word, over: c.isOver, size: 15, figure: 64, h: 12, v: 5) }
                }
                .lineLimit(1).frame(height: 64)
                Text(c.spentText(in: m)).font(DipperFont.label(16))
            }
            .foregroundStyle(Theme.ink).padding(.horizontal, 18).padding(.vertical, 14).padding(Theme.lineWidth)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        .frame(height: 164)
    }
}

private extension View {
    /// Pantalla de detalle que cabe entera: márgenes de 20 y, abajo, 16 o la zona de gestos del iPhone.
    func detalle() -> some View {
        padding(.horizontal, 20).padding(.bottom, max(0, 16 - Pantalla.insets.bottom))
            .frame(maxWidth: 480, maxHeight: .infinity, alignment: .top).frame(maxWidth: .infinity)
            .background(Theme.bg.ignoresSafeArea())
    }
}

/// Pastillas que saltan de línea cuando no caben.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        arrange(proposal.width ?? 320, subviews).size
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (i, f) in arrange(bounds.width, subviews).frames.enumerated() {
            subviews[i].place(at: CGPoint(x: bounds.minX + f.minX, y: bounds.minY + f.minY), proposal: .unspecified)
        }
    }
    private func arrange(_ width: CGFloat, _ subviews: Subviews) -> (size: CGSize, frames: [CGRect]) {
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, frames: [CGRect] = []
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x > 0, x + sz.width > width { x = 0; y += rowH + spacing; rowH = 0 }
            frames.append(CGRect(origin: CGPoint(x: x, y: y), size: sz))
            x += sz.width + spacing; rowH = max(rowH, sz.height)
        }
        return (CGSize(width: width, height: y + rowH), frames)
    }
}
