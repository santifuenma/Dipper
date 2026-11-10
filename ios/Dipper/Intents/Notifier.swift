import Foundation
import UserNotifications
import DipperKit

/// Avisos locales (no hace falta cuenta de pago de Apple Developer): al llegar un pago por revisar, la acción de
/// Atajos avisa en el propio iPhone y pone el número en el icono. Sin APNs no hay aviso si la acción no se ejecuta
/// (por ejemplo, un pago que llega por el enlace de otro dispositivo): para eso, al abrir la app se actualiza el número.
enum Notifier {
    static let center = UNUserNotificationCenter.current()

    static func status() async -> UNAuthorizationStatus { await center.notificationSettings().authorizationStatus }

    /// Pide permiso (solo tras un toque del usuario).
    @discardableResult
    static func requestPermission() async -> Bool {
        (try? await center.requestAuthorization(options: [.alert, .badge, .sound])) ?? false
    }

    static func setBadge(_ n: Int) async { try? await center.setBadgeCount(n) }

    /// Tras guardar un pago: si hay pagos por revisar, número en el icono y aviso.
    static func afterPayment() async {
        guard let count = try? await AppEnvironment.api.pendingCount() else { return }
        await setBadge(count)
        guard count > 0, await status() == .authorized else { return }
        let content = UNMutableNotificationContent()
        content.title = count == 1 ? "1 pago por revisar" : "\(count) pagos por revisar"
        content.body = "¿En qué categoría lo ponemos?"
        content.sound = .default
        // Mismo identificador: el aviso nuevo sustituye al anterior (se agrupan).
        try? await center.add(UNNotificationRequest(identifier: "dipper-pending", content: content, trigger: nil))
    }

    /// Al abrir la app: el número del icono se pone al día y se quitan los avisos ya vistos.
    static func refreshBadge() async {
        guard let count = try? await AppEnvironment.api.pendingCount() else { return }
        await setBadge(count)
        if count == 0 { center.removeAllDeliveredNotifications() }
    }
}
