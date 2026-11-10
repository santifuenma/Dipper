// swift-tools-version: 6.0
import PackageDescription

// DipperKit: tema, iconos y cliente de API de la app nativa. Se prueba con `swift test`
// (sin Xcode) y la app de Xcode lo importa como paquete local.
let package = Package(
    name: "DipperKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "DipperKit", targets: ["DipperKit"])],
    targets: [
        .target(name: "DipperKit"),
        .testTarget(name: "DipperKitTests", dependencies: ["DipperKit"]),
    ]
)
