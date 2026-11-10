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
