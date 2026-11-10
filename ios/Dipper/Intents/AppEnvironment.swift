import Foundation
import DipperKit

/// Lo que comparten la app y la acción de Atajos (que puede ejecutarse sin abrir la app).
enum AppEnvironment {
    static let api = APIClient(baseURL: Config.baseURL, tokens: KeychainTokenStore())
    static let queue = PaymentQueue()
}
