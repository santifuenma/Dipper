import SwiftUI
import DipperKit

struct VerTarjetaView: View {
    let id: Int
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let month = selection.month
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Tarjeta", onBack: { dismiss() }) { RoundButton(.edit) { path.append(.tarjetaForm(id)) } }
                Loadable(cached: { data.cached(month: month, card: id) }, load: { try await data.loadMonth(month, card: id) }, id: "\(month ?? "")") { m in
                    if let card = m.card(id) {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 0) {
                                let hasWallet = !(card.walletName ?? "").isEmpty
                                PaymentCard(card, large: true, badge: hasWallet ? "Apple Pay activo" : nil).cardIn().padding(.top, 8)
                                Text("con esta tarjeta en \(Format.monthLabel(m.month))").font(DipperFont.body(15)).foregroundStyle(Theme.muted).padding(.top, 14)
                                HStack(alignment: .lastTextBaseline, spacing: 0) {
                                    Text(Format.eurosInt(card.spentCents ?? 0)).font(.dipper(64, .heavy)).tracking(-2.5)
                                    Text("€").font(.dipper(28, .bold)).padding(.leading, 2)
                                    Text("\(card.percentOfTotal ?? 0) % de lo gastado").font(DipperFont.label(15)).padding(.leading, 13)
                                }
                                .foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.6)

                                let shares = card.byCategory ?? []
                                if shares.isEmpty {
                                    EmptyNote("Todavía no hay pagos con esta tarjeta este mes.").padding(.top, 16)
                                } else {
                                    SectionTitle("Su parte de cada categoría").padding(.top, 14)
                                    ScrollView(.horizontal) {
                                        HStack(spacing: 10) {
                                            ForEach(Array(shares.enumerated()), id: \.element.categoryId) { idx, s in
                                                if let cat = m.category(s.categoryId) {
                                                    LiquidBox(color: Color(hexString: cat.color), fraction: cat.budgetCents > 0 ? Double(s.spentCents) / Double(cat.budgetCents) : 0) {
                                                        VStack(alignment: .leading, spacing: 0) {
                                                            Text(cat.name).font(DipperFont.label(13)).lineLimit(1).minimumScaleFactor(0.8)
                                                            Spacer(minLength: 0)
                                                            Text(Format.eurosInt(s.spentCents) + " €").font(DipperFont.title(22)).tracking(-0.5)
                                                        }
                                                        .foregroundStyle(Theme.ink).padding(.horizontal, 14).padding(.top, 11).padding(.bottom, 10)
                                                        .frame(width: 112, height: 96, alignment: .leading)
                                                    }
                                                    .staggerIn(idx, step: 0.07, offset: 0, scale: 0.8)
                                                }
                                            }
                                        }
                                    }
                                    .scrollIndicators(.hidden).edgeToEdgeRow().padding(.top, 10)
                                    SectionTitle("Movimientos").padding(.top, 18)
                                    ChargeList(Array(m.charges.prefix(5))) { c in
                                        Button { path.append(.pago(c.id)) } label: { ChargeRow(c, category: m.category(c.categoryId), card: card, mode: .category) }.buttonStyle(.plain)
                                    }
                                    .padding(.top, 9)
                                    Button("Ver todos los movimientos") { path.append(.movimientos(card: id, category: nil)) }
                                        .buttonStyle(WideButtonStyle(.white)).padding(.top, 14)
                                }
                            }
                            .padding(.bottom, 8)
                        }
                        .scrollIndicators(.hidden).edgeToEdgeScroll()
                    }
                }
            }
        }
    }
}

struct VerCategoriaView: View {
    let id: Int
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let month = selection.month
        Screen {
            Loadable(cached: { data.cached(month: month, category: id) }, load: { try await data.loadMonth(month, category: id) }, id: "\(month ?? "")") { m in
                if let cat = m.category(id) {
                    let spent = cat.spentCents ?? 0
                    let left = cat.leftCents ?? cat.budgetCents
                    VStack(alignment: .leading, spacing: 0) {
                        TopBar(cat.name, onBack: { dismiss() }) { RoundButton(.edit) { path.append(.categoriaForm(id)) } }
                        ScrollView {
                            VStack(alignment: .leading, spacing: 0) {
                                LiquidBox(color: Color(hexString: cat.color), fraction: cat.budgetCents > 0 ? Double(spent) / Double(cat.budgetCents) : 0, radius: 28, borderColor: Theme.line) {
                                    VStack(alignment: .leading, spacing: 0) {
                                        HStack(alignment: .top) {
                                            IconView(category: cat.icon, size: 34)
                                            Spacer()
                                            if cat.budgetCents > 0 { Pill(left >= 0 ? "quedan \(Format.eurosInt(left)) €" : "te pasas \(Format.eurosInt(-left)) €", dark: true) }
                                        }
                                        Spacer(minLength: 0)
                                        HStack(alignment: .lastTextBaseline, spacing: 7) {
                                            Text(Format.eurosInt(spent)).font(.dipper(64, .heavy)).tracking(-2.5)
                                            Text("€").font(.dipper(30, .bold))
                                        }
                                        Text("de \(Format.eurosInt(cat.budgetCents)) € este mes").font(DipperFont.label(16)).padding(.top, 2)
                                    }
                                    .foregroundStyle(Theme.ink).padding(EdgeInsets(top: 16, leading: 20, bottom: 15, trailing: 20))
                                    .frame(maxWidth: .infinity, minHeight: 164, maxHeight: 164, alignment: .leading)
                                }
                                .padding(.top, 8)
                                if m.isCurrent, cat.budgetCents > 0 { paceNotice(cat, daysLeft: m.daysLeft, left: left).padding(.top, 10) }

                                let shares = cat.byCard ?? []
                                if !shares.isEmpty {
                                    SectionTitle("Por tarjeta").padding(.top, 16)
                                    FlowLayout(spacing: 8) {
                                        ForEach(shares, id: \.cardId) { s in
                                            if let card = m.card(s.cardId) {
                                                Pill("\(card.name) · \(Format.eurosInt(s.spentCents)) €", large: true) {
                                                    Circle().fill(Color(hexString: card.color)).frame(width: 16, height: 16).overlay(Circle().strokeBorder(Theme.ink.opacity(0.3), lineWidth: 1))
                                                }
                                            }
                                        }
                                    }
                                    .padding(.top, 8)
                                }
                                if m.charges.isEmpty {
                                    EmptyNote("Todavía no hay pagos en esta categoría este mes.").padding(.top, 16)
                                } else {
                                    SectionTitle("Movimientos").padding(.top, 16)
                                    ChargeList(Array(m.charges.prefix(5))) { c in
                                        Button { path.append(.pago(c.id)) } label: { ChargeRow(c, category: cat, card: m.card(c.cardId), mode: .card) }.buttonStyle(.plain)
                                    }
                                    .padding(.top, 9)
                                    Button("Ver todos los movimientos") { path.append(.movimientos(card: nil, category: id)) }
                                        .buttonStyle(WideButtonStyle(.white)).padding(.top, 14)
                                }
                            }
                            .padding(.bottom, 8)
                        }
                        .scrollIndicators(.hidden).edgeToEdgeScroll()
                    }
                }
            }
        }
    }

    /// Aviso punteado con reloj: "Te quedan 20 días. Para llegar a fin de mes, tocan unos 15,79 € al día."
    @ViewBuilder private func paceNotice(_ cat: DipperKit.Category, daysLeft: Int, left: Int) -> some View {
        let text: Text? = left < 0 ? Text("Te has pasado \(Format.eurosInt(-left)) € este mes.")
            : daysLeft <= 0 ? Text("Último día del mes. Te quedan \(Format.eurosInt(left)) €.")
            : cat.perDayCents.map { Text("Te quedan \(daysLeft) días. Para llegar a fin de mes, tocan unos ") + Text("\(Format.euros($0)) al día").fontWeight(.heavy) + Text(".") }
        if let text {
            HStack(alignment: .top, spacing: 10) {
                IconView(.clock, size: 22)
                text.font(DipperFont.body(16)).fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(Theme.ink).padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
        }
    }
}

/// Pastillas que saltan de línea cuando no caben.
struct FlowRow<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View { FlowLayout(spacing: 8) { content } }
}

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
