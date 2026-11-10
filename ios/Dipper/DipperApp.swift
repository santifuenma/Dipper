import SwiftUI
import DipperKit

@main
struct DipperApp: App {
    @State private var session: SessionStore
    @State private var data: DataStore
    @Environment(\.scenePhase) private var phase

    init() {
        let api = AppEnvironment.api
        _session = State(initialValue: SessionStore(api: api))
        _data = State(initialValue: DataStore(api: api))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .environment(data)
                .task { await session.start() }
                .onChange(of: phase) { _, new in
                    if new == .background { session.lockIfNeeded() }
                    if new == .active {
                        Task {
                            await AppEnvironment.queue.flush(using: AppEnvironment.api)   // pagos que quedaron sin enviar
                            if case .signedIn = session.state { await Notifier.refreshBadge() }
                        }
                    }
                }
        }
    }
}

/// Qué pantalla toca según la sesión: Entrar, desbloquear con Face ID o la app.
struct RootView: View {
    @Environment(SessionStore.self) private var session
    @Environment(DataStore.self) private var data

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            switch session.state {
            case .launching: EmptyView()
            case .signedOut: AuthFlow().transition(.opacity)
            case .locked: LockView().transition(.opacity)
            case .signedIn(let user): MainView(user: user).transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.3), value: session.state)
        .onChange(of: session.state) { _, s in if s == .signedOut { data.forget() } }
    }
}
