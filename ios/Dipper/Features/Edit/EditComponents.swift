import SwiftUI
import DipperKit

/// Teclado numérico de Nuevo gasto y de la hoja de importes (sin decimales en el Presupuesto).
struct AmountKeypad: View {
    @Binding var input: AmountInput
    // (la háptica de cada tecla va en el cuerpo)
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
                                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small))
                                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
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
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small))
                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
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
        .sensoryFeedback(.warning, trigger: armed) { _, on in on }
    }
}

/// Hoja para escribir un importe con el teclado (Presupuesto y el importe de un pago): título (con el icono de la categoría si es una),
/// importe grande con cursor, teclado y **Listo**. Lo escrito sustituye al importe; sin escribir nada no cambia.
struct AmountSheet: View {
    let title: String
    var icon: DipperKit.Category?
    var suffix = "al mes"
    let close: () -> Void
    let onDone: (Int?) -> Void
    @State private var input: AmountInput

    init(title: String, icon: DipperKit.Category? = nil, allowsDecimals: Bool = false, suffix: String = "al mes", initial: String = "",
         close: @escaping () -> Void, onDone: @escaping (Int?) -> Void) {
        self.title = title; self.icon = icon; self.suffix = suffix; self.close = close; self.onDone = onDone
        _input = State(initialValue: AmountInput(text: initial, allowsDecimals: allowsDecimals))
    }

    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 10) {
                if let icon { CategoryCircle(icon, size: 34) }
                Text(title).font(DipperFont.title(20)).foregroundStyle(Theme.ink)
                Spacer()
            }
            HStack(alignment: .lastTextBaseline, spacing: 2) {
                Text(input.text.isEmpty ? "0" : input.display).font(.dipper(min(72, UIScreen.main.bounds.height * 0.086), .heavy)).tracking(-3)
                    .foregroundStyle(input.text.isEmpty ? Theme.ink.opacity(0.28) : Theme.ink).minimumScaleFactor(0.5).lineLimit(1)
                    .contentTransition(.numericText()).animation(.snappy(duration: 0.25), value: input.text)
                BlinkingCaret(height: 48).padding(.leading, 2)
                Text("€").font(.dipper(34, .bold)).foregroundStyle(Theme.ink).padding(.leading, 4)
                if !suffix.isEmpty { Text(suffix).font(DipperFont.title(18)).foregroundStyle(Theme.muted).padding(.leading, 4) }
                Spacer(minLength: 0)
            }
            AmountKeypad(input: $input, keyHeight: 58)
            Button("Listo") { onDone(input.text.isEmpty ? nil : input.cents); close() }.buttonStyle(WideButtonStyle(.lima))
        }
    }
}

/// Cursor parpadeante (4 de ancho, radio 2, tinta).
struct BlinkingCaret: View {
    var height: CGFloat = 60
    @State private var on = true
    var body: some View {
        RoundedRectangle(cornerRadius: 2).fill(Theme.ink).frame(width: 4, height: height).opacity(on ? 1 : 0)
            .task { while !Task.isCancelled { try? await Task.sleep(for: .milliseconds(550)); on.toggle() } }
            .accessibilityHidden(true)
    }
}

/// Elegido en un selector de icono o color: escala 1,1 y anillo de 3 en `--bg` + 2 en `--ink` (como `box-shadow` de la PWA).
extension View {
    func swatchSelected(_ on: Bool) -> some View {
        self.overlay { if on {
            ZStack {
                Circle().inset(by: -1.5).stroke(Theme.bg, lineWidth: 3)
                Circle().inset(by: -4).stroke(Theme.ink, lineWidth: 2)
            }
        } }
        .scaleEffect(on ? 1.1 : 1).animation(.spring(response: 0.3, dampingFraction: 0.6), value: on)
    }
}

private func fold(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current) }

/// Editor del nombre del comercio: campo con "Listo" (50 de alto), la línea de Apple Pay, una nota y "Tus comercios" con fichas.
/// Hasta escribir se ven las más usadas; al escribir, las que contienen el texto (sin acentos ni mayúsculas). Tocar una ficha
/// pone su nombre y propone su categoría.
struct MerchantEditor: View {
    @Binding var name: String
    let original: String
    var raw: String?
    var note: String? = "Se cambia en todos los pagos de este comercio."
    let merchants: [MerchantChoice]
    let onPick: (MerchantChoice) -> Void
    let onDone: () -> Void
    @FocusState private var focused: Bool

    private var chips: [MerchantChoice] {
        let q = fold(name.trimmingCharacters(in: .whitespaces))
        if name == original || q.isEmpty { return Array(merchants.prefix(12)) }
        return Array(merchants.filter { fold($0.name).contains(q) }.prefix(12))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                TextField("", text: $name, prompt: Text("Nombre del comercio").foregroundColor(Theme.faint))
                    .font(.dipper(17, .semibold)).foregroundStyle(Theme.ink).focused($focused)
                Button("Listo") { onDone() }.font(DipperFont.title(15)).foregroundStyle(Theme.ink)
            }
            .padding(.horizontal, 16).frame(height: 50)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).strokeBorder(Theme.ink, lineWidth: 2))
            if let raw { Text("Apple Pay: \(raw)").font(.dipper(12, .semibold)).foregroundStyle(Theme.faint).padding(.top, 8) }
            if let note { Text(note).font(DipperFont.text(13)).foregroundStyle(Theme.muted).padding(.top, 4) }
            if !chips.isEmpty {
                SectionLabel("Tus comercios").padding(.top, 14)
                FlowLayout(spacing: 8) {
                    ForEach(chips, id: \.name) { m in
                        Button { name = m.name; onPick(m) } label: {
                            Text(m.name).font(DipperFont.label(14)).foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 38)
                                .background(name == m.name ? Theme.lima : Theme.surface, in: Capsule())
                                .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                        }.buttonStyle(PressStyle())
                    }
                }
                .padding(.top, 8)
            }
        }
        .onAppear { focused = true }
    }
}
