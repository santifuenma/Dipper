import Foundation
import XCTest
@testable import DipperKit

final class StubProtocol: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var handler: ((URLRequest) -> (Int, String))?
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let (status, body) = Self.handler!(request)
        let res = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: res, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

func makeClient(token: String? = nil) -> (APIClient, MemoryTokenStore) {
    let cfg = URLSessionConfiguration.ephemeral
    cfg.protocolClasses = [StubProtocol.self]
    let store = MemoryTokenStore(token: token)
    return (APIClient(baseURL: URL(string: "https://dipper.test")!, tokens: store, session: URLSession(configuration: cfg)), store)
}

final class APIClientTests: XCTestCase {
    func test_loginGuardaElTokenYLoManda() async throws {
        let (api, store) = makeClient()
        StubProtocol.handler = { req in
            XCTAssertEqual(req.url?.path, "/api/auth/login")
            XCTAssertEqual(req.value(forHTTPHeaderField: "X-Dipper-Client"), "app")
            return (201, #"{"user":{"id":1,"name":"Santi","email":"s@d.test"},"token":"abc"}"#)
        }
        let user = try await api.login(email: "s@d.test", password: "contraseña1")
        XCTAssertEqual(user.name, "Santi")
        XCTAssertEqual(store.load(), "abc")

        StubProtocol.handler = { req in
            XCTAssertEqual(req.value(forHTTPHeaderField: "Authorization"), "Bearer abc")
            return (200, #"{"user":{"id":1,"name":"Santi","email":"s@d.test"}}"#)
        }
        let me = try await api.me()
        XCTAssertEqual(me.email, "s@d.test")
    }

    func test_unErrorDelServidorLlegaConSuMensajeYEstado() async {
        let (api, _) = makeClient()
        StubProtocol.handler = { _ in (401, #"{"error":"Correo o contraseña incorrectos."}"#) }
        do { _ = try await api.login(email: "x", password: "y"); XCTFail("debía fallar") }
        catch let e as APIError {
            XCTAssertTrue(e.isUnauthorized)
            XCTAssertEqual(e.message, "Correo o contraseña incorrectos.")
        } catch { XCTFail("error inesperado") }
    }
}

final class ThemeTests: XCTestCase {
    func test_tokensCoincidenConLaGuia() {
        XCTAssertEqual(Theme.Hex.bg, 0xF1EDF9)
        XCTAssertEqual(Theme.Hex.lima, 0xCDF56B)
        XCTAssertEqual(Theme.Hex.danger, 0xB3261E)
        XCTAssertEqual(Theme.pastels.count, 6)
    }
}

final class IconTests: XCTestCase {
    func test_todosLosIconosTienenDibujo() {
        for icon in Icon.allCases {
            XCTAssertNotNil(Icon.specs[icon], "falta \(icon)")
            XCTAssertFalse(Icon.specs[icon]!.elements.isEmpty)
        }
        XCTAssertEqual(Icon.allCases.count, Icon.allNames.count)
        for key in CategoryIcon.keys { XCTAssertNotNil(CategoryIcon.elements[key]) }
    }

    func test_elArcoLlegaASuPuntoFinal() {
        // Media circunferencia de (0,0) a (10,0): el trazo debe terminar en (10,0) y subir ~5.
        let p = SVGPath.parse("M0 0a5 5 0 0 1 10 0")
        let b = p.boundingRect
        XCTAssertEqual(p.currentPoint?.x ?? -1, 10, accuracy: 0.001)
        XCTAssertEqual(abs(b.height), 5, accuracy: 0.05)
    }

    func test_todosLosTrazosSeLeenSinPerderElementos() {
        for icon in Icon.allCases {
            for case let .path(d, _) in Icon.specs[icon]!.elements {
                XCTAssertFalse(SVGPath.parse(d).isEmpty, "\(icon): \(d)")
            }
        }
    }
}

struct FakeBiometrics: Biometrics {
    var isAvailable = true
    var succeeds = true
    func authenticate(reason: String) async -> Bool { succeeds }
}

@MainActor
final class SessionStoreTests: XCTestCase {
    let userJSON = #"{"user":{"id":1,"name":"Santi","email":"s@d.test"}}"#

    func store(token: String? = nil, bio: FakeBiometrics = FakeBiometrics()) -> SessionStore {
        let (api, _) = makeClient(token: token)
        let defaults = UserDefaults(suiteName: "test-\(UUID().uuidString)")!
        return SessionStore(api: api, biometrics: bio, defaults: defaults)
    }

    func test_sinTokenVaAEntrar() async {
        let s = store()
        await s.start()
        XCTAssertEqual(s.state, .signedOut)
    }

    func test_conTokenValidoAbreElInicio() async {
        let s = store(token: "t")
        StubProtocol.handler = { _ in (200, self.userJSON) }
        await s.start()
        XCTAssertEqual(s.state, .signedIn(User(id: 1, name: "Santi", email: "s@d.test")))
    }

    func test_soloUn401BorraLaSesion() async {
        let s = store(token: "t")
        StubProtocol.handler = { _ in (401, #"{"error":"Tienes que entrar primero."}"#) }
        await s.start()
        XCTAssertEqual(s.state, .signedOut)
        XCTAssertNil(s.api.tokens.load())
    }

    func test_sinRedSeAbreConElUltimoUsuario() async {
        let s = store()
        StubProtocol.handler = { _ in (201, #"{"user":{"id":1,"name":"Santi","email":"s@d.test"},"token":"t"}"#) }
        try? await s.login(email: "s@d.test", password: "contraseña1")
        // Nuevo arranque con el mismo almacén y el servidor sin responder (500 sin cuerpo = error de red/servidor).
        StubProtocol.handler = { _ in (500, "") }
        s.lockIfNeeded()           // sin Face ID activado no bloquea
        await s.start()
        if case .signedIn = s.state {} else { XCTFail("debía seguir dentro: \(s.state)") }
    }

    func test_faceIdBloqueaYDesbloquea() async {
        let s = store(token: "t")
        StubProtocol.handler = { _ in (200, self.userJSON) }
        let ok = await s.enableFaceId()
        XCTAssertTrue(ok)
        await s.start()
        XCTAssertEqual(s.state, .locked)
        await s.unlock()
        if case .signedIn = s.state {} else { XCTFail("no desbloqueó") }
    }

    func test_faceIdFallidoSeQuedaBloqueado() async {
        let s = store(token: "t", bio: FakeBiometrics(isAvailable: true, succeeds: false))
        let ok = await s.enableFaceId()
        XCTAssertFalse(ok)
    }

    func test_salirBorraTodoLoLocal() async {
        let s = store()
        StubProtocol.handler = { _ in (201, #"{"user":{"id":1,"name":"Santi","email":"s@d.test"},"token":"t"}"#) }
        try? await s.login(email: "s@d.test", password: "contraseña1")
        XCTAssertTrue(s.shouldOfferFaceId)
        StubProtocol.handler = { _ in (200, #"{"ok":true}"#) }
        await s.logout()
        XCTAssertEqual(s.state, .signedOut)
        XCTAssertNil(s.api.tokens.load())
        XCTAssertFalse(s.shouldOfferFaceId)
    }
}

final class PasswordStrengthTests: XCTestCase {
    func test_puntuacion() {
        XCTAssertEqual(PasswordStrength.score("abc"), 0)
        XCTAssertEqual(PasswordStrength.score("abcdefgh"), 1)
        XCTAssertEqual(PasswordStrength.score("Abcdefg1"), 3)
        XCTAssertEqual(PasswordStrength.score("Abcdefghij12"), 4)
    }
}
