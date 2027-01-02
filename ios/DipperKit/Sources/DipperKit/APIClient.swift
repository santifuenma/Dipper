import Foundation

// Cliente de la API de Dipper. Se identifica como app nativa (X-Dipper-Client: app) para recibir el
// token en la respuesta y lo manda como Authorization: Bearer. Importes en céntimos, fechas en ms.
public struct APIError: Error, Equatable, LocalizedError {
    public let status: Int?
    public let message: String
    public var errorDescription: String? { message }
    public var isUnauthorized: Bool { status == 401 }
    public static let offline = "No hay conexión. Inténtalo de nuevo."
}

public protocol TokenStore: Sendable {
    func load() -> String?
    func save(_ token: String?)
}

public final class MemoryTokenStore: TokenStore, @unchecked Sendable {
    private var token: String?
    private let lock = NSLock()
    public init(token: String? = nil) { self.token = token }
    public func load() -> String? { lock.withLock { token } }
    public func save(_ token: String?) { lock.withLock { self.token = token } }
}

public struct APIClient: Sendable {
    public let baseURL: URL
    public let tokens: TokenStore
    let session: URLSession

    public init(baseURL: URL, tokens: TokenStore, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.tokens = tokens
        self.session = session
    }

    func request(_ path: String, body: (any Encodable)?) throws -> URLRequest {
        // Sin appendingPathComponent: escaparía el "?" de las consultas (month=…, tarjeta=…).
        let base = baseURL.absoluteString.hasSuffix("/") ? String(baseURL.absoluteString.dropLast()) : baseURL.absoluteString
        guard let url = URL(string: base + "/api" + path) else { throw APIError(status: nil, message: "Dirección no válida.") }
        var req = URLRequest(url: url)
        req.httpMethod = body == nil ? "GET" : "POST"
        req.setValue("app", forHTTPHeaderField: "X-Dipper-Client")
        if let token = tokens.load() { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONEncoder().encode(body)
        }
        return req
    }

    public func get<T: Decodable>(_ path: String, as type: T.Type = T.self) async throws -> T {
        try await send(path, body: nil)
    }

    public func post<T: Decodable>(_ path: String, body: some Encodable, as type: T.Type = T.self, timeout: TimeInterval? = nil) async throws -> T {
        try await send(path, body: body, timeout: timeout)
    }

    private func send<T: Decodable>(_ path: String, body: (any Encodable)?, timeout: TimeInterval? = nil) async throws -> T {
        let data: Data, res: URLResponse
        do {
            var req = try request(path, body: body)
            if let timeout { req.timeoutInterval = timeout }
            (data, res) = try await session.data(for: req)
        }
        catch { throw APIError(status: nil, message: APIError.offline) }
        let status = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let msg = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.error ?? APIError.offline
            throw APIError(status: status, message: msg)
        }
        do { return try JSONDecoder().decode(T.self, from: data) }
        catch { throw APIError(status: status, message: "Respuesta inesperada del servidor.") }
    }

    private struct ErrorBody: Decodable { let error: String? }
}

// MARK: - Sesión

public struct User: Codable, Equatable, Sendable {
    public let id: Int?
    public let name: String
    public let email: String
}

public struct SessionResponse: Decodable, Sendable {
    public let user: User
    public let token: String?
}

public struct LoginBody: Encodable { public let email: String, password: String
    public init(email: String, password: String) { self.email = email; self.password = password } }

public extension APIClient {
    /// Entra con correo y contraseña y guarda el token que devuelve el servidor.
    func login(email: String, password: String) async throws -> User {
        let r: SessionResponse = try await post("/auth/login", body: LoginBody(email: email, password: password))
        guard let token = r.token else { throw APIError(status: nil, message: "Respuesta inesperada del servidor.") }
        tokens.save(token)
        return r.user
    }

    /// Confirma la sesión guardada. Un 401 significa que hay que volver a Entrar.
    func me() async throws -> User { try await get("/auth/me", as: SessionResponse.self).user }
}

// MARK: - Cuenta

struct Empty: Encodable {}
public struct OK: Decodable, Sendable { public let ok: Bool? }

struct RegisterBody: Encodable { let name, email, password: String }
struct PasswordBody: Encodable { let current: String?; let next: String }
struct DeleteBody: Encodable { let password: String? }

public extension APIClient {
    /// Crea la cuenta y guarda el token (hoy solo la primera, salvo `REGISTRO_ABIERTO = "si"`).
    func register(name: String, email: String, password: String) async throws -> User {
        let r: SessionResponse = try await post("/auth/register", body: RegisterBody(name: name, email: email, password: password))
        guard let token = r.token else { throw APIError(status: nil, message: "Respuesta inesperada del servidor.") }
        tokens.save(token)
        return r.user
    }

    /// Cierra la sesión en el servidor (si falla la red no importa: el token local se borra igualmente).
    func logout() async {
        _ = try? await post("/auth/logout", body: Empty(), as: OK.self)
        tokens.save(nil)
    }

    /// Cambia la contraseña; el servidor cierra las demás sesiones.
    func changePassword(current: String?, next: String) async throws {
        _ = try await post("/auth/password", body: PasswordBody(current: current, next: next), as: OK.self)
    }

    /// Borra la cuenta y todos sus datos (lo exige el App Store).
    func deleteAccount(password: String?) async throws {
        _ = try await post("/auth/delete-account", body: DeleteBody(password: password), as: OK.self)
        tokens.save(nil)
    }
}
