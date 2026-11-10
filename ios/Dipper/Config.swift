import Foundation

// URL base de la API. D7 pendiente: aún no están fijadas las de pruebas y producción.
// En Debug se usa el servidor local (`npm run dev`, puerto 8787), que el simulador alcanza en localhost.
enum Config {
    #if DEBUG
    static let baseURL = URL(string: "http://localhost:8787")!
    #else
    static let baseURL = URL(string: "https://dipper.example")!  // TODO D7: URL real
    #endif
}
