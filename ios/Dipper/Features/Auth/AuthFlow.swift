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
