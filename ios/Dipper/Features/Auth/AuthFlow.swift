import SwiftUI
import DipperKit

/// Entrar ⇄ Crear cuenta. Las transiciones son las de NavigationStack (entra por la derecha, gesto de volver).
struct AuthFlow: View {
    @State private var path: [Route] = []
    enum Route: Hashable { case register }

    var body: some View {
        NavigationStack(path: $path) {
            LoginView(onRegister: { path.append(.register) })
                .navigationDestination(for: Route.self) { _ in RegisterView(onBack: { path.removeLast() }) }
                .toolbar(.hidden, for: .navigationBar)
        }
    }
}

/// Estructura común de una pantalla: márgenes de 20 y fondo --bg.
struct Screen<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        content
            .padding(.horizontal, 20)
            .padding(.bottom, 16)
            .frame(maxWidth: 480, maxHeight: .infinity, alignment: .top)
            .frame(maxWidth: .infinity)
            .background(Theme.bg.ignoresSafeArea())
    }
}

/// Pantalla de formulario: con el teclado abierto el contenido se desplaza dentro de la zona segura en lugar de
/// subir bajo la barra de estado, y se cierra el teclado al arrastrar. Sin teclado ocupa justo el alto de la pantalla.
struct FormScreen<Content: View>: View {
    var opaque = true      // false: deja ver lo que haya detrás (las bandas de Entrar)
    let content: Content
    init(opaque: Bool = true, @ViewBuilder content: () -> Content) { self.opaque = opaque; self.content = content() }
    var body: some View {
        GeometryReader { geo in
            ScrollView {
                content
                    .padding(.horizontal, 20)
                    .padding(.bottom, 16)
                    .frame(maxWidth: 480)
                    .frame(maxWidth: .infinity, minHeight: geo.size.height, alignment: .top)
            }
            .scrollDismissesKeyboard(.interactively)
            .scrollBounceBehavior(.basedOnSize)
        }
        .background(opaque ? Theme.bg.ignoresSafeArea() : Color.clear.ignoresSafeArea())
    }
}

extension View {
    /// Lista que llega hasta el borde inferior de la pantalla (sin franja vacía bajo el último elemento) y deja un margen al final.
    /// También ocupa todo el ancho (con margen de 20 dentro) para que las filas deslizables lleguen al borde sin cortes.
    func edgeToEdgeScroll() -> some View {
        self.ignoresSafeArea(.container, edges: .bottom).padding(.bottom, -16).contentMargins(.bottom, 52, for: .scrollContent)
            .padding(.horizontal, -20).contentMargins(.horizontal, 20, for: .scrollContent)
    }

    /// Scroll vertical a todo el ancho (margen de 20 dentro), sin tocar el borde inferior.
    func fullWidthScroll() -> some View {
        self.padding(.horizontal, -20).contentMargins(.horizontal, 20, for: .scrollContent)
    }

    /// Fila deslizable que llega hasta el borde de la pantalla: empieza alineada al margen y se desliza por debajo, sin cortes.
    func edgeToEdgeRow() -> some View {
        self.padding(.horizontal, -20).contentMargins(.horizontal, 20, for: .scrollContent).scrollClipDisabled()
    }
}

// MARK: - Animaciones de la PWA (ver docs/componentes.md › Animaciones). Con "Reducir movimiento" no hay ninguna.

/// `stick`: entra desde 0,9 y −10 con rebote (600 ms). Tarjeta resuelta, Todo al día.
private struct StickIn: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var shown = false
    func body(content: Content) -> some View {
        content.scaleEffect(shown || reduce ? 1 : 0.9).offset(y: shown || reduce ? 0 : -10).opacity(shown || reduce ? 1 : 0)
            .onAppear { withAnimation(.spring(response: 0.6, dampingFraction: 0.55)) { shown = true } }
    }
}

/// `plop`: aparece desde 0,4 con rebote (700 ms). Check de Nuevo gasto.
private struct PlopIn: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var shown = false
    func body(content: Content) -> some View {
        content.scaleEffect(shown || reduce ? 1 : 0.4).opacity(shown || reduce ? 1 : 0)
            .onAppear { withAnimation(.spring(response: 0.7, dampingFraction: 0.45)) { shown = true } }
    }
}

/// `card-in`: sube 40 y gira −3° al entrar (700 ms). Tarjeta grande del detalle.
private struct CardIn: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var shown = false
    func body(content: Content) -> some View {
        content.offset(y: shown || reduce ? 0 : 40).rotationEffect(.degrees(shown || reduce ? 0 : -3)).opacity(shown || reduce ? 1 : 0)
            .onAppear { withAnimation(.spring(response: 0.7, dampingFraction: 0.6)) { shown = true } }
    }
}

/// `wob`: tiembla ±1,2° cada 7 s. Categoría pasada de presupuesto.
private struct Wobble: ViewModifier {
    let active: Bool
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        if active && !reduce {
            TimelineView(.animation(minimumInterval: 1 / 30)) { ctx in
                let t = ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 7)
                let angle = t < 0.5 ? sin(t / 0.5 * 4 * .pi) * 1.2 * (1 - t / 0.5) : 0
                content.rotationEffect(.degrees(angle))
            }
        } else { content }
    }
}

extension View {
    func stickIn() -> some View { modifier(StickIn()) }
    func plopIn() -> some View { modifier(PlopIn()) }
    func cardIn() -> some View { modifier(CardIn()) }
    func wobble(_ active: Bool) -> some View { modifier(Wobble(active: active)) }
}
