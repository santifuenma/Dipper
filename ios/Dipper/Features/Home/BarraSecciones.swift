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

private struct ActiveTabKey: PreferenceKey {
    static var defaultValue: Anchor<CGRect>? { nil }
    static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) { value = value ?? nextValue() }
}

/// Barra de abajo: las cuatro secciones (la activa, con su nombre dentro de la burbuja) y el + fuera, a la derecha.
struct BarraSecciones: View {
    let active: Seccion
    let onSelect: (Seccion) -> Void
    let onAdd: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduce

    private let small = Pantalla.pequena
    private var height: CGFloat { small ? 58 : 64 }

    var body: some View {
        HStack(spacing: 8) {
            HStack(spacing: 0) { ForEach(Seccion.allCases, id: \.self, content: tab) }
                .padding(5 + Theme.lineWidth)
                .frame(height: height)
                .backgroundPreferenceValue(ActiveTabKey.self) { anchor in
                    GeometryReader { geo in
                        if let anchor { Burbuja(frame: geo[anchor], color: active.color) }
                    }
                }
                .background(Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                .accessibilityElement(children: .contain).accessibilityLabel("Secciones")
            Button(action: onAdd) { IconView(.plus, size: 28) }
                .buttonStyle(PlusStyle(size: height)).accessibilityLabel("Añadir gasto")
        }
        .padding(.horizontal, 8)
        .padding(.top, small ? 6 : 10)
        .padding(.bottom, max(0, 16 - Pantalla.insets.bottom))
        .background(Theme.bg.ignoresSafeArea(edges: .bottom))
    }

    private func tab(_ s: Seccion) -> some View {
        let on = s == active
        return Button { onSelect(s) } label: {
            HStack(spacing: 7) {
                IconView(s.icon, size: 24).modifier(Giro(on: on))
                if on {
                    Text(s.title).font(DipperFont.title(15)).tracking(-0.3).fixedSize()
                        .transition(reduce ? .identity : .asymmetric(insertion: .opacity.combined(with: .offset(x: -10)).animation(.easeOut(duration: 0.26).delay(0.24)), removal: .identity))
                }
            }
            .foregroundStyle(on ? Theme.ink : Theme.muted).papel(on)
            .padding(.leading, on ? (small ? 11 : 14) : 0).padding(.trailing, on ? (small ? 13 : 16) : 0)
            .frame(maxWidth: on ? nil : .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .anchorPreference(key: ActiveTabKey.self, value: .bounds) { on ? $0 : nil }
        .accessibilityLabel(s.title).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// La burbuja de color: su borde de delante corre primero, el de atrás lo alcanza, y se asienta con un poco de rebote.
private struct Burbuja: View {
    let frame: CGRect
    let color: Color
    @State private var left: CGFloat?
    @State private var right: CGFloat?
    @Environment(\.accessibilityReduceMotion) private var reduce

    var body: some View {
        let l = left ?? frame.minX, r = right ?? frame.maxX
        Capsule().fill(color).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel()
            .frame(width: max(0, r - l), height: frame.height)
            .offset(x: l, y: frame.minY)
            .onAppear { left = frame.minX; right = frame.maxX }
            .onChange(of: frame) { old, new in
                let forward = new.minX > old.minX
                let fast = Animation.spring(response: 0.30, dampingFraction: 0.78), slow = Animation.spring(response: 0.46, dampingFraction: 0.74)
                withAnimation(reduce ? nil : forward ? slow : fast) { left = new.minX }
                withAnimation(reduce ? nil : forward ? fast : slow) { right = new.maxX }
            }
    }
}

/// El icono de la sección a la que se llega gira un poco y crece al asentarse.
private struct Giro: ViewModifier {
    let on: Bool
    @Environment(\.accessibilityReduceMotion) private var reduce
    private struct Pose { var angle = 0.0, scale = 1.0 }
    func body(content: Content) -> some View {
        if reduce { content } else {
            content.keyframeAnimator(initialValue: Pose(), trigger: on) { v, p in
                v.rotationEffect(.degrees(on ? p.angle : 0)).scaleEffect(on ? p.scale : 1)
            } keyframes: { _ in
                KeyframeTrack(\.angle) { LinearKeyframe(-14, duration: 0.08); CubicKeyframe(8, duration: 0.27); CubicKeyframe(0, duration: 0.19) }
                KeyframeTrack(\.scale) { LinearKeyframe(0.8, duration: 0.08); CubicKeyframe(1.15, duration: 0.27); CubicKeyframe(1, duration: 0.19) }
            }
        }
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
