import SwiftUI
import DipperKit

/// Pantallas a las que se llega desde otras (ver el mapa de docs/pantallas.md).
enum Route: Hashable {
    case tarjeta(Int), categoria(Int), historial(HistorialFilter)
    case pago(Int), ajustes, porRevisar
    case tarjetas, categorias, tarjetaForm(Int?), categoriaForm(Int?), tarjetaNueva(wallet: String), conectarApplePay
}

/// El mes que se está viendo se conserva al ir a Ver tarjeta, Ver categoría, Movimientos y Presupuesto.
@MainActor @Observable
final class MonthSelection {
    var month: String? { didSet { if month != oldValue { filter = nil } } }
    /// Filtro de Historial: se conserva al ir a otra sección y volver, mientras no se cambie de mes.
    var filter: HistorialFilter?
    /// Lo último que se pudo enseñar.
    @ObservationIgnored private var good: (month: String?, filter: HistorialFilter?) = (nil, nil)
    /// La última cifra grande que se vio en Inicio: desde ella cuenta la siguiente.
    @ObservationIgnored var shown = 0

    /// `current`: el mes en marcha se deja en nil, para seguir en él aunque cambie.
    func step(from month: String, by n: Int, current: String) {
        let m = Format.shiftMonth(self.month ?? month, by: n)
        self.month = m == current ? nil : m
    }

    /// Carga el mes o el filtro elegido. Si no llega y no hay nada guardado, se vuelve a lo que se estaba viendo: así nunca se enseñan
    /// los pagos de un mes o de una tarjeta como si fueran de otro.
    func load(_ data: DataStore, month: String?, filter: HistorialFilter?) async throws -> MonthResponse {
        do {
            let m = try await data.loadMonth(month, card: filter?.card, category: filter?.category)
            if self.month == month { good = (month, filter) }
            return m
        } catch {
            if !Task.isCancelled, self.month == month {
                if data.cached(month: month, card: filter?.card, category: filter?.category) != nil { good = (month, filter) }
                else { self.month = good.month; self.filter = good.filter }
            }
            throw error
        }
    }
}

struct MainView: View {
    let user: User
    @State private var path: [Route] = []
    @State private var selection = MonthSelection()
    @State private var olas = Olas()
    @State private var deshacer = Deshacer()
    @Environment(SessionStore.self) private var session
    @Environment(DataStore.self) private var data

    var body: some View {
        NavigationStack(path: $path) {
            SeccionesView(user: user, path: $path)
                .toolbar(.hidden, for: .navigationBar)
                .navigationDestination(for: Route.self) { route in
                    Group {
                        switch route {
                        case .tarjeta(let id): VerTarjetaView(id: id, path: $path)
                        case .categoria(let id): VerCategoriaView(id: id, path: $path).trasOlas()
                        case .historial(let f): HistorialView(only: f, path: $path)
                        case .pago(let id): PagoView(id: id)
                        case .ajustes: AjustesView(user: user, path: $path)
                        case .porRevisar: PorRevisarView(path: $path)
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
        .environment(olas)
        .environment(deshacer)
        .overlay { DeshacerBar(deshacer: deshacer, bottom: undoBottom) }
        .overlay { OlasView(olas: olas) }
        // Lo que necesita Nuevo gasto se deja guardado, para poder apuntar sin conexión.
        .task { _ = try? await data.loadForm() }
        // "¿Entrar con Face ID la próxima vez?": una sola vez, tras entrar con contraseña.
        .dipperSheet(isPresented: Binding(get: { session.shouldOfferFaceId }, set: { if !$0 { session.dismissFaceIdOffer() } })) { close in
            VStack(alignment: .leading, spacing: 0) {
                Dots(size: 26)
                SheetTitle("¿Entrar con Face ID la próxima vez?", text: "Así no tendrás que escribir la contraseña.").padding(.top, 14)
                Button("Activar") { Task { _ = await session.enableFaceId(); close() } }.buttonStyle(WideButtonStyle(.lima)).padding(.top, 18)
                Button("Ahora no") { close() }.buttonStyle(WideButtonStyle(.white)).padding(.top, 10)
            }
        }
        #if DEBUG
        .task { if let r = Self.debugRoute() { path = [r] } }
        #endif
    }

    /// La franja "Deshacer": sobre la barra de secciones; en Pago y Por revisar, en el sitio que le dejan; en las demás, sobre su botón.
    private var undoBottom: CGFloat {
        let free = max(0, 16 - Pantalla.insets.bottom)
        switch path.last {
        case nil: return BarraSecciones.alto + 2
        case .pago, .porRevisar: return free
        default: return free + 68
        }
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
        case "historialTarjeta": return n.map { .historial(.card($0)) }
        case "historialCategoria": return n.map { .historial(.category($0)) }
        case "pago": return n.map { .pago($0) }
        case "ajustes": return .ajustes
        case "porRevisar": return .porRevisar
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

/// Barra de una pantalla de detalle cuyo título sale de los datos. Está siempre, aunque no carguen, para poder volver; mientras se vuelven
/// a pedir se queda el título que había.
struct DetailBar<Right: View>: View {
    let title: String?
    let onBack: () -> Void
    @ViewBuilder let right: Right
    @State private var last = ""
    var body: some View {
        TopBar(title ?? last, onBack: onBack) { right }
            .onChange(of: title, initial: true) { if let title { last = title } }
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
