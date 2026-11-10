import SwiftUI
import DipperKit

/// Ajustes mínimo de la Fase 2 (cuenta, Face ID, contraseña y salir). Tarjetas, categorías y el resto llegan en la Fase 3 y 6.
struct AjustesView: View {
    let user: User
    @Binding var path: [Route]
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var showPassword = false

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
                Button("Salir") { Task { await session.logout() } }.buttonStyle(WideButtonStyle(.white))
            }
        }
        .fullScreenCover(isPresented: $showPassword) { ChangePasswordView() }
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
