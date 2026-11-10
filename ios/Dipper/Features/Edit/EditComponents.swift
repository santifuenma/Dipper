import SwiftUI
import DipperKit

/// Teclado numérico de Nuevo gasto y de la hoja de importes (sin decimales en el Presupuesto).
struct AmountKeypad: View {
    @Binding var input: AmountInput
    /// Alto de cada tecla: 69 en la PWA a 874 de alto; en pantallas más bajas se encoge hasta 44.
    var keyHeight: CGFloat = 69
    var body: some View {
        let keys: [[AmountInput.Key?]] = [[.digit(1), .digit(2), .digit(3)], [.digit(4), .digit(5), .digit(6)],
                                          [.digit(7), .digit(8), .digit(9)], [input.allowsDecimals ? .comma : nil, .digit(0), .delete]]
        VStack(spacing: 8) {
            ForEach(0..<4, id: \.self) { r in
                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { c in
                        if let key = keys[r][c] {
                            Button { input.press(key) } label: {
                                Group {
                                    switch key {
                                    case .digit(let d): Text("\(d)").font(.dipper(22, .bold))
                                    case .comma: Text(",").font(.dipper(22, .bold))
                                    case .delete: IconView(.keyDelete, size: 24)
                                    }
                                }
                                .foregroundStyle(Theme.ink).frame(maxWidth: .infinity).frame(height: keyHeight)
                                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                            }
                            .buttonStyle(PressStyle())
                        } else { Color.clear.frame(maxWidth: .infinity).frame(height: keyHeight) }
                    }
                }
            }
        }
    }
}

/// Ficha seleccionable (categoría, tarjeta, color): lima cuando está elegida.
struct Chip<Lead: View>: View {
    let title: String
    let selected: Bool
    let action: () -> Void
    @ViewBuilder let lead: Lead
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) { lead; Text(title).font(DipperFont.label(14)).lineLimit(1) }
                .foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 38)
                .background(selected ? Theme.lima : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        }
        .buttonStyle(PressStyle())
    }
}

struct CategoryChip: View {
    let category: DipperKit.Category
    let selected: Bool
    let action: () -> Void
    var body: some View {
        Chip(title: category.name, selected: selected, action: action) {
            IconView(category: category.icon, size: 18)
        }
    }
}

/// Fichas de tarjeta (128×56, del color de la tarjeta) + Efectivo (id nil), en una fila deslizable.
struct CardChips: View {
    let cards: [Card]
    @Binding var selected: Int?
    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach(cards) { c in
                    CardChoice(name: c.name, detail: "···· \(c.last4 ?? "")", color: c.color, selected: selected == c.id) { selected = c.id }
                }
                CardChoice(name: "Efectivo", detail: "Otros", color: nil, selected: selected == nil) { selected = nil }
            }
            .padding(.vertical, 3)
        }
        .scrollIndicators(.hidden).edgeToEdgeRow()
    }
}

/// Pastilla de fecha: calendario + texto, y debajo un selector nativo invisible que se abre al tocarla.
struct DatePill: View {
    @Binding var date: Date
    var range: ClosedRange<Date>
    var body: some View {
        let label = Format.dayLabel(date.timeIntervalSince1970 * 1000)
        HStack(spacing: 8) {
            IconView(.calendar, size: 16)
            Text(label == "hoy" ? "Hoy" : label == "ayer" ? "Ayer" : Format.dayFull(date.timeIntervalSince1970 * 1000)).font(DipperFont.label(14))
        }
        .foregroundStyle(Theme.ink).padding(.horizontal, 15).frame(height: 38)
        .background(Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        .overlay {
            DatePicker("", selection: $date, in: range, displayedComponents: .date).labelsHidden()
                .environment(\.timeZone, Format.tz).environment(\.locale, Locale(identifier: "es_ES"))
                .blendMode(.destinationOver).opacity(0.02).scaleEffect(1.4)
        }
    }
}

/// Campo con etiqueta de los formularios (Nombre, Últimos 4 dígitos…).
struct LabeledField: View {
    let label: String
    var help: String?
    @Binding var text: String
    var placeholder = ""
    var numeric = false
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionLabel(label)
            TextField("", text: $text, prompt: Text(placeholder).foregroundColor(Theme.faint))
                .font(.dipper(17, .semibold)).foregroundStyle(Theme.ink)
                .padding(.horizontal, 16).frame(height: 48)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                #if os(iOS)
                .keyboardType(numeric ? .numberPad : .default)
                #endif
            if let help { Text(help).font(DipperFont.text(13)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true) }
        }
    }
}

/// Papelera con confirmación: primer toque se rellena de --danger, segundo borra.
struct TrashButton: View {
    let hint: String
    let onConfirm: () -> Void
    @State private var armed = false
    var body: some View {
        RoundButton(.trash, dashed: true, danger: armed) {
            if armed { onConfirm() } else {
                armed = true
                Task { try? await Task.sleep(for: .seconds(4)); armed = false }
            }
        }
        .overlay(alignment: .bottomTrailing) {
            if armed { Text(hint).font(DipperFont.body(13)).foregroundStyle(Theme.danger).frame(width: 220, alignment: .trailing)
                .fixedSize(horizontal: false, vertical: true).offset(y: 44).allowsHitTesting(false) }
        }
        .zIndex(1)
    }
}

/// Hoja para escribir un importe con el teclado (Presupuesto, y el importe de un pago).
struct AmountSheet: View {
    let title: String
    var icon: DipperKit.Category?
    var allowsDecimals = false
    var suffix = "al mes"
    let onDone: (Int?) -> Void
    @State private var input: AmountInput
    @Environment(\.dismiss) private var dismiss

    init(title: String, icon: DipperKit.Category? = nil, allowsDecimals: Bool = false, suffix: String = "al mes", initial: String = "", onDone: @escaping (Int?) -> Void) {
        self.title = title; self.icon = icon; self.allowsDecimals = allowsDecimals; self.suffix = suffix; self.onDone = onDone
        _input = State(initialValue: AmountInput(text: initial, allowsDecimals: allowsDecimals))
    }

    var body: some View {
        VStack(spacing: 16) {
            HStack(spacing: 10) {
                if let icon { CategoryCircle(icon, size: 36) }
                Text(title).font(DipperFont.title(20)).foregroundStyle(Theme.ink)
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(input.text.isEmpty ? "0" : input.display).font(.dipper(56, .heavy)).tracking(-2)
                    .foregroundStyle(input.text.isEmpty ? Theme.faint : Theme.ink).minimumScaleFactor(0.5).lineLimit(1)
                Text("€ \(suffix)").font(DipperFont.title(18)).foregroundStyle(Theme.muted)
            }
            AmountKeypad(input: $input)
            Button("Listo") { onDone(input.text.isEmpty ? nil : input.cents); dismiss() }.buttonStyle(WideButtonStyle(.lima))
        }
        .padding(20).background(Theme.bg).presentationDetents([.large])
    }
}
