import CoreGraphics

/// Olas a pantalla completa al abrir una categoría: dónde va cada capa y el icono en cada instante. Mismos tiempos y curvas que
/// public/js/olas.js. Primero suben hasta taparlo todo; cuando la pantalla nueva está puesta, se retiran por el otro lado.
public enum OlasMotion {
    static let enter = 0.4, leave = 0.46, gap = 0.055
    /// Cuándo queda todo tapado, desde que empiezan a subir.
    public static let covered = max(enter + 2 * gap, enter * 0.55 + 0.29)
    /// Lo que tardan en irse.
    public static let gone = 2 * gap + leave

    public struct Mark: Equatable, Sendable { public var scale: CGFloat = 1, angle = 0.0, y: CGFloat = 0, opacity = 1.0 }

    /// Posición de una capa (0 la de detrás, 2 la de delante) en tanto por uno del alto: 1,12 debajo, 0 tapando, −1,12 arriba.
    /// `leaving`: segundos desde que empiezan a irse, o nil si aún suben. `down`: al revés, para volver.
    public static func layer(_ i: Int, at t: Double, leaving: Double?, down: Bool) -> CGFloat {
        let side: CGFloat = down ? -1 : 1
        if let leaving {
            return -side * 1.12 * CSSCurve(0.6, 0, 0.35, 1).at((leaving - Double(2 - i) * gap) / leave)
        }
        return side * 1.12 * (1 - CSSCurve(0.45, 0.05, 0.2, 1).at((t - Double(i) * gap) / enter))
    }

    public static func mark(at t: Double, leaving: Double?, down: Bool) -> Mark {
        if let leaving {
            let p = CSSCurve(0.42, 0, 1, 1).at(leaving / ((gone + 0.4) * 0.3))
            return Mark(scale: 1 - 0.3 * p, y: (down ? 90 : -90) * p, opacity: 1 - p)
        }
        let p = CSSCurve.easeOut.at((t - enter * 0.55) / 0.29)
        if p < 0.7 {
            let q = p / 0.7
            return Mark(scale: 0.2 + 0.92 * q, angle: -30 + 36 * q, opacity: q)
        }
        let q = (p - 0.7) / 0.3
        return Mark(scale: 1.12 - 0.12 * q, angle: 6 - 6 * q)
    }
}
