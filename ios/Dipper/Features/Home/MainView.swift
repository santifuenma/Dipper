import SwiftUI
import DipperKit

/// Pantallas a las que se llega desde otras (ver el mapa de docs/pantallas.md).
enum Route: Hashable {
    case tarjeta(Int), categoria(Int), movimientos(card: Int?, category: Int?)
    case pago(Int), historial, ajustes, porRevisar, nuevoGasto, presupuesto
}

/// El mes que se está viendo se conserva al ir a Ver tarjeta, Ver categoría, Movimientos y Presupuesto.
@MainActor @Observable
final class MonthSelection { var month: String? }

struct MainView: View {
    let user: User
    @State private var path: [Route] = []
    @State private var selection = MonthSelection()

    var body: some View {
        NavigationStack(path: $path) {
            InicioView(user: user, path: $path)
                .toolbar(.hidden, for: .navigationBar)
                .navigationDestination(for: Route.self) { route in
                    Group {
                        switch route {
                        case .tarjeta(let id): VerTarjetaView(id: id, path: $path)
                        case .categoria(let id): VerCategoriaView(id: id, path: $path)
                        case .movimientos(let c, let k): MovimientosView(card: c, category: k, path: $path)
                        case .pago(let id): PagoView(id: id)
                        case .historial: HistorialView(path: $path)
                        case .ajustes: AjustesView(user: user)
                        case .porRevisar: ComingSoonView(title: "Por revisar")
                        case .nuevoGasto: ComingSoonView(title: "Nuevo gasto")
                        case .presupuesto: ComingSoonView(title: "Presupuesto")
                        }
                    }
                    .toolbar(.hidden, for: .navigationBar)
                }
        }
        .environment(selection)
    }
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

/// Carga con la idea de `swr()`: enseña lo último que se sabe y lo actualiza al llegar.
/// Si ya se enseñó algo y la red falla, no se avisa de error: se queda lo que había.
struct Loadable<Value, Content: View>: View {
    let cached: () -> Value?
    let load: () async throws -> Value
    var id: AnyHashable = 0
    @ViewBuilder let content: (Value) -> Content
    @State private var value: Value?
    @State private var error: String?

    var body: some View {
        Group {
            if let value { content(value) }
            else if let error { ErrorText(error).padding(20) }
            else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
        }
        .task(id: id) {
            if let c = cached() { value = c }
            do { value = try await load(); error = nil }
            catch { if value == nil { self.error = error.localizedDescription } }
        }
    }
}
