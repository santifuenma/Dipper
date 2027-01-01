import CoreGraphics

/// Curva de CSS: `cubic-bezier(x1, y1, x2, y2)`.
public struct CSSCurve: Sendable {
    let x1, y1, x2, y2: Double
    public init(_ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double) { self.x1 = x1; self.y1 = y1; self.x2 = x2; self.y2 = y2 }
    public static let easeOut = CSSCurve(0, 0, 0.58, 1)

    public func at(_ x: Double) -> Double {
        if x <= 0 { return 0 }
        if x >= 1 { return 1 }
        func axis(_ a: Double, _ b: Double, _ t: Double) -> Double { let u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t }
        var low = 0.0, high = 1.0
        for _ in 0..<30 { let mid = (low + high) / 2; if axis(x1, x2, mid) < x { low = mid } else { high = mid } }
        return axis(y1, y2, (low + high) / 2)
    }
}

/// Dónde va cada pieza de la barra de secciones y cómo se mueve al cambiar. Mismas medidas, tiempos y curvas que `slideTabs` (public/js/nav.js):
/// todo sale de un solo reloj, así que la burbuja, los iconos y el nombre no pueden descolocarse entre sí.
public struct BarraMotion: Equatable, Sendable {
    /// Las piezas en un instante. Las x son desde el borde izquierdo de la zona de las secciones.
    public struct Pose: Equatable, Sendable {
        public var left, right: CGFloat      // bordes de la burbuja
        public var tall: CGFloat = 1         // alto de la burbuja, en tanto por uno
        public var icons: [CGFloat]          // borde izquierdo de cada icono
        public var angle: Double = 0         // del icono activo
        public var scale: CGFloat = 1
        public var label: Double = 1         // nombre: 0 escondido, 1 en su sitio
    }

    public static let icon: CGFloat = 24, gap: CGFloat = 7
    /// Lo que dura el cambio entero.
    public static let duration = 0.54

    /// Las piezas en reposo, con `active` abierta. `labels`: ancho de cada nombre.
    public static func rest(active: Int, width: CGFloat, labels: [CGFloat], leading: CGFloat, trailing: CGFloat) -> Pose {
        let open = leading + icon + gap + labels[active] + trailing
        let each = max(0, width - open) / CGFloat(max(1, labels.count - 1))
        let left = CGFloat(active) * each
        let icons = labels.indices.map { i -> CGFloat in
            if i == active { return left + leading }
            return (i < active ? CGFloat(i) * each : left + open + CGFloat(i - active - 1) * each) + (each - icon) / 2
        }
        return Pose(left: left, right: left + open, icons: icons)
    }

    private static func mix(_ a: CGFloat, _ b: CGFloat, _ t: Double) -> CGFloat { a + (b - a) * CGFloat(t) }

    /// Las piezas `t` segundos después de tocar. `from` es donde estaban (también a medio camino); `dir`, 1 hacia la derecha y −1 hacia la izquierda.
    public static func pose(from a: Pose, to b: Pose, dir: CGFloat, at t: Double) -> Pose {
        // El borde de delante corre primero, el de atrás lo alcanza y se pasa 3 puntos antes de asentarse.
        let middle: (CGFloat, CGFloat, CGFloat) = dir > 0 ? (mix(a.left, b.left, 0.35), b.right, 0.86) : (b.left, mix(a.right, b.right, 0.35), 0.86)
        let frames: [(Double, (CGFloat, CGFloat, CGFloat))] = [(0, (a.left, a.right, a.tall)), (0.38, middle), (0.74, (b.left + 3 * dir, b.right + 3 * dir, 1.04)), (1, (b.left, b.right, 1))]
        let p = CSSCurve(0.3, 0.7, 0.3, 1).at(t / 0.52)
        let i = max(1, frames.firstIndex { p <= $0.0 } ?? 3)
        let (p0, f0) = frames[i - 1], (p1, f1) = frames[i]
        let k = (p - p0) / (p1 - p0)

        var out = b
        out.left = mix(f0.0, f1.0, k); out.right = mix(f0.1, f1.1, k); out.tall = mix(f0.2, f1.2, k)
        let slide = CSSCurve(0.3, 1.2, 0.4, 1).at(t / 0.42)
        out.icons = zip(a.icons, b.icons).map { mix($0, $1, slide) }
        let turn = CSSCurve.easeOut.at((t - 0.08) / 0.46)
        out.angle = turn < 0.6 ? -14 + 22 * turn / 0.6 : 8 * (1 - turn) / 0.4
        out.scale = turn < 0.6 ? 0.8 + 0.35 * turn / 0.6 : 1 + 0.15 * (1 - turn) / 0.4
        out.label = CSSCurve.easeOut.at((t - 0.24) / 0.26)
        return out
    }
}
