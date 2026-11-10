import SwiftUI

// Tokens de DISENO.md. En Swift solo existen estos: nada de colores escritos a mano en las pantallas.
public enum Theme {
    public enum Hex {
        public static let bg: UInt32 = 0xF1EDF9
        public static let surface: UInt32 = 0xFFFFFF
        public static let surface2: UInt32 = 0xFAF8FD
        public static let ink: UInt32 = 0x1B1B1F
        public static let muted: UInt32 = 0x5A5470
        public static let faint: UInt32 = 0x8A83A3
        public static let lima: UInt32 = 0xCDF56B
        public static let danger: UInt32 = 0xB3261E
        public static let dangerSoft: UInt32 = 0xE8928C
        public static let blackCardBorder: UInt32 = 0x6A6A74
    }

    public static let bg = Color(hex: Hex.bg)
    public static let surface = Color(hex: Hex.surface)
    public static let surface2 = Color(hex: Hex.surface2)
    public static let ink = Color(hex: Hex.ink)
    public static let muted = Color(hex: Hex.muted)
    public static let faint = Color(hex: Hex.faint)
    public static let lima = Color(hex: Hex.lima)
    public static let danger = Color(hex: Hex.danger)
    public static let dangerDash = Color(hex: Hex.dangerSoft)

    // Pasteles: solo para categorías, tarjetas y decoración (CARD_COLORS).
    public static let pastels: [Color] = [0xFFC93C, 0xFFA8D2, 0x98EBC6, 0xCDB6FF, 0xA9D8FF, 0xFFC2A1].map { Color(hex: $0) }

    // Líneas: siempre 1,5 pt, con tres intensidades.
    public static let lineWidth: CGFloat = 1.5
    public static let line = ink.opacity(0.22)
    public static let lineSoft = ink.opacity(0.10)
    public static let lineDash = ink.opacity(0.40)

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

public extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}
