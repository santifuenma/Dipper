import SwiftUI
import DipperKit

/// Bandas de colores con el borde superior en ondas pequeñas que se desplazan (como `.deco`/`.lay` de la PWA):
/// cuatro capas lila, rosa, menta y lima que arrancan al 34 %, 39 %, 44 % y 48 % del alto y llegan hasta abajo.
struct WavesBackground: View {
    private struct Layer { let color: UInt32; let start: CGFloat; let period: Double; let delay: Double }
    private let layers = [
        Layer(color: 0xCDB6FF, start: 300.0 / 874, period: 7, delay: 0),
        Layer(color: 0xFFA8D2, start: 339.0 / 874, period: 6, delay: 0.8),
        Layer(color: 0x98EBC6, start: 382.0 / 874, period: 8, delay: 1.6),
        Layer(color: 0xCDF56B, start: 416.0 / 874, period: 5.5, delay: 2.4),
    ]

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30)) { ctx in
            Canvas { gc, size in
                let t = ctx.date.timeIntervalSinceReferenceDate
                for (i, l) in layers.enumerated() {
                    // Sube y baja unos puntos (swell) y las ondas se desplazan 22 pt cada 5 s (drift).
                    let bob = sin((t + l.delay) * 2 * .pi / l.period) * 4
                    let top = size.height * l.start + bob
                    let shift = CGFloat((t * 4.4 + Double(i) * 7).truncatingRemainder(dividingBy: 22))
                    let color = Color(hex: l.color)
                    gc.fill(Path(CGRect(x: 0, y: top, width: size.width, height: size.height - top + 12)), with: .color(color))
                    var x: CGFloat = -22 + shift
                    while x < size.width + 22 {
                        gc.fill(Path(ellipseIn: CGRect(x: x + 2, y: top + 1 - 9, width: 18, height: 18)), with: .color(color))
                        x += 22
                    }
                }
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
    }
}
