import AppIntents
import DipperKit

/// Acción de Atajos "Registrar pago en Dipper". La automatización *Transacción* la llama directamente, sin cola
/// en iCloud ni atajo aparte: la acción guarda el pago en el iPhone y lo envía; si no hay conexión, queda en la
/// cola y se envía cuando la app se abre o la próxima vez que se ejecuta la acción.
struct RegistrarPagoIntent: AppIntent {
    static let title: LocalizedStringResource = "Registrar pago en Dipper"
    static let description = IntentDescription("Guarda un pago de Apple Pay en Dipper para repartirlo por tarjetas y categorías.")
    static let openAppWhenRun = false

    @Parameter(title: "Importe", description: "La cantidad del pago, tal como la manda Atajos (por ejemplo 12,50 €).")
    var importe: String

    @Parameter(title: "Comercio")
    var comercio: String

    @Parameter(title: "Tarjeta", description: "El nombre de la tarjeta en Wallet.")
    var tarjeta: String?

    @Parameter(title: "Fecha", description: "Opcional: si no llega, se usa el momento del pago.")
    var fecha: String?

    static var parameterSummary: some ParameterSummary {
        Summary("Registrar \(\.$importe) en \(\.$comercio) con \(\.$tarjeta)")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        await AppEnvironment.queue.enqueue(importe: importe, comercio: comercio, tarjeta: tarjeta ?? "", fecha: fecha)
        switch await AppEnvironment.queue.flush(using: AppEnvironment.api) {
        case .sent:
            await Notifier.afterPayment()
            return .result(dialog: "Pago guardado en Dipper.")
        case .kept(let n): return .result(dialog: "Pago guardado en el iPhone. Se enviará a Dipper cuando haya conexión (\(n) en espera).")
        case .dropped: return .result(dialog: "Dipper no pudo leer ese pago.")
        }
    }
}

/// Hace que "Registrar pago en Dipper" aparezca sola en Atajos, Siri y Spotlight, sin tener que buscarla en la lista de acciones.
/// (iOS no deja que una app cree la automatización *Transacción*: eso lo hace el usuario una vez, con la guía de Ajustes.)
struct DipperShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: RegistrarPagoIntent(),
            phrases: ["Registrar un pago en \(.applicationName)", "Apuntar un gasto en \(.applicationName)"],
            shortTitle: "Registrar pago",
            systemImageName: "creditcard"
        )
    }
}
