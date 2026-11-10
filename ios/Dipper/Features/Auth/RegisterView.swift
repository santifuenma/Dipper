import SwiftUI
import DipperKit

struct RegisterView: View {
    @Environment(SessionStore.self) private var session
    let onBack: () -> Void

    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var accepted = true
    @State private var error = ""
    @State private var busy = false

    private var valid: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty
            && email.range(of: #"^\S+@\S+\.\S+$"#, options: .regularExpression) != nil
            && password.count >= 8 && accepted
    }

    var body: some View {
        FormScreen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("", onBack: onBack) { Dots(size: 22) }
                Text("Crea tu cuenta").font(DipperFont.title(40)).tracking(-1.5).foregroundStyle(Theme.ink).padding(.top, 8)
                Text("Un minuto y listo.").font(DipperFont.text(17)).foregroundStyle(Theme.muted).padding(.top, 4)

                VStack(spacing: 12) {
                    DipperField(icon: .user, placeholder: "Nombre", text: $name)
                    DipperField(icon: .mail, placeholder: "Correo electrónico", text: $email).emailInput()
                    DipperField(icon: .lock, placeholder: "Contraseña", text: $password, secure: true)
                    PasswordStrengthView(password)
                }
                .padding(.top, 20)

                Button { accepted.toggle() } label: {
                    HStack(spacing: 10) {
                        RoundedRectangle(cornerRadius: 6, style: .continuous).fill(accepted ? Theme.lima : Theme.surface).frame(width: 22, height: 22)
                            .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                            .overlay { if accepted { IconView(.check, size: 14).foregroundStyle(Theme.ink) } }
                        Text("Acepto los términos y la privacidad").font(DipperFont.text(14)).foregroundStyle(Theme.ink)
                    }
                }
                .buttonStyle(PressStyle()).padding(.top, 16)
                Link("Leer la política de privacidad", destination: Config.baseURL.appendingPathComponent("privacidad.html"))
                    .font(DipperFont.label(13)).underline().foregroundStyle(Theme.muted).padding(.top, 6)

                if !error.isEmpty { ErrorText(error).padding(.top, 12) }
                Spacer(minLength: 24)
                Button { Task { await submit() } } label: { Text("Crear cuenta") }
                    .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(!valid)
                HStack(spacing: 4) {
                    Text("¿Ya tienes cuenta?").font(DipperFont.body(16)).foregroundStyle(Theme.ink)
                    LinkU("Entrar", size: 16, action: onBack)
                }
                .frame(maxWidth: .infinity).padding(.top, 16)
            }
        }
        .onChange(of: name) { error = "" }
        .onChange(of: email) { error = "" }
        .onChange(of: password) { error = "" }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func submit() async {
        busy = true; defer { busy = false }
        do { try await session.register(name: name.trimmingCharacters(in: .whitespaces), email: email.trimmingCharacters(in: .whitespaces), password: password) }
        catch { self.error = error.localizedDescription }
    }
}
