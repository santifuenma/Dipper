import SwiftUI
import DipperKit

/// Las cuatro secciones de la app, en el orden de la barra (`tabBar()` en components.js).
enum Seccion: Int, CaseIterable {
    case inicio, historial, comparar, presupuesto

    var title: String {
        switch self { case .inicio: "Inicio"; case .historial: "Historial"; case .comparar: "Comparar"; case .presupuesto: "Presupuesto" }
    }
    var icon: Icon {
        switch self { case .inicio: .home; case .historial: .list; case .comparar: .bars; case .presupuesto: .sliders }
    }
    var color: Color {
        switch self { case .inicio: Color(hex: 0xCDB6FF); case .historial: Color(hex: 0xFFC93C); case .comparar: Color(hex: 0xA9D8FF); case .presupuesto: Color(hex: 0x98EBC6) }
    }
}

private struct LabelWidthsKey: PreferenceKey {
    static var defaultValue: [Int: CGFloat] { [:] }
    static func reduce(value: inout [Int: CGFloat], nextValue: () -> [Int: CGFloat]) { value.merge(nextValue()) { $1 } }
}

/// Barra de abajo: las cuatro secciones (la activa, con su nombre dentro de la burbuja) y el + fuera, a la derecha.
struct BarraSecciones: View {
    let active: Seccion
    let onSelect: (Seccion) -> Void
    let onAdd: () -> Void

    private let small = Pantalla.pequena
    private var height: CGFloat { small ? 58 : 64 }
    /// Lo que ocupa por encima de la raya del iPhone.
    static var alto: CGFloat { (Pantalla.pequena ? 64 : 74) + max(0, 16 - Pantalla.insets.bottom) }

    var body: some View {
        HStack(spacing: 8) {
            Pestanas(active: active, small: small, onSelect: onSelect)
                .padding(5 + Theme.lineWidth)
                .frame(height: height)
                .background(Theme.surface, in: Capsule(style: .circular))
                .overlay(Capsule(style: .circular).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                .accessibilityElement(children: .contain).accessibilityLabel("Secciones")
            Button(action: onAdd) { IconView(.plus, size: 28) }
                .buttonStyle(PlusStyle(size: height)).accessibilityLabel("Añadir gasto")
        }
        .padding(.horizontal, 8)
        .padding(.top, small ? 6 : 10)
        .padding(.bottom, max(0, 16 - Pantalla.insets.bottom))
        .background(Theme.bg.ignoresSafeArea(edges: .bottom))
    }
}

/// Las cuatro secciones. Cada pieza se pinta donde dice `BarraMotion`, nunca donde la anime SwiftUI: el color y el nombre cambian
/// de golpe, y la burbuja, los iconos y el nombre nuevo se mueven con el mismo reloj.
private struct Pestanas: View {
    let active: Seccion
    let small: Bool
    let onSelect: (Seccion) -> Void
    @State private var labels: [Int: CGFloat] = [:]
    @State private var change: Change?
    @Environment(\.accessibilityReduceMotion) private var reduce

    private struct Change { let from: BarraMotion.Pose, dir: CGFloat, start: Date }

    var body: some View {
        GeometryReader { geo in
            if labels.count == Seccion.allCases.count {
                TimelineView(.animation(paused: change == nil)) { clock in
                    pieces(pose(active, width: geo.size.width, now: clock.date), size: geo.size)
                }
                .onChange(of: active) { old, new in
                    guard !reduce else { return }
                    let now = Date()
                    // Si se toca otra a medio camino, sigue desde ahí.
                    change = Change(from: pose(old, width: geo.size.width, now: now), dir: new.rawValue > old.rawValue ? 1 : -1, start: now)
                }
                .task(id: change?.start) {
                    guard change != nil else { return }
                    try? await Task.sleep(for: .seconds(BarraMotion.duration + 0.05))
                    if !Task.isCancelled { change = nil }
                }
            }
        }
        .background { measures }
        .onPreferenceChange(LabelWidthsKey.self) { labels = $0 }
    }

    private func rest(_ s: Seccion, width: CGFloat) -> BarraMotion.Pose {
        BarraMotion.rest(active: s.rawValue, width: width, labels: Seccion.allCases.map { labels[$0.rawValue] ?? 0 }, leading: small ? 11 : 14, trailing: small ? 13 : 16)
    }

    private func pose(_ s: Seccion, width: CGFloat, now: Date) -> BarraMotion.Pose {
        let end = rest(s, width: width)
        #if DEBUG
        if let t = Self.frozen { return BarraMotion.pose(from: rest(.inicio, width: width), to: end, dir: 1, at: t) }
        #endif
        guard let change else { return end }
        let t = now.timeIntervalSince(change.start)
        return t >= BarraMotion.duration ? end : BarraMotion.pose(from: change.from, to: end, dir: change.dir, at: max(0, t))
    }

    private func pieces(_ p: BarraMotion.Pose, size: CGSize) -> some View {
        let starts = zones(width: size.width)
        return ZStack(alignment: .topLeading) {
            Capsule(style: .circular).fill(active.color)
                .overlay(Capsule(style: .circular).strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel()
                .frame(width: max(0, p.right - p.left), height: size.height * p.tall)
                .offset(x: p.left, y: size.height * (1 - p.tall) / 2)
            ForEach(Seccion.allCases, id: \.self) { s in
                let on = s == active
                IconView(s.icon, size: BarraMotion.icon)
                    .rotationEffect(.degrees(on ? p.angle : 0)).scaleEffect(on ? p.scale : 1)
                    .foregroundStyle(on ? Theme.ink : Theme.muted).papel(on)
                    .frame(width: BarraMotion.icon, height: size.height)
                    .offset(x: p.icons[s.rawValue])
            }
            name(active).foregroundStyle(Theme.ink).papel().frame(height: size.height)
                .opacity(p.label)
                .offset(x: rest(active, width: size.width).icons[active.rawValue] + BarraMotion.icon + BarraMotion.gap - 10 * (1 - p.label))
            // Lo que se toca no se mueve con la animación: siempre está donde acabará.
            ForEach(Seccion.allCases, id: \.self) { s in
                Button { onSelect(s) } label: { Color.clear.contentShape(Rectangle()) }
                    .buttonStyle(PressStyle())
                    .frame(width: starts[s.rawValue + 1] - starts[s.rawValue], height: size.height)
                    .offset(x: starts[s.rawValue])
                    .accessibilityLabel(s.title).accessibilityAddTraits(s == active ? .isSelected : [])
            }
        }
        .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    /// Dónde empieza cada sección y, al final, dónde acaba la última.
    private func zones(width: CGFloat) -> [CGFloat] {
        let r = rest(active, width: width), each = (width - (r.right - r.left)) / CGFloat(Seccion.allCases.count - 1)
        return Seccion.allCases.map { $0.rawValue <= active.rawValue ? CGFloat($0.rawValue) * each : r.right + CGFloat($0.rawValue - active.rawValue - 1) * each } + [width]
    }

    private func name(_ s: Seccion) -> some View { Text(s.title).font(DipperFont.title(15)).tracking(-0.3).lineLimit(1).fixedSize() }

    private var measures: some View {
        ZStack {
            ForEach(Seccion.allCases, id: \.self) { s in
                name(s).background(GeometryReader { Color.clear.preference(key: LabelWidthsKey.self, value: [s.rawValue: $0.size.width]) })
            }
        }
        .hidden().accessibilityHidden(true)
    }

    #if DEBUG
    /// `-devBarraEn 200`: la barra, parada a los 200 ms de salir de Inicio (para comparar la animación con la web).
    private static let frozen: Double? = {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-devBarraEn"), i + 1 < args.count, let ms = Double(args[i + 1]) else { return nil }
        return ms / 1000
    }()
    #endif
}

/// Una sección que entra: todo su contenido a la vez, desde el lado de la sección. `geometryGroup` hace que se mueva en bloque
/// aunque lleguen datos a mitad de camino.
struct Entrada: ViewModifier {
    /// 1 desde la derecha, −1 desde la izquierda, 0 sin animación (al abrir la app).
    let dir: CGFloat
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        let on = shown || dir == 0 || reduce
        content.geometryGroup()
            .opacity(on ? 1 : 0).offset(x: on ? 0 : dir * 36)
            .onAppear { withAnimation(.timingCurve(0.2, 0.9, 0.3, 1, duration: 0.38)) { shown = true } }
    }
}

/// El +: al pulsarlo gira 135° y crece; al soltar vuelve con rebote.
private struct PlusStyle: ButtonStyle {
    let size: CGFloat
    func makeBody(configuration: Configuration) -> some View {
        let down = configuration.isPressed
        configuration.label
            .rotationEffect(.degrees(down ? 135 : 0)).scaleEffect(down ? 1.15 : 1)
            .foregroundStyle(Theme.ink).frame(width: size, height: size)
            .background(Theme.lima, in: Circle())
            .overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
            .papel()
            .scaleEffect(down ? 0.96 : 1)
            .animation(down ? .easeOut(duration: 0.15) : .spring(response: 0.45, dampingFraction: 0.5), value: down)
            .sensoryFeedback(.impact(weight: .medium, intensity: 0.7), trigger: down) { _, pressed in pressed }
    }
}
