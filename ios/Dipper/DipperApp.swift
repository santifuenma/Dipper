import SwiftUI
import DipperKit

@main
struct DipperApp: App {
    @State private var session: SessionStore
    @State private var data: DataStore
    @State private var gastos = ExpenseQueue()
    @Environment(\.scenePhase) private var phase

    init() {
        DipperFont.register()
        let api = AppEnvironment.api
        _session = State(initialValue: SessionStore(api: api))
        _data = State(initialValue: DataStore(api: api))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .environment(data)
                .environment(gastos)
                .task {
                    #if DEBUG
                    // Solo en Debug: `-devEmail x -devPassword y` al lanzar entra solo (para comprobar la app sin tocar la pantalla).
                    let args = ProcessInfo.processInfo.arguments
                    if args.contains("-devSignedOut") { AppEnvironment.api.tokens.save(nil) }
                    if let e = args.firstIndex(of: "-devEmail"), let p = args.firstIndex(of: "-devPassword"), e + 1 < args.count, p + 1 < args.count {
                        try? await session.login(email: args[e + 1], password: args[p + 1])
                        return
                    }
                    #endif
                    await session.start()
                }
                .onChange(of: phase) { _, new in
                    if new == .background { session.lockIfNeeded() }
                    if new == .active {
                        Task {
                            await AppEnvironment.queue.flush(using: AppEnvironment.api)   // pagos que quedaron sin enviar
                            if case .signedIn = session.state {
                                data.refresh()
                                await Notifier.refreshBadge()
                            }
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
    @Environment(ExpenseQueue.self) private var gastos
    @Environment(\.scenePhase) private var phase
    @AppStorage(Aspecto.key) private var aspecto = Aspecto.claro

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
        .preferredColorScheme(aspecto.scheme)
        .onChange(of: session.state, initial: true) { _, s in
            switch s {
            case .signedIn(let user): gastos.owner = user.id.map(String.init)
            case .signedOut: gastos.owner = nil; data.forget()
            default: break
            }
        }
        // Los gastos apuntados sin conexión salen al entrar, al volver a la app y al volver la red.
        .task(id: [AnyHashable(gastos.owner), AnyHashable(phase)]) {
            guard gastos.owner != nil, phase == .active else { return }
            await gastos.send(using: data)
            // El iPhone no siempre avisa de que ha vuelto la conexión: mientras falte, se pregunta cada 15 segundos.
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                guard !Task.isCancelled else { return }
                if gastos.hasToSend { await gastos.send(using: data) } else if data.offline { await data.ping() }
            }
        }
        .onChange(of: data.offline) { _, off in
            guard !off, gastos.owner != nil else { return }
            data.refresh()
            Task { await gastos.send(using: data) }
        }
    }
}
