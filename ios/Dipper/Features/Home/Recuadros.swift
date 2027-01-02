import SwiftUI
import DipperKit

/// Las categorías de Inicio, de dos en dos, en el alto que queda. Con más de 6 no se encogen: se solapan, dejando ver el nombre y el importe,
/// y al tocarlas se abren en una rejilla con scroll. Mantener pulsada una y arrastrarla cambia el orden en toda la app.
struct Recuadros: View {
    let m: MonthResponse
    @Binding var open: Bool
    let unfolding: () -> Void
    @Binding var error: String
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(Olas.self) private var olas
    @Environment(\.accessibilityReduceMotion) private var reduce

    private struct Drag: Equatable { let id: Int; var move: CGSize }
    @GestureState(resetTransaction: Transaction(animation: Recuadros.back)) private var drag: Drag? = nil
    /// El sitio del que ha salido la que se arrastra.
    @State private var from = 0
    @State private var order: [Int]?
    /// Se ha levantado una: el toque que llega al soltarla no la abre. Es una clase porque se apunta durante el gesto y se lee al soltar,
    /// antes de que la pantalla se haya vuelto a dibujar.
    private final class Lift { var on = false, turn = 0 }
    @State private var lift = Lift()
    @State private var entered = false

    private static let gap: CGFloat = 8
    private static let back = Animation.timingCurve(0.3, 1.35, 0.5, 1, duration: 0.45)

    private var categories: [DipperKit.Category] {
        guard let order else { return m.categories }
        let byId = Dictionary(m.categories.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let known = order.compactMap { byId[$0] }
        return known.count == m.categories.count ? known : m.categories
    }

    /// Dónde va cada recuadro.
    private struct Plan {
        let stack: Bool, rows: Int, tile: CGSize, step: CGFloat, height: CGFloat
        init(count: Int, size: CGSize, open: Bool) {
            let gap = Recuadros.gap, width = max(0, (size.width - gap) / 2)
            stack = count > 6
            rows = max(1, (count + 1) / 2)
            if stack {
                let tall = max(84, ((size.height - 2 * gap) / 3).rounded(.down))
                tile = CGSize(width: width, height: tall)
                step = open ? tall + gap : max(52, (size.height - tall) / CGFloat(rows - 1))
                height = open ? CGFloat(rows) * (tall + gap) - gap : size.height
            } else {
                let lines = CGFloat(max(3, rows))
                let tall = max(72, (size.height - (lines - 1) * gap) / lines)
                tile = CGSize(width: width, height: tall)
                step = tall + gap
                height = size.height
            }
        }
        func spot(_ i: Int) -> CGPoint { CGPoint(x: i % 2 == 0 ? 0 : tile.width + Recuadros.gap, y: CGFloat(i / 2) * step) }
    }

    var body: some View {
        GeometryReader { geo in
            let plan = Plan(count: categories.count, size: geo.size, open: open)
            ScrollViewReader { proxy in
                ScrollView {
                    ZStack(alignment: .topLeading) {
                        Color.clear.frame(width: 1, height: 1).id("arriba")
                        ForEach(Array(categories.enumerated()), id: \.element.id) { i, c in tile(c, i, plan) }
                    }
                    .frame(width: geo.size.width, height: plan.height, alignment: .topLeading)
                }
                .scrollIndicators(.hidden).scrollDisabled(!plan.stack || !open || drag != nil).scrollClipDisabled(!plan.stack)
                .onChange(of: open) { _, now in if !now { proxy.scrollTo("arriba", anchor: .top) } }
            }
            .onChange(of: drag) { old, new in moved(old, new, plan) }
        }
        .onAppear { entered = true }
        .onChange(of: m.categories.map(\.id)) { order = nil }
        .sensoryFeedback(.impact(weight: .medium), trigger: drag?.id) { _, now in now != nil }
    }

    private func tile(_ c: DipperKit.Category, _ i: Int, _ plan: Plan) -> some View {
        let lifted = drag?.id == c.id, row = i / 2
        let spot = lifted ? plan.spot(from) : plan.spot(i)
        let covered = plan.stack && !open && row > 0
        let shadow = plan.stack && !open && row < plan.rows - 1
        return Button { tap(c, stack: plan.stack) } label: {
            Recuadro(category: c, month: m.month, covered: covered).frame(width: plan.tile.width, height: plan.tile.height)
        }
        .buttonStyle(PressStyle())
        .wobble(c.isOver && !lifted)
        .modifier(Brote(index: i, on: entered))
        .shadow(color: Color(hex: 0x1B1B1F, opacity: lifted ? 0.18 : shadow ? 0.12 : 0), radius: lifted ? 15 : 7, y: lifted ? 14 : 8)
        .scaleEffect(lifted ? 1.05 : 1)
        .animation(Self.back, value: lifted)
        .simultaneousGesture(hold(c.id), including: plan.stack && !open ? .subviews : .all)
        .offset(x: spot.x + (lifted ? drag?.move.width ?? 0 : 0), y: spot.y + (lifted ? drag?.move.height ?? 0 : 0))
        .animation(reduce ? nil : .timingCurve(0.3, 1.25, 0.5, 1, duration: 0.6).delay(Double(open ? row : plan.rows - 1 - row) * 0.035), value: open)
        .zIndex(lifted ? 2000 : Double(1000 - row))
        .accessibilityHint(plan.stack && !open ? "Abre todas las categorías" : "Ver sus pagos")
    }

    private func tap(_ c: DipperKit.Category, stack: Bool) {
        guard !lift.on else { return }
        // Apiladas, el primer toque solo las abre.
        if stack && !open { unfolding(); open = true; return }
        let month = selection.month
        Task { _ = try? await data.loadMonth(month, category: c.id) }   // los datos llegan mientras suben las olas
        olas.open(c) { path.append(.categoria(c.id)) }
    }

    private func hold(_ id: Int) -> some Gesture {
        LongPressGesture(minimumDuration: 0.35, maximumDistance: 8).sequenced(before: DragGesture(minimumDistance: 0, coordinateSpace: .global))
            .updating($drag) { value, state, _ in
                if case .second(true, let d) = value {
                    if state == nil { lift.on = true; lift.turn += 1 }
                    state = Drag(id: id, move: d?.translation ?? .zero)
                }
            }
    }

    private func moved(_ old: Drag?, _ new: Drag?, _ plan: Plan) {
        guard let new else {
            let turn = lift.turn
            Task {
                try? await Task.sleep(for: .seconds(0.4))
                if lift.turn == turn { lift.on = false }   // si no, ya se ha levantado otra
            }
            if let order, order != m.categories.map(\.id) { save(order) }
            return
        }
        var ids = categories.map(\.id)
        guard let at = ids.firstIndex(of: new.id) else { return }
        if old == nil { from = at }
        // El hueco más cercano a donde está ahora.
        let home = plan.spot(from)
        let x = home.x + new.move.width, y = home.y + new.move.height
        let best = ids.indices.min { hypot(plan.spot($0).x - x, plan.spot($0).y - y) < hypot(plan.spot($1).x - x, plan.spot($1).y - y) } ?? at
        guard best != at else { return }
        ids.remove(at: at)
        ids.insert(new.id, at: best)
        withAnimation(.timingCurve(0.3, 1.35, 0.5, 1, duration: 0.42)) { order = ids }
    }

    private func save(_ ids: [Int]) {
        error = ""
        Task {
            do { try await data.reorderCategories(ids) }
            catch { self.error = error.localizedDescription; withAnimation(Self.back) { order = nil } }
        }
    }
}

/// Al entrar en Inicio los recuadros brotan uno a uno. Los que llegan después (otro mes) ya están puestos.
private struct Brote: ViewModifier {
    let index: Int
    let on: Bool
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.scaleEffect(shown || reduce ? 1 : 0.86).opacity(shown || reduce ? 1 : 0)
            .onAppear {
                guard !on else { shown = true; return }
                withAnimation(.timingCurve(0.3, 1.5, 0.5, 1, duration: 0.48).delay(0.06 + Double(index) * 0.045)) { shown = true }
            }
    }
}

/// Un recuadro: icono y presupuesto arriba; nombre y lo que queda abajo; el líquido marca lo gastado.
private struct Recuadro: View {
    let category: DipperKit.Category
    let month: String
    let covered: Bool

    var body: some View {
        let c = category
        let circle = min(32, Pantalla.dvh(3.5)), bottom = min(8, Pantalla.dvh(0.72))
        LiquidBox(color: c.color, fraction: c.level, lift: min(0, bottom + Theme.lineWidth - 10)) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top, spacing: 4) {
                    IconView(category: c.icon, size: 17).foregroundStyle(Theme.ink).papel().frame(width: circle, height: circle)
                        // Más claro que su líquido, para que el color de la categoría se vea también vacía.
                        .background(Color(light: RGB(c.color).mixed(0.42, with: RGB(0xFFFFFF)), dark: RGB(c.color)), in: Circle())
                        .overlay(Circle().strokeBorder(Theme.tile, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 3])).padding(-3.5))
                    Spacer(minLength: 0)
                    Text(c.budgetText).font(DipperFont.body(13)).lineLimit(1).padding(.top, 3).padding(.trailing, 2)
                }
                .opacity(covered ? 0 : 1).animation(.easeInOut(duration: 0.3), value: covered)
                Spacer(minLength: 0)
                Text(c.name).font(DipperFont.label(15)).lineLimit(1)
                ViewThatFits(in: .horizontal) { line(tight: false); line(tight: true) }
            }
            .foregroundStyle(Theme.ink)
            .padding(EdgeInsets(top: min(13, Pantalla.dvh(1.6)), leading: 10, bottom: bottom, trailing: 10)).padding(Theme.lineWidth)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        .id(month)   // de un mes a otro, el líquido vuelve a subir
    }

    /// `tight`: con importes largos en pantallas estrechas, la cifra y su pastilla se encogen un poco.
    private func line(tight: Bool) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: tight ? 3 : 5) {
            if !category.hasBudget { Text("gastado").font(DipperFont.body(13)) }
            Text("\(Format.eurosInt(category.shownCents)) €").font(.dipper(tight ? 19 : 24, .heavy)).tracking(-0.6)
            if let word = category.word {
                AmountWord(word, over: category.isOver, size: tight ? 11 : 12, figure: tight ? 19 : 24, h: tight ? 5 : 8)
            }
        }
        .lineLimit(1).fixedSize().frame(height: tight ? 21 : 26.4)
    }
}
