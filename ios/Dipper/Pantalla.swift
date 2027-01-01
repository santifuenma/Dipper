import UIKit

/// Medidas del iPhone. La web instalada empieza debajo de la hora: `alto` es ese mismo alto, así los tantos por ciento de
/// style.css (`dvh`) dan aquí lo mismo.
@MainActor
enum Pantalla {
    static var insets: UIEdgeInsets {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.safeAreaInsets }.first
            ?? UIEdgeInsets(top: 59, left: 0, bottom: 34, right: 0)
    }
    static var ancho: CGFloat { UIScreen.main.bounds.width }
    static var alto: CGFloat { UIScreen.main.bounds.height - insets.top }
    /// `n` dvh
    static func dvh(_ n: CGFloat) -> CGFloat { alto * n / 100 }
    /// Móviles bajos o estrechos (`@media (max-height: 720px), (max-width: 380px)`).
    static var pequena: Bool { alto <= 720 || ancho <= 380 }
}
