import SwiftUI
import DipperKit

private struct ToTopKey: EnvironmentKey { static let defaultValue = 0 }
extension EnvironmentValues {
    /// Cambia al tocar la sección en la que ya se está: la lista sube arriba.
    var toTop: Int {
        get { self[ToTopKey.self] }
        set { self[ToTopKey.self] = newValue }
    }
}

private struct AbrirGastoKey: EnvironmentKey { static var defaultValue: (String?) -> Void { { _ in } } }
extension EnvironmentValues {
    /// Abre Nuevo gasto; con la clave de uno pendiente de enviar, para corregirlo.
    var abrirGasto: (String?) -> Void {
        get { self[AbrirGastoKey.self] }
        set { self[AbrirGastoKey.self] = newValue }
    }
}

/// Lista de una sección: vuelve arriba al tocar su icono en la barra.
struct SeccionScroll<Content: View>: View {
    /// Al cambiar (otro filtro, otro mes), la lista empieza desde arriba.
    var restart: AnyHashable = 0
    @ViewBuilder let content: Content
    @Environment(\.toTop) private var toTop
    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 0) {
                    Color.clear.frame(height: 0).id("arriba")
                    content
                }
            }
            .onChange(of: toTop) { withAnimation(.easeInOut(duration: 0.35)) { proxy.scrollTo("arriba", anchor: .top) } }
            .onChange(of: restart) { proxy.scrollTo("arriba", anchor: .top) }
        }
    }
}

/// Inicio · Historial · Comparar · Presupuesto, con la barra siempre abajo. Entre ellas no se apila: la barra se queda quieta y el
/// contenido entra desde el lado de la sección. Todo lo demás es detalle y la tapa (va en el NavigationStack de MainView).
struct SeccionesView: View {
    let user: User
    @Binding var path: [Route]
    @Environment(MonthSelection.self) private var selection
    @State private var active = Self.first
    @State private var direction: CGFloat = 0
    @State private var toTop = 0
    @State private var expense: GastoAbierto?

    private struct GastoAbierto: Identifiable { let id = UUID(), waiting: String? }

    var body: some View {
        VStack(spacing: 0) {
            section.modifier(Entrada(dir: direction)).id(active)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            BarraSecciones(active: active, onSelect: select, onAdd: { expense = GastoAbierto(waiting: nil) })
        }
        .background(Theme.bg.ignoresSafeArea())
        .ignoresSafeArea(.keyboard)
        .environment(\.sheetsAboveBar, true)
        .environment(\.toTop, toTop)
        .environment(\.abrirGasto, { expense = GastoAbierto(waiting: $0) })
        .overlayPreferenceValue(SheetKey.self) { SheetLayer(items: $0) }
        .fullScreenCover(item: $expense) { NuevoGastoView(waiting: $0.waiting) }
        #if DEBUG
        .onAppear { if ProcessInfo.processInfo.arguments.contains("nuevoGasto") { expense = GastoAbierto(waiting: nil) } }
        #endif
    }

    @ViewBuilder private var section: some View {
        switch active {
        case .inicio: InicioView(path: $path, go: select)
        case .historial: HistorialView(only: nil, path: $path)
        case .comparar: CompararView()
        case .presupuesto: PresupuestoView()
        }
    }

    private func select(_ s: Seccion) {
        guard s != active else {
            toTop += 1
            if s == .inicio { selection.month = nil }   // tocar Inicio estando en Inicio: al mes en marcha
            return
        }
        direction = s.rawValue > active.rawValue ? 1 : -1
        active = s
    }

    /// Solo en Debug: `-devSeccion presupuesto` abre esa sección al lanzar (para comparar pantallas sin tocar).
    private static var first: Seccion {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-devSeccion"), i + 1 < args.count {
            return Seccion.allCases.first { "\($0)" == args[i + 1] } ?? .inicio
        }
        #endif
        return .inicio
    }
}

/// Comparar todavía no está hecha en la app de iPhone (fase 5 de docs/ios-app.md).
struct CompararView: View {
    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Comparar")
                EmptyNote("Esta pantalla todavía no está en la app de iPhone. De momento puedes verla en la web.").padding(.top, 16)
            }
        }
    }
}
