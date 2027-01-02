import XCTest
@testable import DipperKit

/// Sin red: toda petición falla antes de llegar al servidor.
final class NoNetwork: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() { client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet)) }
    override func stopLoading() {}
}

@MainActor private func offlineStore(_ defaults: UserDefaults) -> DataStore {
    let cfg = URLSessionConfiguration.ephemeral
    cfg.protocolClasses = [NoNetwork.self]
    return DataStore(api: APIClient(baseURL: URL(string: "https://dipper.test")!, tokens: MemoryTokenStore(token: "t"), session: URLSession(configuration: cfg)), defaults: defaults)
}
private func freshDefaults() -> UserDefaults { UserDefaults(suiteName: "test-\(UUID().uuidString)")! }

final class ExpenseAmountTests: XCTestCase {
    func test_repartoYDevolucion() {
        var a = ExpenseAmount(text: "25")
        a.share(Reparto.back(a.paid, parts: 3), parts: 3)
        XCTAssertEqual(a.shared, 1667)                 // 25 € entre tres: pagas 8,33
        XCTAssertEqual(a.cents, 833)
        a.input = AmountInput(text: "30")              // cambia el importe: se rehace
        XCTAssertEqual(a.cents, 1000)
        a.share(2500, parts: nil)
        a.input = AmountInput(text: "20")              // lo de los demás ya no cabe
        XCTAssertEqual(a.shared, 0)
        a.share(500, parts: nil)
        a.refund = true                                // una devolución no se comparte
        XCTAssertEqual(a.cents, -2000)
        XCTAssertEqual(a.shown, "−20")
    }

    func test_textosDelBoton() {
        XCTAssertEqual(ExpenseAmount().next, "Escribe el importe")
        XCTAssertEqual(ExpenseAmount(text: "12,5").next, "Elegir categoría")
        XCTAssertEqual(ExpenseAmount(text: "5−8").next, "La cuenta tiene que dar más de 0 €")
        XCTAssertEqual(ExpenseAmount(text: "5−").next, "Elegir categoría")
        XCTAssertEqual(ExpenseAmount(text: "999999×9").next, "Es demasiado dinero")
        XCTAssertEqual(ExpenseAmount(text: "5−8").shown, "−3")
    }

    func test_unoYaApuntadoVuelveAlTeclado() {
        let a = ExpenseAmount(amountCents: 1000, sharedCents: 250)
        XCTAssertEqual(a.input.text, "12,50"); XCTAssertEqual(a.cents, 1000)
        let r = ExpenseAmount(amountCents: -500, sharedCents: 0)
        XCTAssertTrue(r.refund); XCTAssertEqual(r.cents, -500)
    }

    func test_comoQuedaLaCategoriaYEnQueMesesSeUsa() throws {
        func cat(_ budget: Int, _ spent: Int, _ breaks: String = "[]") throws -> DipperKit.Category {
            try JSONDecoder().decode(DipperKit.Category.self, from: Data(##"{"id":1,"icon":"sup","name":"Súper","color":"#CDF56B","budgetCents":\##(budget),"spentCents":\##(spent),"breaks":\##(breaks)}"##.utf8))
        }
        XCTAssertEqual(try cat(10000, 4000).ending(adding: 1000), .init(what: "te quedarán", over: false, cents: 5000, level: 0.5))
        XCTAssertEqual(try cat(10000, 9000).ending(adding: 900).what, "te quedará")
        XCTAssertEqual(try cat(10000, 9000).ending(adding: 3000), .init(what: "te pasarás", over: true, cents: 2000, level: 1))
        XCTAssertEqual(try cat(0, 500).ending(adding: 500), .init(what: "habrás gastado", over: false, cents: 1000, level: 0))
        let c = try cat(0, 0, #"[["2026-02","2026-11"],["2027-02",null]]"#)
        XCTAssertEqual(["2026-01", "2026-02", "2026-10", "2026-11", "2027-02", "2028-01"].map(c.inMonth), [true, false, false, true, false, false])
    }

    func test_fechas() {
        let now = 1_792_000_000_000.0   // 14 oct 2026
        XCTAssertEqual(Format.dayShort(now, now: now), "Hoy")
        XCTAssertEqual(Format.dayShort(now - 3 * 86_400_000, now: now), "11 oct")
        XCTAssertEqual(Format.time(Format.noon(now)), "12:00")
        XCTAssertEqual(Format.dayKey(Format.noon(now)), Format.dayKey(now))
        XCTAssertEqual(Format.dayOfMonth(31, "2027-02"), "28 de febrero")
        XCTAssertEqual(Format.monthCount(from: "2026-11", to: "2027-01"), 3)
    }
}

@MainActor
final class ExpenseQueueTests: XCTestCase {
    private func expense(_ cents: Int) -> NewExpense { NewExpense(amountCents: cents, concept: "Pan", categoryId: 3, cardId: nil, date: 1_792_000_000_000) }

    func test_sinRedSeGuardaYSeVeAlReabrir() async {
        let d = freshDefaults()
        let store = offlineStore(d), q = ExpenseQueue(defaults: d)
        q.owner = "1"
        do { try await store.createCharge(expense(300)); XCTFail("sin red tiene que fallar") }
        catch { XCTAssertNil((error as? APIError)?.status) }
        XCTAssertTrue(store.offline)
        q.enqueue(expense(300))
        await q.send(using: store)
        XCTAssertEqual(q.items.count, 1)
        XCTAssertNil(q.items[0].error)
        let again = ExpenseQueue(defaults: d)
        XCTAssertTrue(again.items.isEmpty)             // otra cuenta (o ninguna) no lo ve
        again.owner = "1"
        XCTAssertEqual(again.items.map(\.body.amountCents), [300])
    }

    func test_seEnviaConSuClaveYElRechazadoEspera() async throws {
        let d = freshDefaults(), (api, _) = makeClient(token: "t")
        let store = DataStore(api: api, defaults: d), q = ExpenseQueue(defaults: d)
        q.owner = "1"
        let good = expense(300), bad = expense(999)
        q.enqueue(bad); q.enqueue(good)
        XCTAssertEqual(q.items.map(\.id), [good.clientKey, bad.clientKey])   // el más nuevo, primero
        let box = BodyBox()
        StubProtocol.handler = { req in
            let body = bodyData(of: req)
            if String(decoding: body, as: UTF8.self).contains("\"amountCents\":999") { return (400, #"{"error":"Elige una categoría."}"#) }
            box.set(body)
            return (200, #"{"id":9,"already":true}"#)
        }
        await q.send(using: store)
        XCTAssertEqual(q.items.map(\.error), ["Elige una categoría."])
        XCTAssertEqual(q.failed?.id, bad.clientKey)
        XCTAssertFalse(q.hasToSend)
        let sent = try JSONSerialization.jsonObject(with: box.get()) as? [String: Any] ?? [:]
        XCTAssertEqual(sent["clientKey"] as? String, good.clientKey)
        XCTAssertEqual(sent["repeat"] as? Bool, false)
        XCTAssertEqual(sent["date"] as? Double, 1_792_000_000_000)
        // Corregirlo lo pone otra vez a la espera, sin repetirlo.
        q.enqueue(bad)
        XCTAssertEqual(q.items.count, 1)
        XCTAssertTrue(q.hasToSend)
    }

    func test_nuevoGastoSeAbreSinConexion() async throws {
        let d = freshDefaults(), (api, _) = makeClient(token: "t")
        StubProtocol.handler = { _ in (200, ##"{"categories":[{"id":3,"icon":"sup","name":"Súper","color":"#CDF56B","budgetCents":0,"breaks":[]}],"cards":[{"id":5,"name":"Visa","last4":"1234","color":"#3F5BFF"}],"merchants":[{"name":"Mercadona","categoryId":3}],"cardId":5}"##) }
        _ = try await DataStore(api: api, defaults: d).loadForm()
        let store = offlineStore(d)
        let form = try await store.loadForm()
        XCTAssertEqual(form.cardId, 5)
        XCTAssertEqual(form.merchants.matching("MERCA").count, 1)
        XCTAssertEqual(form.merchants.matching("mercadona", exact: false).count, 0)
        store.forget()
        XCTAssertNil(store.savedForm)
    }

    func test_deshacerUnaCategoriaNoMueveElComercio() async throws {
        let (api, _) = makeClient(token: "t")
        let store = DataStore(api: api, defaults: freshDefaults()), box = BodyBox()
        StubProtocol.handler = { req in box.set(bodyData(of: req)); return (200, #"{"ok":true,"ruleMoved":true}"#) }
        let moved = try await store.updateCharge(7, ChargePatch(categoryId: 3, sharedCents: 0, keepRule: true))
        XCTAssertTrue(moved)
        let sent = try JSONSerialization.jsonObject(with: box.get()) as? [String: Any] ?? [:]
        XCTAssertEqual(Set(sent.keys), ["categoryId", "sharedCents", "keepRule"])
    }
}
