import SwiftUI
import DipperKit

/// Franja "Pago borrado · Deshacer" (`undoBar()`): 6 segundos, por encima de todas las pantallas, para que siga a la vista al cambiar
/// de una a otra. La pinta MainView.
@MainActor @Observable
final class Deshacer {
    struct Aviso: Identifiable { let id = UUID(); var text: String; let undo: @MainActor () async throws -> Void }
    private(set) var aviso: Aviso?
    private var working = false

    func show(_ text: String, undo: @escaping @MainActor () async throws -> Void) {
        let a = Aviso(text: text, undo: undo)
        aviso = a
        working = false
        hide(a.id, after: 6)
    }

    /// Borra un pago y deja deshacerlo.
    func delete(_ id: Int, _ data: DataStore) async throws {
        try await data.deleteCharge(id)
        show("Pago borrado") { try await data.restoreCharge(id) }
    }

    func run() {
        guard let a = aviso, !working else { return }
        working = true
        Task {
            do {
                try await a.undo()
                if aviso?.id == a.id { aviso = nil }
            } catch {
                guard aviso?.id == a.id else { return }
                aviso?.text = error.localizedDescription
                working = false
                hide(a.id, after: 3)
            }
        }
    }

    private func hide(_ id: UUID, after seconds: Double) {
        Task {
            try? await Task.sleep(for: .seconds(seconds))
            if aviso?.id == id, !working { aviso = nil }
        }
    }
}

struct DeshacerBar: View {
    let deshacer: Deshacer
    /// Distancia al borde de abajo, sin contar la raya del iPhone.
    let bottom: CGFloat
    var body: some View {
        ZStack(alignment: .bottom) {
            Color.clear.allowsHitTesting(false)
            if let a = deshacer.aviso {
                HStack(spacing: 8) {
                    Text(a.text).font(DipperFont.label(15)).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                    Button { deshacer.run() } label: { Text("Deshacer").font(DipperFont.title(15)).underline().padding(.horizontal, 12).frame(height: 44).contentShape(Rectangle()) }
                        .buttonStyle(PressStyle())
                }
                .foregroundStyle(Theme.onInk).padding(.leading, 18).padding(.trailing, 8).frame(height: 52)
                .background(Theme.ink, in: Capsule()).frame(maxWidth: 440).padding(.horizontal, 20).padding(.bottom, bottom)
                .id(a.id)
                .transition(.asymmetric(insertion: .scale(scale: 0.9).combined(with: .offset(y: -10)).combined(with: .opacity), removal: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.25), value: deshacer.aviso?.id)
        .ignoresSafeArea(.keyboard)
    }
}
