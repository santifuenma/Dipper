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

/// Abanico de tarjetas: las mismas tarjetas se reparten con un paso que va del plegado (asoman por la derecha) al abierto (una al lado de otra).
/// `progress` es animable (0 = plegado, 1 = abierto), así que al desplegar cada tarjeta se desliza a su sitio con el rebote del muelle.
private struct FanLayout: Layout {
    var step: CGFloat
    var progress: CGFloat
    var animatableData: CGFloat { get { progress } set { progress = newValue } }
    private var spacing: CGFloat { step + (216 - step) * progress }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        CGSize(width: 204 + max(0, CGFloat(subviews.count) - 1) * spacing, height: 120)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (i, v) in subviews.enumerated() {
            v.place(at: CGPoint(x: bounds.minX + CGFloat(i) * spacing, y: bounds.minY), anchor: .topLeading, proposal: ProposedViewSize(width: 204, height: 120))
        }
    }
}

private struct InicioContent: View {
    let m: MonthResponse
    @Binding var path: [Route]
    @Environment(MonthSelection.self) private var selection
    @Environment(DataStore.self) private var data
    @Environment(\.zoomNamespace) private var zoomNS
    @State private var fanOpen = false
    @State private var newExpense = false
    @State private var localOrder: [Int]?

    private var fraction: Double { m.monthlyBudgetCents > 0 ? Double(m.totalCents) / Double(m.monthlyBudgetCents) : 0 }
    // Medidas de la PWA a 402×874 (docs/componentes.md): total = min(92, 10,8 % del alto de pantalla).
    private static let above: CGFloat = 330      // de la barra superior al principio de la rejilla de categorías
    private static let bottomBar: CGFloat = 71 + 12   // recuadro de "por revisar" + botón + (más bajos, sobre la zona del indicador de inicio) y un hueco para que no corte los recuadros

    var body: some View {
        GeometryReader { geo in
            VStack(spacing: 0) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        topBar.staggerIn(0, offset: -8).allowsHitTesting(!fanOpen)
                        header(screenHeight: geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom).staggerIn(1)
                        SegmentBar(fraction: fraction).padding(.top, 8)
                        fan.padding(.top, 14)
                        categoryGrid(available: geo.size.height - Self.above - Self.bottomBar).padding(.top, 14).allowsHitTesting(!fanOpen)
                    }
                    .padding(.horizontal, 20)
                    .contentShape(Rectangle())
                    .onTapGesture { if fanOpen { toggleFan(false) } }
                }
                .scrollIndicators(.hidden)
                bottomBar.allowsHitTesting(!fanOpen)
                    .overlay { if fanOpen { Color.clear.contentShape(Rectangle()).onTapGesture { toggleFan(false) } } }
            }
        }
        .fullScreenCover(isPresented: $newExpense) { NuevoGastoView() }
        #if DEBUG
        .onAppear { if ProcessInfo.processInfo.arguments.contains("nuevoGasto") { newExpense = true } }
        #endif
    }

    // MARK: Barra: ‹ mes › y a la derecha Historial, Presupuesto y Ajustes
    private var topBar: some View {
        HStack(spacing: 0) {
            Button { selection.month = Format.shiftMonth(m.month, by: -1) } label: { IconView(.back).frame(width: 44, height: 44) }
                .offset(x: -12).padding(.trailing, -12)
            Text(Format.monthLabel(m.month)).font(DipperFont.title(20)).tracking(-0.3).foregroundStyle(Theme.ink).padding(.leading, 2)
            Button { selection.month = Format.shiftMonth(m.month, by: 1) } label: { IconView(.forward).frame(width: 44, height: 44) }
                .disabled(m.month >= m.latest).opacity(m.month >= m.latest ? 0.3 : 1).padding(.leading, 2)
            Spacer(minLength: 8)
            HStack(spacing: 8) {
                RoundButton(.clock) { path.append(.historial) }
                RoundButton(.sliders) { path.append(.presupuesto) }
                RoundButton(.gear, dashed: true) { path.append(.ajustes) }
            }
        }
        .foregroundStyle(Theme.ink)
        .buttonStyle(PressStyle())
        .frame(height: 44)
    }

    // MARK: Total del mes y lo que queda
    private func header(screenHeight: CGFloat) -> some View {
        let size = min(84, screenHeight * 0.1)
        return VStack(alignment: .leading, spacing: 0) {
            Text("gastado en \(Format.monthLabel(m.month))").font(DipperFont.body(15)).foregroundStyle(Theme.muted).frame(height: 18).padding(.top, 2)
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                CountUp(m.totalCents) { Format.eurosInt($0) }.font(.dipper(size, .heavy)).tracking(-size * 0.03).minimumScaleFactor(0.5).lineLimit(1)
                Text("€").font(.dipper(size * 0.41, .bold))
            }
            .foregroundStyle(Theme.ink)
            .frame(height: size * 0.86, alignment: .bottom)
            .padding(.top, 0)
            CountUp(m.leftCents) { $0 >= 0 ? "quedan \(Format.eurosInt($0)) € de aire" : "te pasaste \(Format.eurosInt(-$0)) €" }
                .font(DipperFont.title(17)).foregroundStyle(m.leftCents >= 0 ? Theme.ink : Theme.danger).frame(height: 22).padding(.top, 2)
        }
    }

    // MARK: Abanico de tarjetas (la de más gasto delante; al tocar se despliegan)
    private var sortedCards: [Card] { m.cards.sorted { ($0.spentCents ?? 0) > ($1.spentCents ?? 0) } }

    @ViewBuilder private var fan: some View {
        if m.cards.isEmpty {
            RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4]))
                .frame(height: 96).overlay(Text("Añadir tu primera tarjeta").font(DipperFont.body(15)).foregroundStyle(Theme.muted))
        } else {
            // Plegadas: las demás asoman por la derecha repartidas hasta el borde (mínimo 26 cada una). Al tocar se despliegan en fila
            // deslizable; tocar fuera (o una tarjeta) las pliega.
            let step = sortedCards.count > 1 ? max(26, (UIScreen.main.bounds.width - 40 - 204) / CGFloat(sortedCards.count - 1)) : 0
            ScrollView(.horizontal) {
                FanLayout(step: step, progress: fanOpen ? 1 : 0) {
                    ForEach(Array(sortedCards.enumerated()), id: \.element.id) { i, c in
                        PaymentCard(c, spentCents: c.spentCents)
                            .shadow(color: Theme.ink.opacity(fanOpen ? 0 : 0.14), radius: 6, x: 6)
                            .zoomSource("card\(c.id)", zoomNS)
                            .staggerIn(sortedCards.count - 1 - i, step: 0.07, offset: 0, scale: 0.85)
                            .zIndex(Double(sortedCards.count - i))
                            .onTapGesture {
                                if fanOpen { fanOpen = false; path.append(.tarjeta(c.id)) }
                                else { toggleFan(true) }
                            }
                    }
                }
            }
            .scrollIndicators(.hidden).scrollDisabled(!fanOpen).edgeToEdgeRow()
            .frame(height: 120)
        }
    }

    private func toggleFan(_ open: Bool) {
        withAnimation(.spring(response: 0.62, dampingFraction: 0.68)) { fanOpen = open }
    }

    // MARK: Categorías con líquido: las filas reparten el alto libre (mínimo 84), sin scroll si caben
    private func categoryGrid(available: CGFloat) -> some View {
        let rows = (ordered.count + 1) / 2
        let rowH = max(84, (available - CGFloat(max(0, rows - 1)) * 8) / CGFloat(max(1, rows)))
        return LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
            ForEach(Array(ordered.enumerated()), id: \.element.id) { i, cat in tile(cat, height: rowH).staggerIn(i + 2, step: 0.05, offset: 22, scale: 0.92) }
        }
    }

    private func tile(_ cat: DipperKit.Category, height: CGFloat) -> some View {
        let spent = cat.spentCents ?? 0
        let over = cat.budgetCents > 0 && spent > cat.budgetCents
        return LiquidBox(color: Color(hexString: cat.color), fraction: cat.budgetCents > 0 ? Double(spent) / Double(cat.budgetCents) : 0) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    CategoryCircle(cat, size: 32)
                    Spacer()
                    if over { Pill("+\(Format.eurosInt(spent - cat.budgetCents)) €", fill: Theme.ink).colorScheme(.dark) }
                }
                Spacer(minLength: 0)
                Text(cat.name).font(DipperFont.label(15)).foregroundStyle(Theme.ink).lineLimit(1)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    CountUp(spent) { "\(Format.eurosInt($0)) €" }.font(DipperFont.title(25)).foregroundStyle(Theme.ink)
                    Text("de \(Format.eurosInt(cat.budgetCents))").font(DipperFont.body(13)).foregroundStyle(Theme.muted)
                }
            }
            .padding(.leading, 12).padding(.trailing, 12).padding(.top, 8).padding(.bottom, 10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        .frame(height: height)
        // Un toque abre la categoría; mantener pulsada y arrastrar la cambia de sitio (el orden se guarda entero).
        // onTapGesture y no Button: un Button con .draggable se come el toque.
        .wobble(over)
        .zoomSource("cat\(cat.id)", zoomNS)
        .contentShape(RoundedRectangle(cornerRadius: 20))
        .onTapGesture { path.append(.categoria(cat.id)) }
        .accessibilityAddTraits(.isButton)
        .draggable(String(cat.id))
        .dropDestination(for: String.self) { items, _ in
            guard let from = items.first.flatMap(Int.init) else { return false }
            move(from, before: cat.id)
            return true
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
                HStack(spacing: 12) {
                    Dots(size: 24, ring: Theme.bg, center: 0xCDB6FF)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(m.pendingCount > 0 ? "\(m.pendingCount) por revisar" : "Nada por revisar").font(DipperFont.title(17))
                        if m.pendingCount > 0 { Text("Pagos nuevos sin categoría").font(DipperFont.text(13)).foregroundStyle(Theme.muted) }
                    }
                    .foregroundStyle(Theme.ink)
                    Spacer()
                }
                .padding(.horizontal, 14).frame(height: 64)
                .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
            }
            .buttonStyle(PressStyle())
            Button { newExpense = true } label: {
                IconView(.plus, size: 28).foregroundStyle(Theme.ink).frame(width: 64, height: 64)
                    .background(Theme.lima, in: Circle()).overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
            }
            .buttonStyle(PressStyle()).accessibilityLabel("Nuevo gasto")
        }
        .staggerIn(9, step: 0.05, offset: 24)
        .padding(.horizontal, 20).padding(.top, 10).padding(.bottom, -3)   // algo más abajo que el margen estándar (~31 pt del borde)
        .background(Theme.bg.ignoresSafeArea(edges: .bottom))
    }
}
