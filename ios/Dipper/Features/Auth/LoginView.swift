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

    /// Donde empiezan los campos (desde el borde superior del contenido): al 54 % del alto de la pantalla, ya sobre lo verde.
    private static var fieldsTop: CGFloat {
        let top = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.safeAreaInsets.top }.first ?? 59
        return UIScreen.main.bounds.height * 0.54 - top
    }

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            WavesBackground()
            FormScreen(opaque: false) {
                ZStack(alignment: .top) {
                    // Título y subtítulo, arriba, sobre el fondo liso.
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Dipper").font(.dipper(84, .heavy)).tracking(-3.5).foregroundStyle(Theme.ink)
                            .minimumScaleFactor(0.6).lineLimit(1).padding(.top, 34).padding(.leading, 4).staggerIn(0, step: 0.1, offset: 26)
                        Text("Tus gastos del mes, a la vista.").font(DipperFont.body(18)).foregroundStyle(Theme.ink)
                            .frame(width: 240, alignment: .leading).fixedSize(horizontal: false, vertical: true).padding(.top, 8).padding(.leading, 4).staggerIn(1, step: 0.1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)

                    // Campos y enlace: siempre dentro de la zona verde (las bandas acaban al 48 % del alto).
                    VStack(spacing: 0) {
                        VStack(spacing: 12) {
                            DipperField(icon: .mail, placeholder: "Correo electrónico", text: $email).emailInput()
                            DipperField(icon: .lock, placeholder: "Contraseña", text: $password, secure: true)
                        }
                        .staggerIn(3, step: 0.1)
                        HStack {
                            if !error.isEmpty { ErrorText(error) }
                            Spacer(minLength: 8)
                            LinkU("Olvidé mi contraseña") { showForgot = true }
                        }
                        .padding(.top, 12)
                    }
                    .padding(.top, Self.fieldsTop)

                    // Entrar y "Crear cuenta", abajo.
                    VStack(spacing: 0) {
                        Spacer(minLength: 0)
                        Button { Task { await submit() } } label: { Text("Entrar") }
                            .buttonStyle(WideButtonStyle(.lima, busy: busy)).staggerIn(5, step: 0.1)
                        HStack(spacing: 4) {
                            Text("¿Primera vez?").font(DipperFont.body(16)).foregroundStyle(Theme.ink)
                            LinkU("Crear cuenta", size: 16, action: onRegister)
                        }
                        .frame(maxWidth: .infinity).padding(.top, 14)
                    }
                    .frame(maxHeight: .infinity)
                }
            }
        }
        .onChange(of: email) { error = "" }
        .onChange(of: password) { error = "" }
        .dipperSheet(isPresented: $showForgot) { close in ForgotSheet(close: close) }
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
    let close: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("¿Olvidaste la contraseña?").font(DipperFont.title(28)).tracking(-0.8).foregroundStyle(Theme.ink).lineSpacing(-2)
            Text("Dipper no envía correos de recuperación. Si tu sesión sigue abierta en otro dispositivo, cámbiala en Ajustes › Contraseña. Si no, restablécela desde el ordenador con npm run reset-password.")
                .font(DipperFont.text(16)).foregroundStyle(Theme.muted).padding(.top, 10)
            Button("Entendido") { close() }.buttonStyle(WideButtonStyle(.white)).padding(.top, 18)
        }
    }
}
