import SwiftUI

// Animaciones de la app. Todas respetan "Reducir movimiento" (iOS): sin él se ven, con él todo aparece al instante.

/// Entrada escalonada: aparece subiendo, creciendo y desvaneciéndose, con un retraso según su posición.
struct StaggerIn: ViewModifier {
    let index: Int
    var step: Double = 0.045
    var offset: CGFloat = 16
    var scale: CGFloat = 0.96
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .opacity(shown || reduce ? 1 : 0)
            .offset(y: shown || reduce ? 0 : offset)
            .scaleEffect(shown || reduce ? 1 : scale)
            .onAppear {
                guard !shown else { return }
                withAnimation(.spring(response: 0.55, dampingFraction: 0.78).delay(Double(min(index, 14)) * step)) { shown = true }
            }
    }
}

/// Rebote al cambiar de valor (por ejemplo, al elegir una ficha).
struct BounceOnChange<T: Equatable>: ViewModifier {
    let value: T
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        if reduce { content } else {
            content.keyframeAnimator(initialValue: 1.0, trigger: value) { view, scale in view.scaleEffect(scale) } keyframes: { _ in
                SpringKeyframe(1.12, duration: 0.12, spring: .snappy)
                SpringKeyframe(1.0, duration: 0.35, spring: .bouncy)
            }
        }
    }
}

public extension View {
    /// Entrada escalonada según la posición (`index`) en una lista o rejilla.
    func staggerIn(_ index: Int, step: Double = 0.045, offset: CGFloat = 16, scale: CGFloat = 0.96) -> some View {
        modifier(StaggerIn(index: index, step: step, offset: offset, scale: scale))
    }
    func bounceOnChange<T: Equatable>(_ value: T) -> some View { modifier(BounceOnChange(value: value)) }
}

/// Número que cuenta desde 0 (o desde el valor anterior) hasta su valor al aparecer y cada vez que cambia.
public struct CountUp: View {
    let target: Double
    let format: (Double) -> String
    let duration: Double
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var shown: Double

    /// `from`: la cifra que se veía antes, desde la que empieza a contar.
    public init(_ target: Int, from: Int = 0, duration: Double = 0.9, format: @escaping (Int) -> String) {
        self.target = Double(target); self.duration = duration; self.format = { format(Int($0.rounded())) }
        _shown = State(initialValue: Double(from))
    }

    public var body: some View {
        Counter(value: reduce ? target : shown, format: format)
            .onAppear { withAnimation(.timingCurve(0.2, 0.9, 0.3, 1, duration: duration)) { shown = target } }
            .onChange(of: target) { _, new in withAnimation(.timingCurve(0.2, 0.9, 0.3, 1, duration: duration)) { shown = new } }
    }

    private struct Counter: View, @preconcurrency Animatable {
        var value: Double
        let format: (Double) -> String
        var animatableData: Double { get { value } set { value = newValue } }
        var body: some View { Text(format(value)) }
    }
}

/// Confeti con los pasteles de la app: salta desde el centro y cae con gravedad (2,4 s). Se usa al guardar un gasto y en "Todo al día".
public struct ConfettiBurst: View {
    private struct Piece { let angle: Double, speed: Double, size: CGFloat, color: Color, spin: Double, round: Bool }
    private let pieces: [Piece]
    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var reduce
    private let life = 2.4

    public init(count: Int = 48) {
        pieces = (0..<count).map { _ in
            Piece(angle: Double.random(in: (-.pi * 0.96)...(-.pi * 0.04)), speed: Double.random(in: 280...640), size: CGFloat.random(in: 6...11),
                  color: Theme.pastels.randomElement()!, spin: Double.random(in: -7...7), round: Bool.random())
        }
    }

    public var body: some View {
        if reduce { Color.clear } else {
            TimelineView(.animation) { ctx in
                Canvas { gc, size in
                    let t = ctx.date.timeIntervalSince(start)
                    guard t < life else { return }
                    for p in pieces {
                        let x = size.width / 2 + cos(p.angle) * p.speed * t
                        let y = size.height * 0.42 + sin(p.angle) * p.speed * t + 0.5 * 950 * t * t
                        var g = gc
                        g.opacity = max(0, 1 - t / life)
                        g.translateBy(x: x, y: y)
                        g.rotate(by: .radians(p.spin * t))
                        let r = CGRect(x: -p.size / 2, y: -p.size / 2, width: p.size, height: p.size * (p.round ? 1 : 0.55))
                        g.fill(p.round ? Path(ellipseIn: r) : Path(roundedRect: r, cornerRadius: 2), with: .color(p.color))
                    }
                }
            }
            .allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}
