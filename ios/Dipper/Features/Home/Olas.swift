import SwiftUI
import DipperKit

/// Olas del color de la categoría que llenan la pantalla al abrirla y se retiran por arriba; al volver, bajan (public/js/olas.js).
/// La pantalla se cambia, sin animación, mientras no se ve nada de lo de detrás. Con "Reducir movimiento" se cambia sin más.
@MainActor @Observable
final class Olas {
    struct Wave { let id = UUID(), color: String, icon: String, down: Bool, start = Date(); var leaving: Date? }
    fileprivate(set) var wave: Wave?
    /// Cuenta las veces que se ha vuelto: lo de debajo baja un poco detrás de la ola.
    private(set) var backs = 0
    /// Las categorías abiertas con olas, para volver con las mismas.
    private var opened: [Int: (color: String, icon: String)] = [:]

    func open(_ c: DipperKit.Category, change: @escaping () -> Void) {
        guard wave == nil else { return }
        opened[c.id] = (c.color, c.icon)
        run(color: c.color, icon: c.icon, down: false, change: change)
    }

    func close(_ id: Int, change: @escaping () -> Void) {
        guard wave == nil else { return }
        guard let o = opened.removeValue(forKey: id) else { return change() }
        run(color: o.color, icon: o.icon, down: true) { self.backs += 1; change() }
    }

    private func run(color: String, icon: String, down: Bool, change: @escaping () -> Void) {
        guard !UIAccessibility.isReduceMotionEnabled else { return change() }
        wave = Wave(color: color, icon: icon, down: down)
        Task {
            try? await Task.sleep(for: .seconds(OlasMotion.covered + 0.02))
            // Sin el empuje de iOS: la pantalla nueva ya tiene que estar puesta cuando se destape.
            UIView.setAnimationsEnabled(false)
            var t = Transaction()
            t.disablesAnimations = true
            withTransaction(t, change)
            try? await Task.sleep(for: .seconds(0.08))
            UIView.setAnimationsEnabled(true)
            wave?.leaving = Date()
            try? await Task.sleep(for: .seconds(OlasMotion.gone + 0.05))
            wave = nil
        }
    }
}

struct OlasView: View {
    let olas: Olas

    var body: some View {
        if let w = olas.wave {
            GeometryReader { geo in
                TimelineView(.animation) { clock in
                    let t = clock.date.timeIntervalSince(w.start)
                    let leaving = w.leaving.map { clock.date.timeIntervalSince($0) }
                    ZStack {
                        ForEach(0..<3, id: \.self) { i in
                            OlaShape(shift: Self.shift(t, back: i == 1)).fill(Self.fill(w.color, i))
                                .offset(y: OlasMotion.layer(i, at: t, leaving: leaving, down: w.down) * geo.size.height)
                        }
                        let m = OlasMotion.mark(at: t, leaving: leaving, down: w.down)
                        IconView(category: w.icon, size: 84, stroke: 1.8).foregroundStyle(Theme.ink)
                            .scaleEffect(m.scale).rotationEffect(.degrees(m.angle)).offset(y: m.y).opacity(m.opacity)
                    }
                }
            }
            .ignoresSafeArea().id(w.id).accessibilityHidden(true)
        }
    }

    /// Una onda (48 puntos) cada 1,1 s; la capa de en medio, al revés.
    private static func shift(_ t: Double, back: Bool) -> CGFloat {
        let s = CGFloat((t / 1.1).truncatingRemainder(dividingBy: 1)) * 48
        return back ? 48 - s : s
    }

    private static func fill(_ color: String, _ layer: Int) -> Color {
        let c = RGB(color), part = [0.4, 0.72, 1][layer]
        return Color(light: c.mixed(part, with: Theme.Tokens.bg.light), dark: c.tinte.mixed(part, with: Theme.Tokens.bg.dark))
    }
}

/// Una capa: tapa la pantalla y lleva ondas (círculos de 21 cada 48) arriba y abajo.
private struct OlaShape: Shape {
    let shift: CGFloat
    func path(in rect: CGRect) -> Path {
        var p = Path(rect)
        var x = -48 + shift + 24
        while x < rect.width + 48 {
            p.addEllipse(in: CGRect(x: x - 21, y: 1 - 21, width: 42, height: 42))
            p.addEllipse(in: CGRect(x: x - 21, y: rect.height - 1 - 21, width: 42, height: 42))
            x += 48
        }
        return p
    }
}

/// La pantalla que aparece detrás de la ola sube un poco (o baja, al volver a ella).
private struct TrasOlas: ViewModifier {
    @Environment(Olas.self) private var olas
    @State private var y: CGFloat = 0
    func body(content: Content) -> some View {
        content.offset(y: y)
            .onAppear {
                guard olas.wave != nil else { return }
                y = 36
                // En el siguiente turno: si no, las dos posiciones se juntan y no hay movimiento.
                DispatchQueue.main.async { withAnimation(.timingCurve(0.2, 1.1, 0.4, 1, duration: 0.52)) { y = 0 } }
            }
    }
}

private struct DetrasDeLasOlas: ViewModifier {
    @Environment(Olas.self) private var olas
    func body(content: Content) -> some View {
        content.keyframeAnimator(initialValue: CGFloat(0), trigger: olas.backs) { view, y in view.offset(y: y) } keyframes: { _ in
            MoveKeyframe(-28)
            LinearKeyframe(0, duration: 0.52, timingCurve: .bezier(startControlPoint: UnitPoint(x: 0.2, y: 1.1), endControlPoint: UnitPoint(x: 0.4, y: 1)))
        }
    }
}

extension View {
    func trasOlas() -> some View { modifier(TrasOlas()) }
    func detrasDeLasOlas() -> some View { modifier(DetrasDeLasOlas()) }
}
