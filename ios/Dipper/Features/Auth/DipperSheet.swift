import SwiftUI
import DipperKit

/// Hoja inferior como la de la PWA (`.sheet-bg` / `.sheet`): fondo oscurecido al 35 %, hoja blanca flotante con 8 de margen a los lados
/// y abajo, esquinas de 30 arriba y 48 abajo (concéntricas con las de la pantalla), padding 26/22, y sube con curva en 0,5 s.
/// Tocar fuera la cierra si es informativa (`dismissible`).
struct DipperSheet<Sheet: View>: ViewModifier {
    @Binding var isPresented: Bool
    var dismissible = true
    let sheet: (@escaping () -> Void) -> Sheet

    private var safeBottom: CGFloat {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.safeAreaInsets.bottom }.first ?? 34
    }

    func body(content: Content) -> some View {
        ZStack {
            content
            if isPresented {
                Theme.ink.opacity(0.35).ignoresSafeArea()
                    .onTapGesture { if dismissible { close() } }
                    .transition(.opacity).zIndex(1)
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    sheet { close() }
                        .padding(EdgeInsets(top: 26, leading: 22, bottom: max(22, safeBottom + 4), trailing: 22))
                        .frame(maxWidth: .infinity)
                        .background(UnevenRoundedRectangle(topLeadingRadius: 30, bottomLeadingRadius: 48, bottomTrailingRadius: 48, topTrailingRadius: 30).fill(Color.white))
                        .overlay(UnevenRoundedRectangle(topLeadingRadius: 30, bottomLeadingRadius: 48, bottomTrailingRadius: 48, topTrailingRadius: 30)
                            .strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                        .padding(.horizontal, 8).padding(.bottom, 8)
                }
                .ignoresSafeArea(edges: .bottom)
                .transition(.move(edge: .bottom)).zIndex(2)
            }
        }
        .animation(.timingCurve(0.32, 0.72, 0, 1, duration: 0.5), value: isPresented)
    }

    private func close() { isPresented = false }
}

extension View {
    func dipperSheet<S: View>(isPresented: Binding<Bool>, dismissible: Bool = true, @ViewBuilder content: @escaping (@escaping () -> Void) -> S) -> some View {
        modifier(DipperSheet(isPresented: isPresented, dismissible: dismissible, sheet: content))
    }
}
