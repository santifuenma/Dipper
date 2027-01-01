import SwiftUI
import DipperKit

/// Pantalla de desbloqueo con Face ID (token ya guardado en el llavero).
struct LockView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        Screen {
            VStack(spacing: 16) {
                Spacer()
                Dots(size: 24, ring: Theme.bg)
                Text("Dipper").font(.dipper(60, .heavy)).tracking(-2).foregroundStyle(Theme.ink)
                Text("Desbloquea para ver tus gastos.").font(DipperFont.body(16)).foregroundStyle(Theme.muted)
                Spacer()
                Button { Task { await session.unlock() } } label: {
                    HStack(spacing: 8) { IconView(.faceId); Text("Entrar con Face ID") }
                }
                .buttonStyle(WideButtonStyle(.dark))
                LinkU("Salir de la cuenta", size: 15) { Task { await session.logout() } }.padding(.top, 8)
            }
        }
        .task { await session.unlock() }
    }
}
