import SwiftUI
import DipperKit

struct LoginView: View {
    @Environment(SessionStore.self) private var session
    let onRegister: () -> Void

    @State private var email = ""
    @State private var password = ""
    @State private var error = ""
    @State private var busy = false
    @State private var showForgot = false

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            WavesBackground()
            FormScreen(opaque: false) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Dipper").font(.system(size: 84, weight: .heavy)).tracking(-3.5).foregroundStyle(Theme.ink)
                        .minimumScaleFactor(0.6).lineLimit(1).padding(.top, 34).padding(.leading, 4)
                    Text("Tus gastos del mes, a la vista.").font(DipperFont.body(18)).foregroundStyle(Theme.ink)
                        .frame(width: 240, alignment: .leading).fixedSize(horizontal: false, vertical: true).padding(.top, 8).padding(.leading, 4)
                    Color.clear.frame(height: 96)

                    VStack(spacing: 12) {
                        DipperField(icon: .mail, placeholder: "Correo electrónico", text: $email).emailInput()
                        DipperField(icon: .lock, placeholder: "Contraseña", text: $password, secure: true)
                    }
                    HStack {
                        if !error.isEmpty { ErrorText(error) }
                        Spacer(minLength: 8)
                        LinkU("Olvidé mi contraseña") { showForgot = true }
                    }
                    .padding(.top, 12)

                    Spacer(minLength: 24)
                    Button { Task { await submit() } } label: { Text("Entrar") }
                        .buttonStyle(WideButtonStyle(.lima, busy: busy))
                    HStack(spacing: 4) {
                        Text("¿Primera vez?").font(DipperFont.body(16)).foregroundStyle(Theme.ink)
                        LinkU("Crear cuenta", size: 16, action: onRegister)
                    }
                    .frame(maxWidth: .infinity).padding(.top, 14)
                }
            }
        }
        .onChange(of: email) { error = "" }
        .onChange(of: password) { error = "" }
        .sheet(isPresented: $showForgot) { ForgotSheet().presentationDetents([.height(300)]) }
    }

    private func submit() async {
        let mail = email.trimmingCharacters(in: .whitespaces)
        guard !mail.isEmpty, !password.isEmpty else { error = "Escribe tu correo y tu contraseña."; return }
        busy = true; defer { busy = false }
        do { try await session.login(email: mail, password: password) }
        catch { self.error = error.localizedDescription }
    }
}

private struct ForgotSheet: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("¿Olvidaste la contraseña?").font(DipperFont.title(28)).tracking(-0.8).foregroundStyle(Theme.ink)
            Text("Dipper no envía correos de recuperación. Si tu sesión sigue abierta en otro dispositivo, cámbiala en Ajustes › Contraseña. Si no, restablécela desde el ordenador con npm run reset-password.")
                .font(DipperFont.text(16)).foregroundStyle(Theme.muted)
            Spacer()
            Button("Entendido") { dismiss() }.buttonStyle(WideButtonStyle(.white))
        }
        .padding(24)
        .background(Theme.bg)
    }
}
