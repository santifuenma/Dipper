import SwiftUI
import DipperKit

@main
struct DipperApp: App {
    @State private var session = SessionStore(api: APIClient(baseURL: Config.baseURL, tokens: KeychainTokenStore()))
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .task { await session.start() }
                .onChange(of: phase) { _, new in if new == .background { session.lockIfNeeded() } }
        }
    }
}

/// Qué pantalla toca según la sesión: Entrar, desbloquear con Face ID o Inicio.
struct RootView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            switch session.state {
            case .launching: EmptyView()
            case .signedOut: AuthFlow().transition(.opacity)
            case .locked: LockView().transition(.opacity)
            case .signedIn(let user): HomePlaceholder(user: user).transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.3), value: session.state)
    }
}
