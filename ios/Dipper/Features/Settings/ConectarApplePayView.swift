import SwiftUI
import DipperKit

/// Guía para que cada pago con Apple Pay llegue solo. iOS no deja crear la automatización *Transacción* desde una app, así que son pasos
/// en tarjetas como los de la PWA: círculo de color con el número, título 17/800, texto 14/500 y una pastilla de 38 ("Abrir Atajos", "Hecho").
struct ConectarApplePayView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @AppStorage("dipper_applepay_steps") private var doneRaw = ""

    private struct Step { let title: String; let text: String; let action: String? }
    private let steps = [
        Step(title: "Abre Atajos y crea la automatización", text: "Pestaña Automatización › + › «Transacción». Elige tus tarjetas y marca «Ejecutar inmediatamente», sin pedir confirmación.", action: "Abrir Atajos"),
        Step(title: "Añade «Registrar pago en Dipper»", text: "Es una acción de Dipper: ya aparece sola en la lista de acciones y en Siri.", action: nil),
        Step(title: "Rellena tres datos", text: "Importe → Importe de la transacción, Comercio → Comercio, Tarjeta → Tarjeta o pase. Y listo.", action: nil),
    ]
    private let colors: [UInt32] = [0xFFC93C, 0xFFA8D2, 0x98EBC6, 0xA9D8FF, 0xCDB6FF, 0xFFC2A1]
    private var done: Set<Int> { Set(doneRaw.split(separator: ",").compactMap { Int($0) }) }

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("", onBack: { dismiss() })
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Que tus pagos lleguen solos").font(.dipper(32, .heavy)).tracking(-1).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
                        Text("Se configura una sola vez.").font(DipperFont.text(15)).foregroundStyle(Theme.muted).padding(.top, 6)
                        VStack(spacing: 9) { ForEach(Array(steps.enumerated()), id: \.offset) { i, s in step(i, s) } }.padding(.top, 14)
                        HStack(alignment: .top, spacing: 10) {
                            IconView(.info, size: 20)
                            Text("Cuando termines, haz un pago con Apple Pay: Dipper te pedirá la categoría de los comercios nuevos. Los gastos en efectivo o Bizum se añaden a mano con el botón +.")
                                .font(DipperFont.body(14)).fixedSize(horizontal: false, vertical: true)
                        }
                        .foregroundStyle(Theme.ink).padding(.horizontal, 16).padding(.vertical, 13)
                        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
                        .padding(.top, 10)
                    }
                    .padding(.bottom, 12)
                }
                .scrollIndicators(.hidden).fullWidthScroll()
                Button("Entendido") { dismiss() }.buttonStyle(WideButtonStyle(.lima))
            }
        }
    }

    private func step(_ i: Int, _ s: Step) -> some View {
        let isDone = done.contains(i)
        return HStack(alignment: .top, spacing: 12) {
            ZStack {
                Circle().fill(isDone ? Theme.ink : Color(hex: colors[i % colors.count])).frame(width: 34, height: 34)
                if isDone { IconView(.check, size: 16).foregroundStyle(Theme.onInk) } else { Text("\(i + 1)").font(DipperFont.title(16)).foregroundStyle(Theme.ink).papel() }
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(s.title).font(DipperFont.title(17)).foregroundStyle(Theme.ink)
                Text(s.text).font(DipperFont.text(14)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 8) {
                    if let action = s.action {
                        pill(action, filled: false) { if let u = URL(string: "shortcuts://") { openURL(u) } }
                    }
                    pill(isDone ? "Hecho ✓" : "Hecho", filled: isDone) { toggle(i) }
                }
                .padding(.top, 6)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16).padding(.vertical, 14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    private func pill(_ title: String, filled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(DipperFont.title(14)).foregroundStyle(Theme.ink).padding(.horizontal, 16).frame(height: 38)
                .background(filled ? Theme.lima : Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel()
        }
        .buttonStyle(PressStyle())
    }

    private func toggle(_ i: Int) {
        var d = done; if d.contains(i) { d.remove(i) } else { d.insert(i) }
        doneRaw = d.sorted().map(String.init).joined(separator: ",")
    }
}
