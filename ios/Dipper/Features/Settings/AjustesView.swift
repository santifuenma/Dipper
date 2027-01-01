import SwiftUI
import DipperKit
import UserNotifications

/// Ajustes mínimo de la Fase 2 (cuenta, Face ID, contraseña y salir). Tarjetas, categorías y el resto llegan en la Fase 3 y 6.
struct AjustesView: View {
    let user: User
    @Binding var path: [Route]
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var showPassword = false
    @State private var showDelete = false
    @State private var showAspecto = false
    @AppStorage(Aspecto.key) private var aspecto = Aspecto.claro
    @State private var notifStatus: UNAuthorizationStatus = .notDetermined
    @Environment(\.openURL) private var openURL

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Ajustes", onBack: { dismiss() })
                ScrollView {
                    VStack(spacing: 8) {
                        HStack(spacing: 16) {
                            Dots(size: 26)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(user.name).font(.dipper(22, .heavy)).tracking(-0.4).foregroundStyle(Theme.ink).lineLimit(1)
                                Text(user.email).font(DipperFont.text(14)).foregroundStyle(Theme.muted).lineLimit(1)
                            }
                            Spacer()
                        }
                        .padding(.horizontal, 20).frame(height: 79)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.header))
                        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.header).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                        .padding(.bottom, 2).staggerIn(0)

                        link(.card, 0xA9D8FF, "Tarjetas", "Añadir, editar y borrar") { path.append(.tarjetas) }.staggerIn(1)
                        link(.categories, 0xCDF56B, "Categorías", "Crear, editar y borrar") { path.append(.categorias) }.staggerIn(2)
                        link(.applePay, 0xFFC93C, "Conectar Apple Pay", "Tu enlace y los pasos del atajo") { path.append(.conectarApplePay) }.staggerIn(3)
                        link(.lock, 0xCDB6FF, "Cambiar contraseña", "Cambiarla cuando quieras") { showPassword = true }.staggerIn(4)
                        link(.contrast, 0xFFC93C, "Aspecto", aspecto.title) { showAspecto = true }.staggerIn(5)
                        row(.bell, 0xFFA8D2, "Avisos de pagos", notifStatus == .authorized ? "Activados" : notifStatus == .denied ? "Desactivados en Ajustes del iPhone" : "Te avisan al llegar un pago por revisar") {
                            Task { await toggleNotifications() }
                        } trailing: {
                            Pill(notifStatus == .authorized ? "Activado" : "Activar", fill: notifStatus == .authorized ? Theme.lima : Theme.surface).papel()
                        }
                        if session.canUseFaceId {
                            row(.faceId, 0x98EBC6, "Face ID", session.faceIdEnabled ? "Activado" : "Desactivado", action: {
                                if session.faceIdEnabled { session.disableFaceId() } else { Task { _ = await session.enableFaceId() } }
                            }) { Pill(session.faceIdEnabled ? "Activado" : "Activar", fill: session.faceIdEnabled ? Theme.lima : Theme.surface).papel() }
                        }
                    }
                    .padding(.top, 8)
                }
                .scrollIndicators(.hidden)
                Button { Task { await session.logout() } } label: { Text("Salir").foregroundStyle(Theme.danger) }.buttonStyle(WideButtonStyle(.white))
                LinkU("Borrar cuenta", size: 15, color: Theme.danger) { showDelete = true }.frame(maxWidth: .infinity).padding(.top, 12)
            }
        }
        .task { notifStatus = await Notifier.status() }
        .fullScreenCover(isPresented: $showPassword) { ChangePasswordView() }
        .dipperSheet(isPresented: $showDelete, writes: true) { close in DeleteAccountSheet(close: close) }
        .dipperSheet(isPresented: $showAspecto) { _ in AspectoSheet() }
        #if DEBUG
        .onAppear { if ProcessInfo.processInfo.arguments.contains("-devHojaAspecto") { showAspecto = true } }
        #endif
    }

    private func link(_ icon: Icon, _ color: UInt32, _ title: String, _ subtitle: String, action: @escaping () -> Void) -> some View {
        row(icon, color, title, subtitle, action: action) { IconView(.chevron).foregroundStyle(Theme.ink) }
    }

    /// Fila de Ajustes: caja de 63 de alto con círculo de color de 40, título 16/700, subtítulo 13/500 y algo al final.
    private func row<T: View>(_ icon: Icon, _ color: UInt32, _ title: String, _ subtitle: String, action: @escaping () -> Void, @ViewBuilder trailing: () -> T) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                IconView(icon).foregroundStyle(Theme.ink).papel().frame(width: 40, height: 40).background(Color(hex: color), in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(DipperFont.label(16)).foregroundStyle(Theme.ink)
                    Text(subtitle).font(DipperFont.text(13)).foregroundStyle(Theme.muted).lineLimit(1)
                }
                Spacer(minLength: 8)
                trailing()
            }
            .padding(.horizontal, 14).frame(height: 63)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        }
        .buttonStyle(PressStyle())
    }

    private func toggleNotifications() async {
        switch notifStatus {
        case .notDetermined: _ = await Notifier.requestPermission()
        case .denied, .authorized, .provisional, .ephemeral:
            if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) }   // se cambia en Ajustes del iPhone
        @unknown default: break
        }
        notifStatus = await Notifier.status()
    }

}

/// Hoja "¿Borrar tu cuenta?": explica que se borra todo para siempre y pide la contraseña (lo exige el App Store).
private struct DeleteAccountSheet: View {
    let close: () -> Void
    @Environment(SessionStore.self) private var session
    @State private var password = ""
    @State private var error = ""
    @State private var busy = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("¿Borrar tu cuenta?").font(DipperFont.title(28)).tracking(-0.8).foregroundStyle(Theme.ink)
            Text("Se borran para siempre tus pagos, tarjetas, categorías y presupuesto. No se puede deshacer.")
                .font(DipperFont.text(16)).foregroundStyle(Theme.muted).padding(.top, 10)
            DipperField(icon: .lock, placeholder: "Tu contraseña", text: $password, secure: true).padding(.top, 16)
            if !error.isEmpty { ErrorText(error).padding(.top, 8) }
            Button { Task { await delete() } } label: { Text("Borrar mi cuenta").foregroundStyle(Theme.danger) }
                .buttonStyle(WideButtonStyle(.white, busy: busy)).disabled(password.isEmpty).padding(.top, 18)
            Button("Cancelar") { close() }.buttonStyle(WideButtonStyle(.lima)).padding(.top, 10)
        }
        .onChange(of: password) { error = "" }
    }

    private func delete() async {
        busy = true; defer { busy = false }
        do { try await session.deleteAccount(password: password) } catch { self.error = error.localizedDescription }
    }
}
