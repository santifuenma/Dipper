import SwiftUI
import DipperKit

/// Fila deslizable como en la PWA (`swipeRow`): al deslizar a la izquierda la fila se aparta 110 y deja ver dos botones redondos de 44,
/// Editar (lápiz) y Borrar (papelera con confirmación). Se queda abierta si se pasa de la mitad; más allá tira con resistencia (÷3).
/// Abrir una fila cierra las demás (`openId` compartido); tocar la fila abierta la cierra; el gesto vertical sigue siendo scroll.
struct SwipeRow<Content: View>: View {
    let id: Int
    @Binding var openId: Int?
    let onTap: () -> Void
    let onEdit: () -> Void
    let onDelete: () -> Void
    @ViewBuilder let content: Content

    @State private var drag: CGFloat = 0
    @State private var horizontal = false
    private let reveal: CGFloat = 110

    private var base: CGFloat { openId == id ? -reveal : 0 }
    private var offset: CGFloat {
        let raw = base + drag
        if raw < -reveal { return -reveal + (raw + reveal) / 3 }   // más allá de 110, con resistencia
        if raw > 0 { return raw / 3 }
        return raw
    }

    var body: some View {
        ZStack(alignment: .trailing) {
            HStack(spacing: 10) {
                RoundButton(.edit) { close(); onEdit() }
                TrashButton(hint: "") { onDelete() }
            }
            .opacity(offset < -6 ? 1 : 0)

            content
                .offset(x: offset)
                .contentShape(Rectangle())
                .onTapGesture { if openId == id { close() } else { onTap() } }
                .simultaneousGesture(
                    DragGesture(minimumDistance: 10)
                        .onChanged { v in
                            if !horizontal { guard abs(v.translation.width) > abs(v.translation.height) else { return }; horizontal = true
                                if openId != nil && openId != id { openId = nil } }
                            drag = v.translation.width
                        }
                        .onEnded { v in
                            guard horizontal else { return }
                            let final = base + v.translation.width
                            withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) {
                                openId = final < -reveal / 2 ? id : nil
                                drag = 0
                            }
                            horizontal = false
                        }
                )
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.8), value: openId)
    }

    private func close() { withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) { openId = nil } }
}
