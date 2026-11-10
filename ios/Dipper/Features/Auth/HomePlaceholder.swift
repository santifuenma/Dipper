import SwiftUI
import DipperKit

/// Inicio provisional de la Fase 1: demuestra la sesión (la Fase 2 lo sustituye por el Inicio real).
struct HomePlaceholder: View {
    @Environment(SessionStore.self) private var session
    let user: User
    @State private var showPassword = false

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 16) {
                TopBar("Dipper")
                Text("Hola, \(user.name)").font(DipperFont.title(34)).tracking(-0.8).foregroundStyle(Theme.ink).padding(.top, 8)
                Text(user.email).font(DipperFont.body(15)).foregroundStyle(Theme.muted)

                if session.shouldOfferFaceId {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("¿Entrar con Face ID?").font(DipperFont.title(18)).foregroundStyle(Theme.ink)
                        Text("La próxima vez entrarás sin escribir la contraseña.").font(DipperFont.text(15)).foregroundStyle(Theme.muted)
                        Button("Activar Face ID") { Task { _ = await session.enableFaceId() } }.buttonStyle(WideButtonStyle(.dark))
                        LinkU("Ahora no") { session.dismissFaceIdOffer() }.frame(maxWidth: .infinity)
                    }
                    .padding(20)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
                    .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).stroke(Theme.line, lineWidth: Theme.lineWidth))
                }

                Spacer()
                Button("Cambiar contraseña") { showPassword = true }.buttonStyle(WideButtonStyle(.white))
                Button("Salir") { Task { await session.logout() } }.buttonStyle(WideButtonStyle(.white))
            }
        }
        .fullScreenCover(isPresented: $showPassword) { ChangePasswordView() }
    }
}
