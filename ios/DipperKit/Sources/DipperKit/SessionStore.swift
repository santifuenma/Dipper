import Foundation
import LocalAuthentication
import Observation

/// Desbloqueo con Face ID (o código del iPhone). Se inyecta para poder probar sin hardware.
public protocol Biometrics: Sendable {
    var isAvailable: Bool { get }
    func authenticate(reason: String) async -> Bool
}

public struct DeviceBiometrics: Biometrics {
    public init() {}
    public var isAvailable: Bool {
        var err: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
    }
    public func authenticate(reason: String) async -> Bool {
        (try? await LAContext().evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason)) ?? false
    }
}

/// Estado de la sesión de la app: qué pantalla toca (Entrar, desbloquear o Inicio).
/// Reglas: solo un 401 devuelve a Entrar; sin red se abre con el último usuario conocido.
@MainActor @Observable
public final class SessionStore {
    public enum State: Equatable {
        case launching, signedOut, locked, signedIn(User)
    }

    public private(set) var state: State = .launching
    public private(set) var faceIdEnabled: Bool
    /// Tras entrar con contraseña, el Inicio ofrece activar Face ID una sola vez.
    public private(set) var shouldOfferFaceId = false

    public let api: APIClient
    private let biometrics: Biometrics
    private let defaults: UserDefaults
    private static let userKey = "dipper_user", faceKey = "dipper_faceid", offeredKey = "dipper_faceid_offered"

    public init(api: APIClient, biometrics: Biometrics = DeviceBiometrics(), defaults: UserDefaults = .standard) {
        self.api = api
        self.biometrics = biometrics
        self.defaults = defaults
        self.faceIdEnabled = defaults.bool(forKey: Self.faceKey)
    }

    public var canUseFaceId: Bool { biometrics.isAvailable }

    private var cachedUser: User? {
        defaults.data(forKey: Self.userKey).flatMap { try? JSONDecoder().decode(User.self, from: $0) }
    }

    /// Arranque: decide la pantalla inicial.
    public func start() async {
        guard api.tokens.load() != nil else { return finishSignedOut() }
        if faceIdEnabled && biometrics.isAvailable { state = .locked; return }
        await confirmSession()
    }

    /// Desbloquear con Face ID. Si falla, se queda en la pantalla de desbloqueo.
    public func unlock() async {
        guard case .locked = state else { return }
        if await biometrics.authenticate(reason: "Entra en Dipper") { await confirmSession() }
    }

    private func confirmSession() async {
        do {
            signIn(try await api.me())
        } catch let e as APIError where e.isUnauthorized {
            finishSignedOut()
        } catch {
            if let user = cachedUser { state = .signedIn(user) } else { finishSignedOut() }
        }
    }

    public func login(email: String, password: String) async throws {
        let user = try await api.login(email: email, password: password)
        signIn(user, offerFaceId: true)
    }

    public func register(name: String, email: String, password: String) async throws {
        let user = try await api.register(name: name, email: email, password: password)
        signIn(user, offerFaceId: true)
    }

    public func logout() async {
        await api.logout()
        finishSignedOut()
    }

    public func deleteAccount(password: String) async throws {
        try await api.deleteAccount(password: password)
        finishSignedOut()
    }

    public func enableFaceId() async -> Bool {
        guard biometrics.isAvailable, await biometrics.authenticate(reason: "Activa Face ID en Dipper") else { return false }
        faceIdEnabled = true
        defaults.set(true, forKey: Self.faceKey)
        shouldOfferFaceId = false
        return true
    }

    public func disableFaceId() {
        faceIdEnabled = false
        defaults.set(false, forKey: Self.faceKey)
    }

    public func dismissFaceIdOffer() {
        shouldOfferFaceId = false
        defaults.set(true, forKey: Self.offeredKey)
    }

    /// Bloquear de nuevo al volver de segundo plano (si Face ID está activado).
    public func lockIfNeeded() {
        if case .signedIn = state, faceIdEnabled, biometrics.isAvailable { state = .locked }
    }

    private func signIn(_ user: User, offerFaceId: Bool = false) {
        if let data = try? JSONEncoder().encode(user) { defaults.set(data, forKey: Self.userKey) }
        shouldOfferFaceId = offerFaceId && biometrics.isAvailable && !faceIdEnabled && !defaults.bool(forKey: Self.offeredKey)
        state = .signedIn(user)
    }

    /// Salir borra todo lo de la cuenta en el dispositivo.
    private func finishSignedOut() {
        api.tokens.save(nil)
        for k in [Self.userKey, Self.faceKey, Self.offeredKey] { defaults.removeObject(forKey: k) }
        faceIdEnabled = false
        shouldOfferFaceId = false
        state = .signedOut
    }
}
