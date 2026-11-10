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
    @ViewBuilder let content: Content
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
        .background(Theme.bg.ignoresSafeArea())
    }
}
