import Foundation
import DipperKit

/// Lo que comparten la app y la acción de Atajos (que puede ejecutarse sin abrir la app).
enum AppEnvironment {
    static let api = APIClient(baseURL: Config.baseURL, tokens: KeychainTokenStore())
    static let queue = PaymentQueue()

    /// Solo en Debug: `-devImporte 27×2` abre los teclados con eso ya escrito (para comparar pantallas sin tocar).
    static var devAmount: String {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-devImporte"), i + 1 < args.count { return args[i + 1] }
        #endif
        return ""
    }
}
