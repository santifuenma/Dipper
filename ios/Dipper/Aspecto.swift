import SwiftUI
import DipperKit

/// Aspecto de la app en este iPhone (como public/js/aspecto.js): claro de partida, oscuro o el que tenga el sistema.
/// Es del dispositivo, no de la cuenta: no se borra al salir.
enum Aspecto: String, CaseIterable {
    case claro, oscuro, auto
    static let key = "dipper_aspecto"

    var title: String {
        switch self { case .claro: "Claro"; case .oscuro: "Oscuro"; case .auto: "Automático" }
    }
    /// Lo que se le pide a iOS; nil = lo que diga el sistema.
    var scheme: ColorScheme? {
        switch self { case .claro: .light; case .oscuro: .dark; case .auto: nil }
    }
}

/// Hoja "Aspecto": se aplica al tocar, con la hoja abierta para ver cómo queda.
struct AspectoSheet: View {
    @AppStorage(Aspecto.key) private var aspecto = Aspecto.claro
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SheetTitle("Aspecto", text: "Automático usa el mismo que tu iPhone.")
            HStack(spacing: 8) {
                ForEach(Aspecto.allCases, id: \.self) { a in
                    Button { aspecto = a } label: {
                        Text(a.title).font(DipperFont.label(14)).foregroundStyle(Theme.ink).lineLimit(1)
                            .frame(maxWidth: .infinity).frame(height: 44)
                            .background(aspecto == a ? Theme.lima : Theme.surface, in: Capsule())
                            .overlay(Capsule().strokeBorder(aspecto == a ? Theme.ink : Theme.line, lineWidth: Theme.lineWidth))
                            .papel(aspecto == a)
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(aspecto == a ? .isSelected : [])
                }
            }
            .padding(.top, 16)
        }
    }
}
