import SwiftUI
import DipperKit

struct InicioView: View {
    let user: User
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection

    var body: some View {
        let month = selection.month
        Loadable(cached: { data.cached(month: month) }, load: { try await data.loadMonth(month) }, id: month ?? "now") { m in
            InicioContent(m: m, path: $path)
        }
        .background(Theme.bg.ignoresSafeArea())
        .refreshable { _ = try? await data.loadMonth(month) }
    }
}

private struct InicioContent: View {
    let m: MonthResponse
    @Binding var path: [Route]
    @Environment(MonthSelection.self) private var selection
    @State private var fanOpen = false
    @State private var newExpense = false
    @State private var localOrder: [Int]?
    @Environment(DataStore.self) private var data

    private var fraction: Double { m.monthlyBudgetCents > 0 ? Double(m.totalCents) / Double(m.monthlyBudgetCents) : 0 }

    var body: some View {
        VStack(spacing: 0) {
            topBar.padding(.horizontal, 20)
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    SegmentBar(fraction: fraction)
                    fan
                    categoryGrid
                    Color.clear.frame(height: 90)
                }
                .padding(.horizontal, 20).padding(.top, 8)
            }
            .scrollIndicators(.hidden)
        }
        .overlay(alignment: .bottom) { bottomBar }
        .fullScreenCover(isPresented: $newExpense) { NuevoGastoView() }
    }

    // MARK: Barra: ‹ mes › y a la derecha Historial, Presupuesto y Ajustes
    private var topBar: some View {
        HStack(spacing: 8) {
            Button { selection.month = Format.shiftMonth(m.month, by: -1) } label: { IconView(.back).frame(width: 36, height: 44) }
            Text(Format.monthLabel(m.month)).font(DipperFont.title(20)).tracking(-0.3).foregroundStyle(Theme.ink).frame(minWidth: 96)
            Button { selection.month = Format.shiftMonth(m.month, by: 1) } label: { IconView(.forward).frame(width: 36, height: 44) }
                .disabled(m.month >= m.latest).opacity(m.month >= m.latest ? 0.3 : 1)
            Spacer()
            RoundButton(.clock) { path.append(.historial) }
            RoundButton(.sliders) { path.append(.presupuesto) }
            RoundButton(.gear, dashed: true) { path.append(.ajustes) }
        }
        .foregroundStyle(Theme.ink)
        .buttonStyle(PressStyle())
        .frame(height: 52)
    }

    // MARK: Total del mes y lo que queda
    private var header: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("gastado en \(Format.monthLabel(m.month))").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(Format.eurosInt(m.totalCents)).font(.system(size: 80, weight: .heavy)).tracking(-3).minimumScaleFactor(0.5).lineLimit(1)
                Text("€").font(.system(size: 32, weight: .bold))
            }
            .foregroundStyle(Theme.ink)
            Text(m.leftCents >= 0 ? "quedan \(Format.eurosInt(m.leftCents)) € de aire" : "te pasaste \(Format.eurosInt(-m.leftCents)) €")
                .font(DipperFont.title(17)).foregroundStyle(m.leftCents >= 0 ? Theme.ink : Theme.danger)
        }
    }

    // MARK: Abanico de tarjetas (la de más gasto delante; al tocar se despliegan)
    private var sortedCards: [Card] { m.cards.sorted { ($0.spentCents ?? 0) > ($1.spentCents ?? 0) } }

    @ViewBuilder private var fan: some View {
        if m.cards.isEmpty {
            RoundedRectangle(cornerRadius: 20).stroke(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4]))
                .frame(height: 96).overlay(Text("Añadir tu primera tarjeta").font(DipperFont.body(15)).foregroundStyle(Theme.muted))
        } else if fanOpen {
            ScrollView(.horizontal) {
                HStack(spacing: 12) {
                    ForEach(sortedCards) { c in
                        PaymentCard(c, spentCents: c.spentCents).onTapGesture { fanOpen = false; path.append(.tarjeta(c.id)) }
                    }
                }
            }
            .scrollIndicators(.hidden).scrollTargetBehavior(.viewAligned)
            .overlay(alignment: .topTrailing) { Color.clear.frame(width: 1, height: 1) }
            .onTapGesture { fanOpen = false }
        } else {
            let step = sortedCards.count > 1 ? min(60, max(26, (UIScreen.main.bounds.width - 40 - 204) / CGFloat(sortedCards.count - 1))) : 0
            ZStack(alignment: .leading) {
                ForEach(Array(sortedCards.enumerated().reversed()), id: \.element.id) { i, c in
                    PaymentCard(c, spentCents: c.spentCents)
                        .shadow(color: Theme.ink.opacity(0.14), radius: 6, x: 6)
                        .offset(x: CGFloat(i) * step)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .onTapGesture { withAnimation(.spring(response: 0.6, dampingFraction: 0.7)) { fanOpen = true } }
        }
    }

    // MARK: Categorías con líquido
    private var categoryGrid: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
            ForEach(ordered) { cat in
                let spent = cat.spentCents ?? 0
                let over = cat.budgetCents > 0 && spent > cat.budgetCents
                Button { path.append(.categoria(cat.id)) } label: {
                    LiquidBox(color: Color(hexString: cat.color), fraction: cat.budgetCents > 0 ? Double(spent) / Double(cat.budgetCents) : 0) {
                        VStack(alignment: .leading, spacing: 0) {
                            HStack(alignment: .top) {
                                CategoryCircle(cat, size: 32)
                                Spacer()
                                if over { Pill("+\(Format.eurosInt(spent - cat.budgetCents)) €", fill: Theme.ink).colorScheme(.dark) }
                            }
                            Spacer(minLength: 8)
                            Text(cat.name).font(DipperFont.label(15)).foregroundStyle(Theme.ink).lineLimit(1)
                            Text(Format.eurosInt(spent)).font(DipperFont.title(25)).foregroundStyle(Theme.ink)
                            Text("de \(Format.eurosInt(cat.budgetCents))").font(DipperFont.body(13)).foregroundStyle(Theme.muted)
                        }
                        .padding(.horizontal, 10).padding(.vertical, 8)
                        .frame(maxWidth: .infinity, minHeight: 112, alignment: .leading)
                    }
                }
                .buttonStyle(PressStyle())
                // Mantener pulsada una categoría y arrastrarla la cambia de sitio; el orden se guarda entero.
                .draggable(String(cat.id))
                .dropDestination(for: String.self) { items, _ in
                    guard let from = items.first.flatMap(Int.init) else { return false }
                    move(from, before: cat.id)
                    return true
                }
            }
        }
    }

    private var ordered: [DipperKit.Category] {
        guard let localOrder else { return m.categories }
        let byId = Dictionary(uniqueKeysWithValues: m.categories.map { ($0.id, $0) })
        let known = localOrder.compactMap { byId[$0] }
        return known.count == m.categories.count ? known : m.categories
    }

    private func move(_ id: Int, before target: Int) {
        var ids = ordered.map(\.id)
        guard id != target, let from = ids.firstIndex(of: id) else { return }
        ids.remove(at: from)
        ids.insert(id, at: ids.firstIndex(of: target) ?? ids.endIndex)
        withAnimation(.spring(response: 0.42, dampingFraction: 0.7)) { localOrder = ids }
        Task { try? await data.reorderCategories(ids) }
    }

    // MARK: Abajo: por revisar y +
    private var bottomBar: some View {
        HStack(spacing: 12) {
            Button { path.append(.porRevisar) } label: {
                HStack(spacing: 10) {
                    Dots(size: 18)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(m.pendingCount > 0 ? "\(m.pendingCount) por revisar" : "Nada por revisar").font(DipperFont.title(16))
                        if m.pendingCount > 0 { Text("Pagos nuevos sin categoría").font(DipperFont.body(13)).foregroundStyle(Theme.muted) }
                    }
                    .foregroundStyle(Theme.ink)
                    Spacer()
                }
                .padding(.horizontal, 14).frame(height: 64)
                .background(Theme.bg, in: RoundedRectangle(cornerRadius: 20))
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
            }
            .buttonStyle(PressStyle())
            Button { newExpense = true } label: {
                IconView(.plus, size: 28).foregroundStyle(Theme.ink).frame(width: 64, height: 64)
                    .background(Theme.lima, in: Circle()).overlay(Circle().stroke(Theme.line, lineWidth: Theme.lineWidth))
            }
            .buttonStyle(PressStyle()).accessibilityLabel("Nuevo gasto")
        }
        .padding(.horizontal, 20).padding(.top, 10).padding(.bottom, 8)
        .background(LinearGradient(colors: [Theme.bg.opacity(0), Theme.bg], startPoint: .top, endPoint: .init(x: 0.5, y: 0.35)))
    }
}
