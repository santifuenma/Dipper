import SwiftUI
import DipperKit

/// Guía de unos 6 toques para crear la automatización *Transacción* en Atajos. iOS no deja crearla desde una app.
struct ConectarApplePayView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @AppStorage("dipper_applepay_steps") private var doneRaw = ""

    private struct Step { let title: String; let text: String }
    private let steps = [
        Step(title: "Abre Atajos", text: "Ve a la pestaña Automatización y pulsa +."),
        Step(title: "Elige «Transacción»", text: "Selecciona tus tarjetas de Wallet (o todas) y marca «Ejecutar inmediatamente»."),
        Step(title: "Añade la acción de Dipper", text: "Busca «Registrar pago en Dipper» en la lista de acciones."),
        Step(title: "Rellena los datos", text: "Importe → Importe de la transacción, Comercio → Comercio, Tarjeta → Tarjeta o pase."),
        Step(title: "Desactiva «Pedir confirmación»", text: "Así el pago llega solo, sin que tengas que tocar nada."),
        Step(title: "Listo", text: "Haz un pago con Apple Pay. Dipper te pedirá la categoría de los comercios nuevos."),
    ]
    private var done: Set<Int> { Set(doneRaw.split(separator: ",").compactMap { Int($0) }) }

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 14) {
                TopBar("Apple Pay", onBack: { dismiss() })
                ScrollView {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Conecta Apple Pay").font(DipperFont.title(34)).tracking(-0.8).foregroundStyle(Theme.ink)
                        Text("Cada pago con Apple Pay llegará solo a Dipper. Son unos 6 toques, una única vez.")
                            .font(DipperFont.text(16)).foregroundStyle(Theme.muted)
                        ForEach(Array(steps.enumerated()), id: \.offset) { i, s in step(i, s) }
                    }
                }
                .scrollIndicators(.hidden)
                Button("Abrir Atajos") { if let u = URL(string: "shortcuts://") { openURL(u) } }.buttonStyle(WideButtonStyle(.lima))
            }
        }
    }

    private func step(_ i: Int, _ s: Step) -> some View {
        let isDone = done.contains(i)
        return Button {
            var d = done; if isDone { d.remove(i) } else { d.insert(i) }
            doneRaw = d.sorted().map(String.init).joined(separator: ",")
        } label: {
            HStack(alignment: .top, spacing: 12) {
                ZStack {
                    Circle().fill(isDone ? Theme.ink : Theme.pastels[i % Theme.pastels.count]).frame(width: 34, height: 34)
                    if isDone { IconView(.check, size: 16).foregroundStyle(.white) } else { Text("\(i + 1)").font(DipperFont.title(16)).foregroundStyle(Theme.ink) }
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text(s.title).font(DipperFont.title(17)).foregroundStyle(Theme.ink)
                    Text(s.text).font(DipperFont.text(14)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
                }
                Spacer()
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        }
        .buttonStyle(PressStyle())
    }
}
