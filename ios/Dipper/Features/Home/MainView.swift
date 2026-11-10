import SwiftUI
import DipperKit

/// Pantallas a las que se llega desde otras (ver el mapa de docs/pantallas.md).
enum Route: Hashable {
    case tarjeta(Int), categoria(Int), movimientos(card: Int?, category: Int?)
    case pago(Int), historial, ajustes, porRevisar, presupuesto
    case tarjetas, categorias, tarjetaForm(Int?), categoriaForm(Int?), tarjetaNueva(wallet: String), conectarApplePay
}

/// El mes que se está viendo se conserva al ir a Ver tarjeta, Ver categoría, Movimientos y Presupuesto.
@MainActor @Observable
final class MonthSelection { var month: String? }

struct MainView: View {
    let user: User
    @State private var path: [Route] = []
    @State private var selection = MonthSelection()
    @Namespace private var zoomNS
    @Environment(SessionStore.self) private var session

    var body: some View {
        NavigationStack(path: $path) {
            InicioView(user: user, path: $path)
                .toolbar(.hidden, for: .navigationBar)
                .navigationDestination(for: Route.self) { route in
                    Group {
                        switch route {
                        case .tarjeta(let id): VerTarjetaView(id: id, path: $path).zoomDestination("card\(id)", zoomNS)
                        case .categoria(let id): VerCategoriaView(id: id, path: $path).zoomDestination("cat\(id)", zoomNS)
                        case .movimientos(let c, let k): MovimientosView(card: c, category: k, path: $path)
                        case .pago(let id): PagoView(id: id)
                        case .historial: HistorialView(path: $path)
                        case .ajustes: AjustesView(user: user, path: $path)
                        case .porRevisar: PorRevisarView(path: $path)
                        case .presupuesto: PresupuestoView()
                        case .tarjetas: TarjetasView(path: $path)
                        case .categorias: CategoriasView(path: $path)
                        case .tarjetaForm(let id): TarjetaFormView(id: id)
                        case .tarjetaNueva(let w): TarjetaFormView(id: nil, wallet: w)
                        case .conectarApplePay: ConectarApplePayView()
                        case .categoriaForm(let id): CategoriaFormView(id: id)
                        }
                    }
                    .toolbar(.hidden, for: .navigationBar)
                }
        }
        .environment(selection)
        .environment(\.zoomNamespace, zoomNS)
        // "¿Entrar con Face ID la próxima vez?": una sola vez, tras entrar con contraseña.
        .dipperSheet(isPresented: Binding(get: { session.shouldOfferFaceId }, set: { if !$0 { session.dismissFaceIdOffer() } })) { close in
            VStack(alignment: .leading, spacing: 0) {
                Dots(size: 26)
                Text("¿Entrar con Face ID la próxima vez?").font(DipperFont.title(28)).tracking(-0.8).foregroundStyle(Theme.ink).padding(.top, 14)
                Text("Así no tendrás que escribir la contraseña.").font(DipperFont.text(16)).foregroundStyle(Theme.muted).padding(.top, 10)
                Button("Activar") { Task { _ = await session.enableFaceId(); close() } }.buttonStyle(WideButtonStyle(.lima)).padding(.top, 18)
                Button("Ahora no") { close() }.buttonStyle(WideButtonStyle(.white)).padding(.top, 10)
            }
        }
        #if DEBUG
        .task { if let r = Self.debugRoute() { path = [r] } }
        #endif
    }

    #if DEBUG
    /// Solo en Debug: `-devRoute pago:4` abre esa pantalla al lanzar (para comparar pantallas sin tocar).
    static func debugRoute() -> Route? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-devRoute"), i + 1 < args.count else { return nil }
        let parts = args[i + 1].split(separator: ":").map(String.init)
        let n = parts.count > 1 ? Int(parts[1]) : nil
        switch parts[0] {
        case "tarjeta": return n.map { .tarjeta($0) }
        case "categoria": return n.map { .categoria($0) }
        case "movimientos": return .movimientos(card: nil, category: nil)
        case "pago": return n.map { .pago($0) }
        case "historial": return .historial
        case "ajustes": return .ajustes
        case "porRevisar": return .porRevisar
        case "presupuesto": return .presupuesto
        case "tarjetas": return .tarjetas
        case "categorias": return .categorias
        case "tarjetaForm": return .tarjetaForm(n)
        case "categoriaForm": return .categoriaForm(n)
        case "conectarApplePay": return .conectarApplePay
        default: return nil
        }
    }
    #endif
}

struct ComingSoonView: View {
    let title: String
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        Screen {
            VStack(spacing: 12) {
                TopBar(title, onBack: { dismiss() })
                Spacer()
                Text("Llega en una próxima fase.").font(DipperFont.body(16)).foregroundStyle(Theme.muted)
                Spacer()
            }
        }
    }
}

private struct TaskKey: Hashable { let id: AnyHashable; let generation: Int }

/// Carga con la idea de `swr()`: enseña lo último que se sabe y lo actualiza al llegar.
/// Si ya se enseñó algo y la red falla, no se avisa de error: se queda lo que había.
struct Loadable<Value, Content: View>: View {
    let cached: () -> Value?
    let load: () async throws -> Value
    var id: AnyHashable = 0
    @ViewBuilder let content: (Value) -> Content
    @State private var value: Value?
    @State private var error: String?
    @Environment(DataStore.self) private var store

    var body: some View {
        Group {
            if let value { content(value) }
            else if let error { ErrorText(error).padding(20) }
            else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
        }
        // Tras cualquier cambio (generation) se vuelve a pedir: nunca se queda lo anterior a tu propio cambio.
        .task(id: TaskKey(id: id, generation: store.generation)) {
            if let c = cached() { value = c }
            do { value = try await load(); error = nil }
            catch { if value == nil { self.error = error.localizedDescription } }
        }
    }
}
