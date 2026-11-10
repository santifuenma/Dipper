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
            VStack(alignment: .leading, spacing: 14) {
                TopBar("Tarjeta", onBack: { dismiss() })
                Loadable(cached: { data.cached(month: month, card: id) }, load: { try await data.loadMonth(month, card: id) }, id: "\(month ?? "")") { m in
                    if let card = m.card(id) {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 14) {
                                PaymentCard(card, large: true)
                                if let w = card.walletName, !w.isEmpty { Pill("Apple Pay activo") { IconView(.applePay, size: 14) } }
                                Text("con esta tarjeta en \(Format.monthLabel(m.month))").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                                Text(Format.eurosInt(card.spentCents ?? 0) + " €").font(.system(size: 64, weight: .heavy)).tracking(-2).foregroundStyle(Theme.ink).minimumScaleFactor(0.5).lineLimit(1)
                                Text("\(card.percentOfTotal ?? 0) % de lo gastado").font(DipperFont.title(16)).foregroundStyle(Theme.ink)

                                let shares = card.byCategory ?? []
                                if shares.isEmpty {
                                    Text("Todavía no hay pagos con esta tarjeta este mes.").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                                } else {
                                    SectionLabel("Su parte de cada categoría")
                                    ScrollView(.horizontal) {
                                        HStack(spacing: 8) {
                                            ForEach(shares, id: \.categoryId) { s in
                                                if let cat = m.category(s.categoryId) {
                                                    LiquidBox(color: Color(hexString: cat.color), fraction: cat.budgetCents > 0 ? Double(s.spentCents) / Double(cat.budgetCents) : 0) {
                                                        VStack(alignment: .leading) {
                                                            Text(cat.name).font(DipperFont.label(13)).lineLimit(1)
                                                            Spacer()
                                                            Text(Format.eurosInt(s.spentCents)).font(DipperFont.title(22))
                                                        }
                                                        .foregroundStyle(Theme.ink).padding(10).frame(width: 112, height: 96, alignment: .leading)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    .scrollIndicators(.hidden)
                                    SectionLabel("Movimientos")
                                    ChargeList(Array(m.charges.prefix(5))) { c in
                                        Button { path.append(.pago(c.id)) } label: { ChargeRow(c, category: m.category(c.categoryId), card: card, mode: .category) }.buttonStyle(.plain)
                                    }
                                    Button("Ver todos los movimientos") { path.append(.movimientos(card: id, category: nil)) }.buttonStyle(WideButtonStyle(.white))
                                }
                            }
                        }
                        .scrollIndicators(.hidden)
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
            VStack(alignment: .leading, spacing: 14) {
                Loadable(cached: { data.cached(month: month, category: id) }, load: { try await data.loadMonth(month, category: id) }, id: "\(month ?? "")") { m in
                    if let cat = m.category(id) {
                        let spent = cat.spentCents ?? 0
                        let left = cat.leftCents ?? cat.budgetCents
                        VStack(alignment: .leading, spacing: 14) {
                            TopBar(cat.name, onBack: { dismiss() })
                            ScrollView {
                                VStack(alignment: .leading, spacing: 14) {
                                    LiquidBox(color: Color(hexString: cat.color), fraction: cat.budgetCents > 0 ? Double(spent) / Double(cat.budgetCents) : 0, radius: 28, borderColor: Theme.line) {
                                        VStack(alignment: .leading, spacing: 4) {
                                            HStack { IconView(category: cat.icon, size: 34); Spacer()
                                                if cat.budgetCents > 0 { Pill(left >= 0 ? "quedan \(Format.eurosInt(left)) €" : "te pasas \(Format.eurosInt(-left)) €") } }
                                            Spacer()
                                            HStack(alignment: .firstTextBaseline, spacing: 4) {
                                                Text(Format.eurosInt(spent)).font(.system(size: 64, weight: .heavy)).tracking(-2)
                                                Text("€").font(.system(size: 30, weight: .bold))
                                            }
                                            Text("de \(Format.eurosInt(cat.budgetCents)) € este mes").font(DipperFont.title(16))
                                        }
                                        .foregroundStyle(Theme.ink).padding(18).frame(maxWidth: .infinity, minHeight: 164, alignment: .leading)
                                    }
                                    if m.isCurrent, cat.budgetCents > 0 { paceNotice(cat, daysLeft: m.daysLeft, left: left) }

                                    let shares = cat.byCard ?? []
                                    if !shares.isEmpty {
                                        SectionLabel("Por tarjeta")
                                        FlowRow {
                                            ForEach(shares, id: \.cardId) { s in
                                                if let card = m.card(s.cardId) {
                                                    Pill("\(card.name) · \(Format.eurosInt(s.spentCents)) €") {
                                                        Circle().fill(Color(hexString: card.color)).frame(width: 10, height: 10).overlay(Circle().stroke(Theme.ink.opacity(0.3), lineWidth: 1))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    if m.charges.isEmpty {
                                        Text("Todavía no hay pagos en esta categoría este mes.").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                                    } else {
                                        SectionLabel("Movimientos")
                                        ChargeList(Array(m.charges.prefix(5))) { c in
                                            Button { path.append(.pago(c.id)) } label: { ChargeRow(c, category: cat, card: m.card(c.cardId), mode: .card) }.buttonStyle(.plain)
                                        }
                                        Button("Ver todos los movimientos") { path.append(.movimientos(card: nil, category: id)) }.buttonStyle(WideButtonStyle(.white))
                                    }
                                }
                            }
                            .scrollIndicators(.hidden)
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder private func paceNotice(_ cat: DipperKit.Category, daysLeft: Int, left: Int) -> some View {
        let text: String? = left < 0 ? "Te has pasado \(Format.eurosInt(-left)) € este mes."
            : daysLeft <= 0 ? "Último día del mes. Te quedan \(Format.eurosInt(left)) €."
            : cat.perDayCents.map { "Te quedan \(daysLeft) días. Para llegar a fin de mes, tocan unos \(Format.euros($0)) al día." }
        if let text {
            HStack(spacing: 10) {
                IconView(.clock, size: 20)
                Text(text).font(DipperFont.body(15)).fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(Theme.ink).padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 20).stroke(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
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
