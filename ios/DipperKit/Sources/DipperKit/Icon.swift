import SwiftUI

// Los iconos de la app: los mismos trazos que la PWA (generados por scripts/make-ios-icons.mjs).
// Trazo con extremos redondeados; el color lo pone el contenedor con .foregroundStyle, nunca el icono.
public enum Icon: String, CaseIterable, Sendable {
    case edit, trash, plus, minus, check, info, alert, chevron, forward, card, applePay, gear, sliders
    case categories, faceId, bell, clock, calendar, store, keyDelete, close, back, mail, lock, user
}

enum IconElement: Sendable {
    case path(String, filled: Bool)
    case circle(cx: Double, cy: Double, r: Double, filled: Bool)
    case rect(x: Double, y: Double, w: Double, h: Double, rx: Double, filled: Bool)
}

struct IconSpec: Sendable {
    let size: Double
    let stroke: Double
    let elements: [IconElement]
}

/// Iconos de categoría (datos que elige el usuario): sup, com, tra, oci, rop, sus.
public enum CategoryIcon {
    public static let keys = ["sup", "com", "tra", "oci", "rop", "sus"]
}

/// Dibuja un conjunto de elementos SVG (viewBox 24×24) escalados al tamaño pedido.
struct SVGShape: Shape {
    let elements: [IconElement]
    let filledOnly: Bool?   // nil = todos; true = solo rellenos; false = solo trazo

    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height) / 24
        var out = Path()
        for el in elements {
            switch el {
            case let .path(d, filled):
                guard filledOnly == nil || filledOnly == filled else { continue }
                out.addPath(SVGPath.parse(d), transform: CGAffineTransform(scaleX: s, y: s).concatenating(.init(translationX: rect.minX, y: rect.minY)))
            case let .circle(cx, cy, r, filled):
                guard filledOnly == nil || filledOnly == filled else { continue }
                let c = CGRect(x: (cx - r) * s + rect.minX, y: (cy - r) * s + rect.minY, width: 2 * r * s, height: 2 * r * s)
                out.addEllipse(in: c)
            case let .rect(x, y, w, h, rx, filled):
                guard filledOnly == nil || filledOnly == filled else { continue }
                let r = CGRect(x: x * s + rect.minX, y: y * s + rect.minY, width: w * s, height: h * s)
                out.addRoundedRect(in: r, cornerSize: CGSize(width: rx * s, height: rx * s))
            }
        }
        return out
    }
}

public struct IconView: View {
    private let elements: [IconElement]
    private let stroke: Double
    private let size: CGFloat

    /// `size` cambia el tamaño en puntos (como `iconSize()` en la PWA); el grosor sigue la escala 24×24.
    public init(_ icon: Icon, size: CGFloat? = nil) {
        let spec = Icon.specs[icon]!
        self.elements = spec.elements
        self.stroke = spec.stroke
        self.size = size ?? spec.size
    }

    public init(category key: String, size: CGFloat = 20, stroke: Double = 2.2) {
        self.elements = CategoryIcon.elements[key] ?? CategoryIcon.elements["sup"]!
        self.stroke = stroke
        self.size = size
    }

    public var body: some View {
        let lw = stroke * size / 24
        ZStack {
            SVGShape(elements: elements, filledOnly: false)
                .stroke(style: StrokeStyle(lineWidth: lw, lineCap: .round, lineJoin: .round))
            SVGShape(elements: elements, filledOnly: true).fill()
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// MARK: - Datos de ruta SVG (M L H V C S A Z, en mayúscula y minúscula)

enum SVGPath {
    static func parse(_ d: String) -> Path {
        var tokens = Tokenizer(d)
        var path = Path()
        var cur = CGPoint.zero, start = CGPoint.zero
        var lastCtrl: CGPoint?
        var cmd: Character = "M"
        while let c = tokens.nextCommand(default: cmd) {
            cmd = c
            let rel = c.isLowercase
            let ox = rel ? cur.x : 0, oy = rel ? cur.y : 0
            switch c.uppercased() {
            case "M":
                guard let x = tokens.number(), let y = tokens.number() else { return path }
                cur = CGPoint(x: ox + x, y: oy + y); start = cur; path.move(to: cur); lastCtrl = nil
                cmd = rel ? "l" : "L"
            case "L":
                guard let x = tokens.number(), let y = tokens.number() else { return path }
                cur = CGPoint(x: ox + x, y: oy + y); path.addLine(to: cur); lastCtrl = nil
            case "H":
                guard let x = tokens.number() else { return path }
                cur = CGPoint(x: ox + x, y: cur.y); path.addLine(to: cur); lastCtrl = nil
            case "V":
                guard let y = tokens.number() else { return path }
                cur = CGPoint(x: cur.x, y: oy + y); path.addLine(to: cur); lastCtrl = nil
            case "C":
                guard let x1 = tokens.number(), let y1 = tokens.number(), let x2 = tokens.number(),
                      let y2 = tokens.number(), let x = tokens.number(), let y = tokens.number() else { return path }
                let c2 = CGPoint(x: ox + x2, y: oy + y2)
                cur = { path.addCurve(to: CGPoint(x: ox + x, y: oy + y), control1: CGPoint(x: ox + x1, y: oy + y1), control2: c2); return CGPoint(x: ox + x, y: oy + y) }()
                lastCtrl = c2
            case "S":
                guard let x2 = tokens.number(), let y2 = tokens.number(), let x = tokens.number(), let y = tokens.number() else { return path }
                let c1 = lastCtrl.map { CGPoint(x: 2 * cur.x - $0.x, y: 2 * cur.y - $0.y) } ?? cur
                let c2 = CGPoint(x: ox + x2, y: oy + y2)
                let end = CGPoint(x: ox + x, y: oy + y)
                path.addCurve(to: end, control1: c1, control2: c2)
                cur = end; lastCtrl = c2
            case "A":
                guard let rx = tokens.number(), let ry = tokens.number(), let rot = tokens.number(),
                      let large = tokens.flag(), let sweep = tokens.flag(),
                      let x = tokens.number(), let y = tokens.number() else { return path }
                let end = CGPoint(x: ox + x, y: oy + y)
                addArc(&path, from: cur, to: end, rx: rx, ry: ry, rotation: rot, large: large, sweep: sweep)
                cur = end; lastCtrl = nil
            case "Z":
                path.closeSubpath(); cur = start; lastCtrl = nil
            default:
                return path
            }
        }
        return path
    }

    // Arco SVG (parametrización por extremos) → curvas de Bézier de hasta 90°.
    static func addArc(_ path: inout Path, from p0: CGPoint, to p1: CGPoint, rx rx0: Double, ry ry0: Double,
                       rotation: Double, large: Bool, sweep: Bool) {
        var rx = abs(rx0), ry = abs(ry0)
        if p0 == p1 { return }
        if rx == 0 || ry == 0 { path.addLine(to: p1); return }
        let phi = rotation * .pi / 180, cp = cos(phi), sp = sin(phi)
        let dx = (p0.x - p1.x) / 2, dy = (p0.y - p1.y) / 2
        let x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy
        let lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
        if lambda > 1 { let s = lambda.squareRoot(); rx *= s; ry *= s }
        let num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
        let den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
        var coef = den == 0 ? 0 : (max(0, num / den)).squareRoot()
        if large == sweep { coef = -coef }
        let cxp = coef * rx * y1p / ry, cyp = -coef * ry * x1p / rx
        let cx = cp * cxp - sp * cyp + (p0.x + p1.x) / 2
        let cy = sp * cxp + cp * cyp + (p0.y + p1.y) / 2
        func angle(_ ux: Double, _ uy: Double, _ vx: Double, _ vy: Double) -> Double {
            atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        }
        let th1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
        var dth = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
        if !sweep && dth > 0 { dth -= 2 * .pi }
        if sweep && dth < 0 { dth += 2 * .pi }
        let n = max(1, Int((abs(dth) / (.pi / 2)).rounded(.up)))
        let delta = dth / Double(n)
        let t = 4.0 / 3.0 * tan(delta / 4)
        var th = th1
        for _ in 0..<n {
            let c1 = cos(th), s1 = sin(th), c2 = cos(th + delta), s2 = sin(th + delta)
            func map(_ x: Double, _ y: Double) -> CGPoint {
                CGPoint(x: cp * rx * x - sp * ry * y + cx, y: sp * rx * x + cp * ry * y + cy)
            }
            path.addCurve(to: map(c2, s2),
                          control1: map(c1 - t * s1, s1 + t * c1),
                          control2: map(c2 + t * s2, s2 - t * c2))
            th += delta
        }
    }

    struct Tokenizer {
        let chars: [Character]
        var i = 0
        init(_ s: String) { chars = Array(s) }

        mutating func skipSeparators() { while i < chars.count, chars[i] == " " || chars[i] == "," || chars[i] == "\n" { i += 1 } }

        /// Siguiente comando; si lo que sigue es un número, repite el comando anterior.
        mutating func nextCommand(default cmd: Character) -> Character? {
            skipSeparators()
            guard i < chars.count else { return nil }
            if chars[i].isLetter { defer { i += 1 }; return chars[i] }
            return cmd
        }

        mutating func number() -> Double? {
            skipSeparators()
            let begin = i
            if i < chars.count, chars[i] == "-" || chars[i] == "+" { i += 1 }
            var dot = false
            while i < chars.count {
                if chars[i].isNumber { i += 1 }
                else if chars[i] == ".", !dot { dot = true; i += 1 }
                else { break }
            }
            return i > begin ? Double(String(chars[begin..<i])) : nil
        }

        mutating func flag() -> Bool? {
            skipSeparators()
            guard i < chars.count, chars[i] == "0" || chars[i] == "1" else { return nil }
            defer { i += 1 }
            return chars[i] == "1"
        }
    }
}
