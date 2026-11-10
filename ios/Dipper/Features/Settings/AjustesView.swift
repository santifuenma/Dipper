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
    @State private var notifStatus: UNAuthorizationStatus = .notDetermined
    @Environment(\.openURL) private var openURL

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 14) {
                TopBar("Ajustes", onBack: { dismiss() })
                HStack(spacing: 12) {
                    Dots(size: 22)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(user.name).font(DipperFont.title(22)).foregroundStyle(Theme.ink)
                        Text(user.email).font(DipperFont.text(14)).foregroundStyle(Theme.muted)
                    }
                    Spacer()
                }
                .padding(18).background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.header))
                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.header).stroke(Theme.line, lineWidth: Theme.lineWidth))

                Button { path.append(.tarjetas) } label: { row(icon: .card, title: "Tarjetas", subtitle: "Las que usas con Apple Pay") { IconView(.chevron).foregroundStyle(Theme.muted) } }.buttonStyle(PressStyle())
                Button { path.append(.categorias) } label: { row(icon: .categories, title: "Categorías", subtitle: "Nombre, icono y color") { IconView(.chevron).foregroundStyle(Theme.muted) } }.buttonStyle(PressStyle())
                Button { path.append(.conectarApplePay) } label: { row(icon: .applePay, title: "Conectar Apple Pay", subtitle: "Cada pago llega solo") { IconView(.chevron).foregroundStyle(Theme.muted) } }.buttonStyle(PressStyle())
                Button { Task { await toggleNotifications() } } label: {
                    row(icon: .bell, title: "Avisos de pagos", subtitle: notifStatus == .authorized ? "Activados" : notifStatus == .denied ? "Desactivados en Ajustes del iPhone" : "Te avisan al llegar un pago por revisar") {
                        Pill(notifStatus == .authorized ? "Activado" : "Activar", fill: notifStatus == .authorized ? Theme.lima : Theme.surface)
                    }
                }.buttonStyle(PressStyle())
                if session.canUseFaceId {
                    row(icon: .faceId, title: "Face ID", subtitle: session.faceIdEnabled ? "Activado" : "Desactivado") {
                        Toggle("", isOn: Binding(get: { session.faceIdEnabled }, set: { on in
                            if on { Task { _ = await session.enableFaceId() } } else { session.disableFaceId() }
                        })).labelsHidden().tint(Theme.lima)
                    }
                }
                Button { showPassword = true } label: { row(icon: .lock, title: "Contraseña", subtitle: "Cambiarla") { IconView(.chevron).foregroundStyle(Theme.muted) } }
                    .buttonStyle(PressStyle())
                Spacer()
                Button { Task { await session.logout() } } label: { Text("Salir").foregroundStyle(Theme.danger) }.buttonStyle(WideButtonStyle(.white))
                LinkU("Borrar cuenta", size: 15) { showDelete = true }.foregroundStyle(Theme.danger).frame(maxWidth: .infinity)
            }
        }
        .task { notifStatus = await Notifier.status() }
        .fullScreenCover(isPresented: $showPassword) { ChangePasswordView() }
        .sheet(isPresented: $showDelete) { DeleteAccountSheet().presentationDetents([.height(420)]) }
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

    private func row<T: View>(icon: Icon, title: String, subtitle: String, @ViewBuilder trailing: () -> T) -> some View {
        HStack(spacing: 12) {
            IconView(icon).foregroundStyle(Theme.ink).frame(width: 40, height: 40).background(Theme.pastels[3], in: Circle())
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(DipperFont.label(16)).foregroundStyle(Theme.ink)
                Text(subtitle).font(DipperFont.text(13)).foregroundStyle(Theme.muted)
            }
            Spacer()
            trailing()
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).stroke(Theme.line, lineWidth: Theme.lineWidth))
    }
}

/// Hoja "¿Borrar tu cuenta?": explica que se borra todo para siempre y pide la contraseña (lo exige el App Store).
private struct DeleteAccountSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var password = ""
    @State private var error = ""
    @State private var busy = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("¿Borrar tu cuenta?").font(DipperFont.title(28)).tracking(-0.8).foregroundStyle(Theme.ink)
            Text("Se borran para siempre tus pagos, tarjetas, categorías y presupuesto. No se puede deshacer.")
                .font(DipperFont.text(16)).foregroundStyle(Theme.muted)
            DipperField(icon: .lock, placeholder: "Tu contraseña", text: $password, secure: true)
            if !error.isEmpty { ErrorText(error) }
            Spacer()
            Button { Task { await delete() } } label: { Text("Borrar mi cuenta").foregroundStyle(Theme.danger) }
                .buttonStyle(WideButtonStyle(.white, busy: busy)).disabled(password.isEmpty)
            Button("Cancelar") { dismiss() }.buttonStyle(WideButtonStyle(.lima))
        }
        .padding(24).background(Theme.bg)
        .onChange(of: password) { error = "" }
    }

    private func delete() async {
        busy = true; defer { busy = false }
        do { try await session.deleteAccount(password: password) } catch { self.error = error.localizedDescription }
    }
}
