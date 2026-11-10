import Foundation

// URL base de la API (D7).
//  - Simulador en Debug: el servidor local (`npm run dev`, puerto 8787), que el simulador alcanza en localhost.
//  - iPhone real (Debug desde Xcode o Release): el servidor real. Para probar con datos de prueba, cambiar `production` por
//    https://dipper-pruebas.dipper-app.workers.dev (tiene su propia base de datos y deja crear cuentas).
enum Config {
    static let production = URL(string: "https://dipper.dipper-app.workers.dev")!

    static let baseURL: URL = {
        #if DEBUG && targetEnvironment(simulator)
        return URL(string: "http://localhost:8787")!
        #else
        return production
        #endif
    }()
}
