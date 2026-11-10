import SwiftUI
import DipperKit

/// Cambiar contraseña. En la app nativa la sesión es siempre de contraseña, así que pide la actual.
struct ChangePasswordView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var current = ""
    @State private var next = ""
    @State private var error = ""
    @State private var busy = false
    @State private var done = false

    var body: some View {
        FormScreen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Contraseña", onBack: { dismiss() })
                Text("Cambia tu contraseña").font(DipperFont.title(34)).tracking(-1.2).foregroundStyle(Theme.ink).padding(.top, 8)
                Text("Al cambiarla se cierran las sesiones abiertas en otros dispositivos.")
                    .font(DipperFont.text(16)).foregroundStyle(Theme.muted).padding(.top, 8)

                VStack(spacing: 12) {
                    DipperField(icon: .lock, placeholder: "Contraseña actual", text: $current, secure: true)
                    DipperField(icon: .lock, placeholder: "Contraseña nueva", text: $next, secure: true)
                    PasswordStrengthView(next)
                }
                .padding(.top, 24)

                if !error.isEmpty { ErrorText(error).padding(.top, 12) }
                if done { Text("Contraseña cambiada.").font(DipperFont.body(15)).foregroundStyle(Theme.muted).padding(.top, 12) }
                Spacer()
                Button { Task { await save() } } label: { Text("Guardar contraseña") }
                    .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(current.isEmpty || next.count < 8)
            }
        }
        .onChange(of: current) { error = "" }
        .onChange(of: next) { error = "" }
    }

    private func save() async {
        busy = true; defer { busy = false }
        do {
            try await session.api.changePassword(current: current, next: next)
            done = true
            try? await Task.sleep(for: .seconds(1))
            dismiss()
        } catch { self.error = error.localizedDescription }
    }
}
