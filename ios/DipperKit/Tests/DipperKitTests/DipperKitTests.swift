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
        XCTAssertEqual(Theme.Tokens.bg.light.hex, 0xF1EDF9)
        XCTAssertEqual(Theme.Tokens.bg.dark.hex, 0x17161C)
        XCTAssertEqual(Theme.Tokens.lima.light, Theme.Tokens.lima.dark)
        XCTAssertEqual(Theme.Tokens.danger.light.hex, 0xB3261E)
        XCTAssertEqual(Theme.Tokens.danger.dark.hex, 0xFF9C94)
        XCTAssertEqual(Theme.pastels.count, 6)
    }

    /// Lo que pinta el navegador con `oklch(from color min(l, .49) min(c, .11) h)`; se admite un paso de 255 por el redondeo.
    func test_elTinteOscuroEsElDeLaWeb() {
        let web: [(String, UInt32)] = [
            ("#CDF56B", 0x546A15), ("#FFC2A1", 0x865133), ("#A9D8FF", 0x396587), ("#FFA8D2", 0x8D436A), ("#CDB6FF", 0x685293),
            ("#98EBC6", 0x157152), ("#3F5BFF", 0x475C9F), ("#FF6B4A", 0x944634), ("#1B1B1F", 0x1B1B1F), ("#FFC93C", 0x7C5B00),
        ]
        for (color, expected) in web {
            assertSameColor(RGB(color).tinte, expected, color)
        }
    }

    private func assertSameColor(_ got: RGB, _ expected: UInt32, _ name: String) {
        for shift in [16, 8, 0] as [UInt32] {
            let a = Int((got.hex >> shift) & 0xFF), b = Int((expected >> shift) & 0xFF)
            XCTAssertLessThanOrEqual(abs(a - b), 1, "\(name): \(String(got.hex, radix: 16))")
        }
    }

    func test_lasMezclasSonLasDeLaWeb() {
        assertSameColor(RGB(0xCDB6FF).mixed(0.55, with: RGB(0xFFFFFF)), 0xE4D7FF, "tecla de signo, claro")
        assertSameColor(RGB(0xCDB6FF).mixed(0.20, with: RGB(0x232229)), 0x454054, "tecla de signo, oscuro")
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

let monthJSON = """
{"month":"2026-10","current":"2026-10","latest":"2026-10","chargesTotalCents":1250,"monthlyBudgetCents":150000,"pendingCount":2,
 "totalCents":1250,"leftCents":148750,"daysLeft":16,
 "charges":[{"id":7,"amountCents":1250,"merchant":"Mercadona","merchantRaw":"MERCADONA VALENCIA","cardId":1,"walletCard":"Visa","categoryId":3,"status":"done","source":"applepay","occurredAt":1792000000000,"createdAt":1792000001000,"concept":null}],
 "cards":[{"id":1,"name":"Visa","last4":"1234","walletName":"Visa","color":"#3F5BFF","spentCents":1250,"percentOfTotal":100,"byCategory":[{"categoryId":3,"spentCents":1250}]}],
 "categories":[{"id":3,"icon":"sup","name":"Súper","color":"#CDF56B","budgetCents":38000,"charges":1,"spentCents":1250,"leftCents":36750,"perDayCents":2296,"byCard":[{"cardId":1,"spentCents":1250}]}]}
"""

final class ModelsTests: XCTestCase {
    func test_decodificaElMesDelServidor() throws {
        let m = try JSONDecoder().decode(MonthResponse.self, from: Data(monthJSON.utf8))
        XCTAssertTrue(m.isCurrent)
        XCTAssertEqual(m.card(1)?.percentOfTotal, 100)
        XCTAssertEqual(m.category(3)?.perDayCents, 2296)
        XCTAssertEqual(m.charges[0].isApplePay, true)
        XCTAssertNil(m.charges[0].concept)
    }

    func test_euros() {
        XCTAssertEqual(Format.euros(123450), "1.234,50 €")
        XCTAssertEqual(Format.euros(-500), "-5,00 €")
        XCTAssertEqual(Format.euros(5), "0,05 €")
        XCTAssertEqual(Format.eurosInt(128450), "1.285")
        XCTAssertEqual(Format.eurosInt(135300), "1.353")
        XCTAssertEqual(Format.euros(100000000), "1.000.000,00 €")
    }

    func test_mesesYFechasEnMadrid() {
        XCTAssertEqual(Format.shiftMonth("2026-12", by: 1), "2027-01")
        XCTAssertEqual(Format.shiftMonth("2026-01", by: -1), "2025-12")
        let now = 1_792_000_000_000.0                       // 14 oct 2026 en Madrid
        XCTAssertEqual(Format.monthKey(now), "2026-10")
        XCTAssertEqual(Format.monthLabel("2026-10", now: now), "octubre")
        XCTAssertEqual(Format.monthLabel("2025-10", now: now), "octubre 2025")
        XCTAssertEqual(Format.dayLabel(now, now: now), "hoy")
        XCTAssertEqual(Format.dayLabel(now - 86_400_000, now: now), "ayer")
        XCTAssertEqual(Format.dayTitle(now - 5 * 86_400_000, now: now), Format.dayTitle(now - 5 * 86_400_000, now: now).prefix(1).uppercased() + Format.dayLabel(now - 5 * 86_400_000, now: now).dropFirst())
        // Cerca de medianoche: 23:30 UTC del 9 de oct ya es el 10 en Madrid (CEST, UTC+2).
        let late = ISO8601DateFormatter().date(from: "2026-10-09T23:30:00Z")!.timeIntervalSince1970 * 1000
        XCTAssertEqual(Format.dayKey(late), "2026-10-10")
        XCTAssertEqual(Format.time(late), "01:30")
    }

    func test_agrupaPorDia() throws {
        let m = try JSONDecoder().decode(MonthResponse.self, from: Data(monthJSON.utf8))
        let g = Format.groupByDay(m.charges + m.charges, now: m.charges[0].occurredAt)
        XCTAssertEqual(g.count, 1)
        XCTAssertEqual(g[0].title, "Hoy")
        XCTAssertEqual(g[0].charges.count, 2)
    }
}

@MainActor
final class DataStoreTests: XCTestCase {
    func test_guardaElMesYInvalidaConUnCambio() async throws {
        let (api, _) = makeClient(token: "t")
        let defaults = UserDefaults(suiteName: "test-\(UUID().uuidString)")!
        let store = DataStore(api: api, defaults: defaults)
        StubProtocol.handler = { req in
            XCTAssertEqual(req.url?.query, "month=2026-10&tarjeta=1")
            return (200, monthJSON)
        }
        let m = try await store.loadMonth("2026-10", card: 1)
        XCTAssertEqual(store.cached(month: "2026-10", card: 1), m)
        store.invalidate()
        XCTAssertNil(store.cached(month: "2026-10", card: 1))
    }

    func test_arranqueEnFrioMuestraElUltimoInicio() async throws {
        let (api, _) = makeClient(token: "t")
        let defaults = UserDefaults(suiteName: "test-\(UUID().uuidString)")!
        StubProtocol.handler = { _ in (200, monthJSON) }
        try await DataStore(api: api, defaults: defaults).loadMonth()
        let second = DataStore(api: api, defaults: defaults)       // app reabierta
        XCTAssertEqual(second.cached(month: "2026-10")?.totalCents, 1250)
        second.forget()
        XCTAssertNil(DataStore(api: api, defaults: defaults).cached(month: "2026-10"))
    }
}

final class AmountInputTests: XCTestCase {
    func test_teclado() {
        var a = AmountInput()
        a.press(.comma); XCTAssertEqual(a.text, "0,")
        a.press(.digit(5)); a.press(.digit(0)); a.press(.digit(9))
        XCTAssertEqual(a.text, "0,50")            // máximo 2 decimales
        XCTAssertEqual(a.cents, 50)
        a.press(.delete); a.press(.delete); a.press(.delete); a.press(.delete)
        XCTAssertEqual(a.text, "")
        for d in [1, 2, 3, 4, 5, 6, 7] { a.press(.digit(d)) }
        XCTAssertEqual(a.text, "123456")           // máximo 6 cifras
        XCTAssertEqual(a.display, "123.456")
        XCTAssertEqual(a.cents, 12_345_600)
        a.press(.comma); a.press(.digit(5))
        XCTAssertEqual(a.cents, 12_345_650)
    }

    func test_sinDecimalesParaElPresupuesto() {
        var a = AmountInput(allowsDecimals: false)
        a.press(.digit(3)); a.press(.digit(5)); a.press(.digit(0)); a.press(.comma)
        XCTAssertEqual(a.text, "350")
        XCTAssertEqual(a.cents, 35_000)
    }

    func test_cerosALaIzquierda() {
        var a = AmountInput()
        a.press(.digit(0)); a.press(.digit(7))
        XCTAssertEqual(a.text, "7")
    }
}

final class BodyBox: @unchecked Sendable {
    private var data = Data(); private let lock = NSLock()
    func set(_ d: Data) { lock.withLock { data = d } }
    func get() -> Data { lock.withLock { data } }
}

/// El cuerpo de una petición llega como flujo dentro de URLProtocol.
func bodyData(of req: URLRequest) -> Data {
    if let d = req.httpBody { return d }
    guard let s = req.httpBodyStream else { return Data() }
    s.open(); defer { s.close() }
    var d = Data(); var buf = [UInt8](repeating: 0, count: 1024)
    while s.hasBytesAvailable { let n = s.read(&buf, maxLength: 1024); if n <= 0 { break }; d.append(buf, count: n) }
    return d
}

@MainActor
final class WritesTests: XCTestCase {
    func test_cambiarPagoMandaSoloLoCambiadoYEfectivoEsNull() async throws {
        let (api, _) = makeClient(token: "t")
        let store = DataStore(api: api, defaults: UserDefaults(suiteName: "test-\(UUID().uuidString)")!)
        let box = BodyBox()
        StubProtocol.handler = { req in
            box.set(bodyData(of: req))
            return (200, #"{"ok":true}"#)
        }
        try await store.updateCharge(7, ChargePatch(cardId: .some(nil), amountCents: 1250))
        let sent = (try JSONSerialization.jsonObject(with: box.get())) as? [String: Any] ?? [:]
        XCTAssertEqual(Set(sent.keys), ["cardId", "amountCents"])
        XCTAssertTrue(sent["cardId"] is NSNull)
        XCTAssertEqual(sent["amountCents"] as? Int, 1250)
    }

    func test_unCambioVaciaLaCache() async throws {
        let (api, _) = makeClient(token: "t")
        let store = DataStore(api: api, defaults: UserDefaults(suiteName: "test-\(UUID().uuidString)")!)
        StubProtocol.handler = { _ in (200, monthJSON) }
        try await store.loadMonth("2026-10")
        XCTAssertNotNil(store.cached(month: "2026-10"))
        StubProtocol.handler = { _ in (200, #"{"ok":true}"#) }
        try await store.deleteCharge(7)
        XCTAssertNil(store.cached(month: "2026-10"))
    }
}

final class AmountTextTests: XCTestCase {
    func test_textoInicial() {
        XCTAssertEqual(AmountInput.typed(cents: 1250), "12,50")
        XCTAssertEqual(AmountInput.typed(cents: -1200), "12")
        XCTAssertEqual(AmountInput.typed(cents: 1205), "12,05")
        XCTAssertEqual(AmountInput(text: AmountInput.typed(cents: 1205)).cents, 1205)
    }
}

final class BarraMotionTests: XCTestCase {
    let labels: [CGFloat] = [38, 61, 72, 88]
    func rest(_ i: Int) -> BarraMotion.Pose { BarraMotion.rest(active: i, width: 301, labels: labels, leading: 14, trailing: 16) }

    func test_laCurvaEsLaDeCSS() {
        XCTAssertEqual(CSSCurve.easeOut.at(0.5), 0.6846, accuracy: 0.001)   // ease-out a la mitad, en el navegador
        XCTAssertEqual(CSSCurve(0.3, 1.2, 0.4, 1).at(1), 1)
        XCTAssertGreaterThan(CSSCurve(0.3, 1.2, 0.4, 1).at(0.6), 0.9)
    }

    func test_empiezaDondeEstabaYAcabaEnSuSitio() {
        for a in 0..<4 { for b in 0..<4 where a != b {
            let dir: CGFloat = b > a ? 1 : -1
            let start = BarraMotion.pose(from: rest(a), to: rest(b), dir: dir, at: 0)
            XCTAssertEqual(start.left, rest(a).left, accuracy: 0.01); XCTAssertEqual(start.right, rest(a).right, accuracy: 0.01)
            XCTAssertEqual(start.icons, rest(a).icons); XCTAssertEqual(start.label, 0)
            let end = BarraMotion.pose(from: rest(a), to: rest(b), dir: dir, at: BarraMotion.duration)
            XCTAssertEqual(end.left, rest(b).left, accuracy: 0.01); XCTAssertEqual(end.right, rest(b).right, accuracy: 0.01)
            XCTAssertEqual(end.icons[b], rest(b).icons[b], accuracy: 0.01)
            XCTAssertEqual(end.angle, 0, accuracy: 0.01); XCTAssertEqual(end.scale, 1, accuracy: 0.01); XCTAssertEqual(end.label, 1)
        } }
    }

    /// El fallo que se vio en el iPhone: el nombre asomando fuera de la burbuja.
    func test_elNombreSoloAsomaConLaBurbujaYaDebajo() {
        for a in 0..<4 { for b in 0..<4 where a != b {
            for ms in 0...540 {
                let p = BarraMotion.pose(from: rest(a), to: rest(b), dir: b > a ? 1 : -1, at: Double(ms) / 1000)
                XCTAssertLessThanOrEqual(p.left, p.right)
                guard p.label > 0.05 else { continue }
                let x = rest(b).icons[b] + 31 - 10 * CGFloat(1 - p.label)
                XCTAssertGreaterThanOrEqual(x, p.left, "\(a)→\(b) a los \(ms) ms"); XCTAssertLessThanOrEqual(x + labels[b], p.right, "\(a)→\(b) a los \(ms) ms")
            }
        } }
    }
}

/// Los resultados son los que da public/js/cuentas.js con las mismas teclas.
final class CuentasTests: XCTestCase {
    func typed(_ keys: String) -> String { keys.reduce("") { Cuentas.press($0, $1) } }

    func test_lasMismasTeclasDanLoMismoQueEnLaWeb() {
        let web: [(keys: String, text: String, cents: Int, shown: String)] = [
            ("27×25÷30", "27×25÷30", 2250, "27 × 25 ÷ 30"), ("0,1+0,2", "0,1+0,2", 30, "0,1 + 0,2"), ("5−8", "5−8", -300, "5 − 8"),
            ("60÷", "60÷", 6000, "60 ÷"), ("5÷0", "5÷0", 0, "5 ÷ 0"), ("10+2×3", "10+2×3", 1600, "10 + 2 × 3"),
            ("1234,5×2", "1234,5×2", 246_900, "1.234,5 × 2"), ("7+−3", "7−3", 400, "7 − 3"), ("12,+3", "12+3", 1500, "12 + 3"),
            ("0,509", "0,50", 50, "0,50"), ("1234567", "123456", 12_345_600, "123.456"), ("+5", "5", 500, "5"), ("007", "7", 700, "7"),
            ("3×,5", "3×0,5", 150, "3 × 0,5"), ("1÷3×3", "1÷3×3", 100, "1 ÷ 3 × 3"),
        ]
        for w in web {
            XCTAssertEqual(typed(w.keys), w.text, w.keys)
            XCTAssertEqual(Cuentas.cents(w.text), w.cents, w.keys)
            XCTAssertEqual(Cuentas.shown(w.text), w.shown, w.keys)
        }
    }

    func test_conUnaCuentaLaCifraGrandeEsElResultado() {
        var a = AmountInput(text: "27×2")
        XCTAssertEqual(a.display, "54"); XCTAssertEqual(a.sum, "27 × 2"); XCTAssertEqual(a.cents, 5400)
        a.press(.sign("÷")); a.press(.digit(8))
        XCTAssertEqual(a.display, "6,75")
        for _ in 0..<5 { a.press(.delete) }
        XCTAssertEqual(a.text, "2"); XCTAssertEqual(a.sum, "")
        XCTAssertEqual(AmountInput(text: "5−8").display, "0")   // nunca en negativo
        XCTAssertEqual(AmountInput(text: "1234,").display, "1.234,")
    }
}

let pendingJSON = """
{"items":[
 {"id":1,"amountCents":1250,"merchantRaw":"MERCADONA VALENCIA","merchant":"Mercadona","occurredAt":1792000000000,"card":{"name":"Visa","last4":"1234","color":"#3F5BFF"},"walletCard":"Visa","suggestedCategoryId":3,"cardCheck":false,"cardId":5,"cardOptions":[]},
 {"id":2,"amountCents":400,"merchantRaw":"CAFE X","merchant":"Cafe X","occurredAt":1792000000000,"card":null,"walletCard":"Revolut","suggestedCategoryId":null,"cardCheck":false,"cardId":null,"cardOptions":[]},
 {"id":3,"amountCents":900,"merchantRaw":"BAR Y","merchant":"Bar Y","occurredAt":1792000000000,"card":null,"walletCard":"Visa","suggestedCategoryId":null,"cardCheck":true,"cardId":5,"cardOptions":[{"id":5,"name":"Visa A","last4":"1111","color":"#FF6B4A"},{"id":6,"name":"Visa B","last4":"2222","color":"#1B1B1F"}]}
],
"categories":[{"id":3,"icon":"sup","name":"Súper","color":"#CDF56B","budgetCents":38000,"charges":1}],
"merchants":[{"name":"Mercadona","categoryId":3}]}
"""

@MainActor
final class PendingTests: XCTestCase {
    func test_decodificaPendientes() throws {
        let p = try JSONDecoder().decode(PendingResponse.self, from: Data(pendingJSON.utf8))
        XCTAssertEqual(p.items.count, 3)
        XCTAssertFalse(p.items[0].isNewCard)
        XCTAssertTrue(p.items[1].isNewCard)          // "Revolut" no está guardada
        XCTAssertTrue(p.items[2].cardCheck)
        XCTAssertEqual(p.items[2].cardOptions.map(\.name), ["Visa A", "Visa B"])
        XCTAssertEqual(p.merchants.first?.categoryId, 3)
    }

    func test_confirmarYDeshacer() async throws {
        let (api, _) = makeClient(token: "t")
        let store = DataStore(api: api, defaults: UserDefaults(suiteName: "test-\(UUID().uuidString)")!)
        let box = BodyBox()
        StubProtocol.handler = { req in
            box.set(bodyData(of: req))
            return (200, req.url!.path.hasSuffix("confirm") ? #"{"ok":true,"appliedIds":[8,9]}"# : #"{"ok":true}"#)
        }
        let applied = try await store.confirmPending(1, categoryId: 3, remember: true, name: nil, cardId: nil)
        XCTAssertEqual(applied, [8, 9])
        var sent = try JSONSerialization.jsonObject(with: box.get()) as? [String: Any] ?? [:]
        XCTAssertEqual(Set(sent.keys), ["categoryId", "remember"])      // sin nombre ni tarjeta si no se tocaron
        XCTAssertEqual(sent["remember"] as? Bool, true)

        try await store.undoPending(1, forgetRule: true, appliedIds: applied)
        sent = try JSONSerialization.jsonObject(with: box.get()) as? [String: Any] ?? [:]
        XCTAssertEqual(sent["appliedIds"] as? [Int], [8, 9])
        XCTAssertEqual(sent["forgetRule"] as? Bool, true)
    }
}

final class PaymentQueueTests: XCTestCase {
    func queue() -> PaymentQueue { PaymentQueue(defaults: UserDefaults(suiteName: "test-\(UUID().uuidString)")!) }

    func test_guardaConFechaFijaYNoDuplica() async {
        let q = queue()
        let t = Date(timeIntervalSince1970: 1_792_000_000)
        let a = await q.enqueue(importe: " 12,50 € ", comercio: "MERCADONA", tarjeta: "Visa", now: t)
        XCTAssertEqual(a.importe, "12,50 €")
        XCTAssertTrue(a.fecha.hasPrefix("2026-10-14T"))
        let b = await q.enqueue(importe: "3", comercio: "X", tarjeta: "", fecha: "2026-10-14T10:00:00Z")
        XCTAssertEqual(b.fecha, "2026-10-14T10:00:00Z")
        let n = await q.pending.count
        XCTAssertEqual(n, 2)
    }

    func test_enviaYVaciaLaCola() async throws {
        let q = queue()
        await q.enqueue(importe: "12,50", comercio: "MERCADONA", tarjeta: "Visa")
        let (api, _) = makeClient(token: "t")
        let box = BodyBox()
        StubProtocol.handler = { req in
            XCTAssertEqual(req.url?.path, "/api/pagos")
            box.set(bodyData(of: req))
            return (201, #"{"recibidos":1,"nuevos":1}"#)
        }
        let out = await q.flush(using: api)
        XCTAssertEqual(out, .sent(1))
        let sent = try JSONSerialization.jsonObject(with: box.get()) as? [[String: String]] ?? []
        XCTAssertEqual(sent.first?["comercio"], "MERCADONA")
        XCTAssertNotNil(sent.first?["fecha"])
        let left = await q.pending.count
        XCTAssertEqual(left, 0)
    }

    func test_sinConexionOSesionCaducadaSeConserva() async {
        let q = queue()
        await q.enqueue(importe: "5", comercio: "X", tarjeta: "")
        let (api, _) = makeClient(token: "t")
        StubProtocol.handler = { _ in (401, #"{"error":"Tienes que entrar primero."}"#) }
        let out = await q.flush(using: api)
        XCTAssertEqual(out, .kept(1))
        StubProtocol.handler = { _ in (500, "") }
        let out2 = await q.flush(using: api)
        XCTAssertEqual(out2, .kept(1))
    }

    func test_unRechazoPorInvalidoNoSeReintenta() async {
        let q = queue()
        await q.enqueue(importe: "abc", comercio: "X", tarjeta: "")
        let (api, _) = makeClient(token: "t")
        StubProtocol.handler = { _ in (400, #"{"error":"Falta el importe."}"#) }
        let out = await q.flush(using: api)
        XCTAssertEqual(out, .dropped(1))
        let left = await q.pending.count
        XCTAssertEqual(left, 0)
    }
}

@MainActor
final class DeleteAccountTests: XCTestCase {
    func test_borrarLaCuentaPideLaContrasenaYLimpiaTodo() async throws {
        let (api, store) = makeClient()
        let s = SessionStore(api: api, biometrics: FakeBiometrics(), defaults: UserDefaults(suiteName: "test-\(UUID().uuidString)")!)
        StubProtocol.handler = { _ in (201, #"{"user":{"id":1,"name":"Santi","email":"s@d.test"},"token":"t"}"#) }
        try await s.login(email: "s@d.test", password: "contraseña1")
        let box = BodyBox()
        StubProtocol.handler = { req in
            XCTAssertEqual(req.url?.path, "/api/auth/delete-account")
            box.set(bodyData(of: req)); return (200, #"{"ok":true}"#)
        }
        try await s.deleteAccount(password: "contraseña1")
        XCTAssertEqual(s.state, .signedOut)
        XCTAssertNil(store.load())
        let sent = try JSONSerialization.jsonObject(with: box.get()) as? [String: Any] ?? [:]
        XCTAssertEqual(sent["password"] as? String, "contraseña1")
    }

    func test_conUnaContrasenaMalaNoSeBorraNada() async throws {
        let (api, store) = makeClient()
        let s = SessionStore(api: api, biometrics: FakeBiometrics(), defaults: UserDefaults(suiteName: "test-\(UUID().uuidString)")!)
        StubProtocol.handler = { _ in (201, #"{"user":{"id":1,"name":"Santi","email":"s@d.test"},"token":"t"}"#) }
        try await s.login(email: "s@d.test", password: "contraseña1")
        StubProtocol.handler = { _ in (401, #"{"error":"La contraseña no es correcta."}"#) }
        do { try await s.deleteAccount(password: "mala"); XCTFail("debía fallar") } catch {}
        XCTAssertEqual(store.load(), "t")
        if case .signedIn = s.state {} else { XCTFail("la sesión debía seguir") }
    }
}

final class PendingCountTests: XCTestCase {
    func test_cuentaPendientes() async throws {
        let (api, _) = makeClient(token: "t")
        StubProtocol.handler = { req in
            XCTAssertEqual(req.url?.path, "/api/pending/count")
            return (200, #"{"count":3}"#)
        }
        let n = try await api.pendingCount()
        XCTAssertEqual(n, 3)
    }
}
