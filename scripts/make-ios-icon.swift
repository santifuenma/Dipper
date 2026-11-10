// Genera ios/Dipper/Assets.xcassets/AppIcon.appiconset/AppIcon.png y AppIcon-dark.png.
// Uso: swift scripts/make-ios-icon.swift ios/Dipper/Assets.xcassets/AppIcon.appiconset
import CoreGraphics
import ImageIO
import Foundation
import UniformTypeIdentifiers

// Icono de Dipper: bandas onduladas (lila, rosa, menta, lima) y las tres bolitas de la marca. 1024×1024, opaco.
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ hex: UInt32) -> CGColor {
    CGColor(colorSpace: srgb, components: [CGFloat((hex >> 16) & 0xFF) / 255, CGFloat((hex >> 8) & 0xFF) / 255, CGFloat(hex & 0xFF) / 255, 1])!
}

func render(dark: Bool, path: String) {
    let size = 1024
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: cs,
                        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    // CoreGraphics: origen abajo a la izquierda; trabajo con y hacia abajo.
    ctx.translateBy(x: 0, y: CGFloat(size)); ctx.scaleBy(x: 1, y: -1)
    let bg: UInt32 = dark ? 0x1B1B1F : 0xF1EDF9
    ctx.setFillColor(color(bg)); ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))

    // Bolitas (como `dots()` de la app): amarillo, rosa y menta solapadas, con anillo del color de fondo.
    let d: CGFloat = 270, overlap: CGFloat = 84, cy: CGFloat = 300
    let total = 3 * d - 2 * overlap
    let x0 = (CGFloat(size) - total) / 2
    let dots: [UInt32] = [0xFFC93C, 0xFFA8D2, 0x98EBC6]
    for (i, c) in dots.enumerated() {
        let x = x0 + CGFloat(i) * (d - overlap)
        let ring: CGFloat = 24
        ctx.setFillColor(color(bg)); ctx.fillEllipse(in: CGRect(x: x - ring, y: cy - d / 2 - ring, width: d + 2 * ring, height: d + 2 * ring))
        ctx.setFillColor(color(c)); ctx.fillEllipse(in: CGRect(x: x, y: cy - d / 2, width: d, height: d))
    }

    // Bandas con el borde de semicírculos (8 por fila), cada una más abajo.
    let r: CGFloat = CGFloat(size) / 16
    let bands: [(CGFloat, UInt32)] = [(0.585, 0xCDB6FF), (0.685, 0xFFA8D2), (0.785, 0x98EBC6), (0.885, 0xCDF56B)]
    for (top, hex) in bands {
        let y = top * CGFloat(size)
        ctx.setFillColor(color(hex))
        ctx.fill(CGRect(x: 0, y: y, width: CGFloat(size), height: CGFloat(size) - y))
        var k = 0
        while CGFloat(k) * 2 * r < CGFloat(size) {
            ctx.fillEllipse(in: CGRect(x: CGFloat(k) * 2 * r, y: y - r, width: 2 * r, height: 2 * r))
            k += 1
        }
    }
    let img = ctx.makeImage()!
    let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, img, nil)
    CGImageDestinationFinalize(dest)
}

let out = CommandLine.arguments[1]
render(dark: false, path: out + "/AppIcon.png")
render(dark: true, path: out + "/AppIcon-dark.png")
print("ok")
