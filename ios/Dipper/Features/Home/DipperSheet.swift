import SwiftUI
import DipperKit

// Hoja inferior como la de la PWA (`openSheet()`, `.sheet-bg` / `.sheet`): fondo oscurecido al 35 %, hoja flotante con 8 de margen,
// esquinas de 30 arriba y 48 abajo (concéntricas con las de la pantalla) y padding 26/22. Sube en 0,5 s y se va hacia abajo en 0,28.
// Las de escribir (`writes`) no suben: aparecen ya por encima del teclado.

struct SheetItem: Identifiable {
    let id: AnyHashable
    let dismissible: Bool
    let writes: Bool
    let close: () -> Void
    let view: AnyView
}

/// Las hojas abiertas dentro de una sección se pintan por encima de la barra de secciones (ver SeccionesView).
struct SheetKey: PreferenceKey {
    static var defaultValue: [SheetItem] { [] }
    static func reduce(value: inout [SheetItem], nextValue: () -> [SheetItem]) { value += nextValue() }
}

private struct SheetsAboveBarKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// Dentro de una sección: la hoja no se pinta aquí, la pinta quien tiene la barra.
    var sheetsAboveBar: Bool {
        get { self[SheetsAboveBarKey.self] }
        set { self[SheetsAboveBarKey.self] = newValue }
    }
}

struct SheetLayer: View {
    let items: [SheetItem]
    private static let shape = UnevenRoundedRectangle(topLeadingRadius: 30, bottomLeadingRadius: 48, bottomTrailingRadius: 48, topTrailingRadius: 30)

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.clear.allowsHitTesting(false)
            ForEach(items) { s in
                Theme.scrim.ignoresSafeArea()
                    .onTapGesture { if s.dismissible { s.close() } }
                    .transition(.asymmetric(insertion: .opacity.animation(.easeOut(duration: 0.3)), removal: .opacity.animation(Self.leave)))
                    .accessibilityHidden(true)
                s.view
                    .padding(EdgeInsets(top: 26, leading: 22, bottom: max(22, Pantalla.insets.bottom + 4), trailing: 22))
                    .frame(maxWidth: .infinity)
                    .background(Theme.surface, in: Self.shape)
                    .overlay(Self.shape.strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                    .padding(.horizontal, 8).padding(.bottom, 8)
                    .ignoresSafeArea(.container, edges: .bottom)
                    .transition(.asymmetric(insertion: s.writes ? .opacity.animation(.easeOut(duration: 0.25)) : .move(edge: .bottom).animation(.timingCurve(0.32, 0.72, 0, 1, duration: 0.5)),
                                            removal: .move(edge: .bottom).animation(Self.leave)))
                    .accessibilityAddTraits(.isModal)
            }
        }
        .animation(.default, value: items.map(\.id))
    }

    private static let leave = Animation.timingCurve(0.4, 0, 0.7, 0.2, duration: 0.28)
}

private struct DipperSheet<Sheet: View>: ViewModifier {
    @Binding var isPresented: Bool
    let dismissible: Bool
    let writes: Bool
    let sheet: (@escaping () -> Void) -> Sheet
    @State private var id = UUID()

    func body(content: Content) -> some View {
        let close = { isPresented = false }
        content.modifier(Hojas(items: isPresented ? [SheetItem(id: id, dismissible: dismissible, writes: writes, close: close, view: AnyView(sheet(close)))] : []))
    }
}

/// Pinta las hojas encima del contenido o, dentro de una sección, se las pasa a quien tiene la barra.
private struct Hojas: ViewModifier {
    let items: [SheetItem]
    @Environment(\.sheetsAboveBar) private var aboveBar

    func body(content: Content) -> some View {
        if aboveBar {
            content.preference(key: SheetKey.self, value: items)
        } else {
            ZStack {
                // Con el teclado abierto en la hoja, lo de detrás no se mueve.
                content.ignoresSafeArea(.keyboard, edges: items.isEmpty ? [] : .bottom)
                SheetLayer(items: items)
            }
        }
    }
}

extension View {
    func dipperSheet<S: View>(isPresented: Binding<Bool>, dismissible: Bool = true, writes: Bool = false, @ViewBuilder content: @escaping (@escaping () -> Void) -> S) -> some View {
        modifier(DipperSheet(isPresented: isPresented, dismissible: dismissible, writes: writes, sheet: content))
    }

    /// Una pantalla con varias hojas: la abierta es `item`. Cerrar antes de llamar a lo que haya elegido, por si eso abre otra.
    func dipperSheet<I: Identifiable, S: View>(item: Binding<I?>, writes: (I) -> Bool = { _ in false }, @ViewBuilder content: (I, @escaping () -> Void) -> S) -> some View {
        let close = { item.wrappedValue = nil }
        let items = item.wrappedValue.map { [SheetItem(id: AnyHashable($0.id), dismissible: true, writes: writes($0), close: close, view: AnyView(content($0, close)))] } ?? []
        return modifier(Hojas(items: items))
    }
}

/// Título de una hoja (28/800) y, si hace falta, su explicación (16/500).
struct SheetTitle: View {
    let title: String
    let text: String
    init(_ title: String, text: String = "") { self.title = title; self.text = text }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(DipperFont.title(28)).tracking(-0.8).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
            if !text.isEmpty { Text(text).font(DipperFont.text(16)).foregroundStyle(Theme.muted) }
        }
        .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }
}
