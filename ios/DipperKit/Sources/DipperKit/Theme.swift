import SwiftUI
#if canImport(UIKit)
import UIKit
#else
import AppKit
#endif

// Tokens de DISENO.md y public/style.css, en claro y en oscuro. En Swift solo existen estos: nada de colores escritos a mano en las pantallas.
public enum Theme {
    /// Un token: su color en claro y en oscuro.
    public struct Token: Equatable, Sendable {
        public let light: RGB, dark: RGB
        init(_ light: UInt32, _ dark: UInt32, _ lightOpacity: Double = 1, _ darkOpacity: Double = 1) {
            self.light = RGB(light, opacity: lightOpacity); self.dark = RGB(dark, opacity: darkOpacity)
        }
        public var color: Color { Color(light: light, dark: dark) }
    }

    public enum Tokens {
        public static let bg = Token(0xF1EDF9, 0x17161C)
        public static let surface = Token(0xFFFFFF, 0x232229)
        public static let surface2 = Token(0xFAF8FD, 0x1E1D24)
        public static let ink = Token(0x1B1B1F, 0xF4F1FA)
        public static let onInk = Token(0xFFFFFF, 0x17161C)
        public static let muted = Token(0x4F4966, 0xB9B3CB)
        public static let faint = Token(0x6B6485, 0x9A94AF)
        public static let line = Token(0x1B1B1F, 0xF4F1FA, 0.22, 0.20)
        public static let lineSoft = Token(0x1B1B1F, 0xF4F1FA, 0.10, 0.10)
        public static let lineDash = Token(0x1B1B1F, 0xF4F1FA, 0.40, 0.42)
        public static let track = Token(0x1B1B1F, 0xF4F1FA, 0.14, 0.18)
        public static let tile = Token(0xFFFFFF, 0x232229)
        public static let danger = Token(0xB3261E, 0xFF9C94)
        public static let dangerFill = Token(0xB3261E, 0xB3261E)
        public static let lima = Token(0xCDF56B, 0xCDF56B)
    }

    public static let bg = Tokens.bg.color
    public static let surface = Tokens.surface.color
    public static let surface2 = Tokens.surface2.color
    public static let ink = Tokens.ink.color
    /// Texto sobre un fondo de tinta.
    public static let onInk = Tokens.onInk.color
    public static let muted = Tokens.muted.color
    public static let faint = Tokens.faint.color
    public static let lima = Tokens.lima.color
    /// Rojo para textos; el relleno (papelera armada) es `dangerFill`, igual en los dos modos.
    public static let danger = Tokens.danger.color
    public static let dangerFill = Tokens.dangerFill.color
    public static let dangerDash = Color(hex: 0xE8928C)
    /// Lo que falta por llenar de una barra.
    public static let track = Tokens.track.color
    /// Fondo de los recuadros con líquido.
    public static let tile = Tokens.tile.color
    /// Lo que oscurece la pantalla detrás de una hoja: igual en los dos modos.
    public static let scrim = Color(hex: 0x1B1B1F, opacity: 0.35)
    /// Teclas de signo del teclado de cuentas: lila mezclado con blanco (claro) o con la superficie (oscuro).
    public static let signKey = Color(light: RGB(0xCDB6FF).mixed(0.55, with: RGB(0xFFFFFF)), dark: RGB(0xCDB6FF).mixed(0.20, with: Tokens.surface.dark))

    // Pasteles: solo para categorías, tarjetas y decoración (CARD_COLORS).
    public static let pastels: [Color] = [0xFFC93C, 0xFFA8D2, 0x98EBC6, 0xCDB6FF, 0xA9D8FF, 0xFFC2A1].map { Color(hex: $0) }

    // Líneas: siempre 1,5 pt, con tres intensidades.
    public static let lineWidth: CGFloat = 1.5
    public static let line = Tokens.line.color
    public static let lineSoft = Tokens.lineSoft.color
    public static let lineDash = Tokens.lineDash.color

    // Esquinas.
    public enum Radius {
        public static let small: CGFloat = 16
        public static let box: CGFloat = 20
        public static let card: CGFloat = 24
        public static let header: CGFloat = 28
        public static let pill: CGFloat = 99
    }

    // Botón ancho 56 de alto; redondo 44 (o 30 junto a un texto).
    public enum Size {
        public static let wideButton: CGFloat = 56
        public static let roundButton: CGFloat = 44
        public static let roundButtonSmall: CGFloat = 30
    }
}

/// Color sRGB en números, para poder mezclarlo y comprobarlo en las pruebas.
public struct RGB: Equatable, Sendable {
    public var r, g, b, opacity: Double

    public init(r: Double, g: Double, b: Double, opacity: Double = 1) { self.r = r; self.g = g; self.b = b; self.opacity = opacity }
    public init(_ hex: UInt32, opacity: Double = 1) {
        self.init(r: Double((hex >> 16) & 0xFF) / 255, g: Double((hex >> 8) & 0xFF) / 255, b: Double(hex & 0xFF) / 255, opacity: opacity)
    }
    /// "#CDF56B" → RGB
    public init(_ hexString: String) { self.init(UInt32(hexString.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0x1B1B1F) }

    public var hex: UInt32 {
        func byte(_ v: Double) -> UInt32 { UInt32((min(1, max(0, v)) * 255).rounded()) }
        return byte(r) << 16 | byte(g) << 8 | byte(b)
    }

    /// `color-mix(in srgb, self part, other)`
    public func mixed(_ part: Double, with other: RGB) -> RGB {
        RGB(r: r * part + other.r * (1 - part), g: g * part + other.g * (1 - part), b: b * part + other.b * (1 - part))
    }

    /// `--tinte` en oscuro: el mismo tono, oscurecido sin perder viveza. `oklch(from color min(l, .49) min(c, .11) h)`.
    public var tinte: RGB {
        func linear(_ v: Double) -> Double { v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
        func gamma(_ v: Double) -> Double { v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055 }
        let (lr, lg, lb) = (linear(r), linear(g), linear(b))
        let l = cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
        let m = cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
        let s = cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
        let light = min(0.49, 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s)
        var a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
        var bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
        let chroma = (a * a + bb * bb).squareRoot()
        if chroma > 0.11 { a *= 0.11 / chroma; bb *= 0.11 / chroma }
        let l2 = pow(light + 0.3963377774 * a + 0.2158037573 * bb, 3)
        let m2 = pow(light - 0.1055613458 * a - 0.0638541728 * bb, 3)
        let s2 = pow(light - 0.0894841775 * a - 1.2914855480 * bb, 3)
        func out(_ v: Double) -> Double { min(1, max(0, gamma(max(0, v)))) }
        return RGB(r: out(4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2),
                   g: out(-1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2),
                   b: out(-0.0041960863 * l2 - 0.7034186147 * m2 + 1.7076147010 * s2), opacity: opacity)
    }
}

public extension Color {
    init(hex: UInt32, opacity: Double = 1) { self.init(RGB(hex, opacity: opacity)) }
    init(_ c: RGB) { self.init(.sRGB, red: c.r, green: c.g, blue: c.b, opacity: c.opacity) }
    /// "#CDF56B" → Color
    init(hexString: String) { self.init(RGB(hexString)) }

    /// Color que cambia con el modo. Sigue al `colorScheme` del sitio donde se pinta, así que `.papel()` lo deja en claro.
    init(light: RGB, dark: RGB) {
        #if canImport(UIKit)
        self.init(uiColor: UIColor { t in
            let c = t.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: c.r, green: c.g, blue: c.b, alpha: c.opacity)
        })
        #else
        self.init(nsColor: NSColor(name: nil) { a in
            let c = a.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light
            return NSColor(srgbRed: c.r, green: c.g, blue: c.b, alpha: c.opacity)
        })
        #endif
    }

    /// `--tinte`: color de las tarjetas de pago y del líquido. En claro, el suyo; en oscuro, apagado para que se lea la letra clara.
    static func tinte(_ hexString: String) -> Color { let c = RGB(hexString); return Color(light: c, dark: c.tinte) }
}

private struct Papel: ViewModifier {
    let on: Bool
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View { content.environment(\.colorScheme, on ? .light : scheme) }
}

public extension View {
    /// `.papel` de la PWA: piezas de color pastel, iguales en los dos modos. Dentro, la tinta y las líneas son siempre las claras.
    func papel(_ on: Bool = true) -> some View { modifier(Papel(on: on)) }
}
