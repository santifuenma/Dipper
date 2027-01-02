import Foundation
import Observation

/// Gastos apuntados sin conexión: se guardan en el iPhone y se envían solos al volver la red (public/js/cola.js). Cada uno lleva su
/// clave, así que reenviarlo no lo duplica. Al salir de la cuenta se quedan aquí, con su dueño, hasta que vuelva a entrar.
/// (Los pagos de Apple Pay que trae Atajos van en otra: `PaymentQueue`.)
@MainActor @Observable
public final class ExpenseQueue {
    public struct Item: Codable, Equatable, Identifiable, Sendable {
        public let owner: String
        public let body: NewExpense
        /// Por qué no lo ha aceptado el servidor: espera a que se corrija.
        public var error: String?
        public var id: String { body.clientKey }
    }

    private var all: [Item]
    /// La cuenta con la que se ha entrado: solo se ven y se envían los suyos.
    public var owner: String?
    @ObservationIgnored private var sending = false
    private let defaults: UserDefaults
    private static let key = "dipper_cola"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        all = defaults.data(forKey: Self.key).flatMap { try? JSONDecoder().decode([Item].self, from: $0) } ?? []
    }

    /// Los de esta cuenta, del más nuevo al más antiguo.
    public var items: [Item] { all.filter { $0.owner == owner }.reversed() }
    public func item(_ key: String) -> Item? { items.first { $0.id == key } }
    public var failed: Item? { items.first { $0.error != nil } }
    public var hasToSend: Bool { items.contains { $0.error == nil } }

    /// false si no se sabe de quién es: entonces no se ha guardado.
    @discardableResult
    public func enqueue(_ body: NewExpense) -> Bool {
        guard let owner else { return false }
        write(all.filter { $0.id != body.clientKey } + [Item(owner: owner, body: body, error: nil)])
        return true
    }

    public func dequeue(_ key: String) { write(all.filter { $0.id != key }) }

    /// Envía los que esperan, del más antiguo al más nuevo. Sin red, con la sesión caducada o si falla el servidor, se para hasta otra vez.
    public func send(using data: DataStore) async {
        guard !sending, let owner else { return }
        sending = true
        defer { sending = false }
        for x in all where x.owner == owner && x.error == nil {
            guard self.owner == owner else { return }
            do {
                try await data.createCharge(x.body)
                dequeue(x.id)
            } catch let e as APIError where e.status == 400 {
                write(all.map { var y = $0; if y.id == x.id { y.error = e.message }; return y })
            } catch { return }
        }
    }

    /// Espera a que acabe el envío en marcha, para no corregir uno que está saliendo.
    public func settle() async {
        while sending, !Task.isCancelled { try? await Task.sleep(for: .milliseconds(50)) }
    }

    private func write(_ list: [Item]) {
        all = list
        if list.isEmpty { defaults.removeObject(forKey: Self.key) }
        else if let d = try? JSONEncoder().encode(list) { defaults.set(d, forKey: Self.key) }
    }
}
