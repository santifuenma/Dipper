import SwiftUI
import DipperKit

/// Teclado para escribir y hacer cuentas (`keypad({ ops: true })`, `.cuentas`): 4×4 teclas redondas con los signos a la derecha.
/// Al pulsarla, la tecla se rellena de tinta.
struct SumKeypad: View {
    @Binding var input: AmountInput
    /// Tope del diámetro, para pantallas con menos sitio.
    var maxKey: CGFloat = 76
    private static let keys: [[AmountInput.Key]] = [
        [.digit(1), .digit(2), .digit(3), .sign("÷")], [.digit(4), .digit(5), .digit(6), .sign("×")],
        [.digit(7), .digit(8), .digit(9), .sign("−")], [.comma, .digit(0), .delete, .sign("+")],
    ]
    static var gap: CGFloat { min(12, Pantalla.dvh(1.2)) }

    var body: some View {
        let d = min(maxKey, 76, Pantalla.dvh(9.6), Pantalla.ancho * 0.2)
        VStack(spacing: Self.gap) {
            ForEach(Self.keys, id: \.self) { row in
                HStack(spacing: 0) {
                    ForEach(row, id: \.self) { key in
                        Button { input.press(key) } label: { KeyLabel(key: key, size: 28) }
                            .buttonStyle(RoundKeyStyle(size: d, sign: key.isSign)).accessibilityLabel(key.spoken)
                        if key != row.last { Spacer(minLength: 0) }
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }
}

private struct RoundKeyStyle: ButtonStyle {
    let size: CGFloat
    let sign: Bool
    func makeBody(configuration: Configuration) -> some View {
        let down = configuration.isPressed
        configuration.label
            .foregroundStyle(down ? Theme.onInk : Theme.ink).frame(width: size, height: size)
            .background(down ? Theme.ink : sign ? Theme.signKey : Theme.surface, in: Circle())
            .overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
            .scaleEffect(down ? 0.96 : 1)
            .animation(down ? .easeOut(duration: 0.08) : .spring(response: 0.4, dampingFraction: 0.55), value: down)
            .sensoryFeedback(.impact(weight: .light, intensity: 0.6), trigger: down) { _, pressed in pressed }
    }
}

private struct KeyLabel: View {
    let key: AmountInput.Key
    let size: CGFloat
    var body: some View {
        switch key {
        case .digit(let d): Text("\(d)").font(.dipper(size, .bold))
        case .comma: Text(",").font(.dipper(size, .bold))
        case .delete: IconView(.keyDelete)
        case .sign("÷"): IconView(.divide)
        case .sign("×"): IconView(.times)
        case .sign("−"): IconView(.minus)
        case .sign: IconView(.plus)
        }
    }
}

private extension AmountInput.Key {
    var isSign: Bool { if case .sign = self { true } else { false } }
    var spoken: String {
        switch self {
        case .digit(let d): "\(d)"
        case .comma: "Coma decimal"
        case .delete: "Borrar"
        case .sign("÷"): "Entre"
        case .sign("×"): "Por"
        case .sign("−"): "Menos"
        case .sign: "Más"
        }
    }
}

/// Teclado de 3×4 sin decimales ni signos (Presupuesto): 248 de alto, teclas de radio 16.
struct PlainKeypad: View {
    @Binding var input: AmountInput
    private static let keys: [[AmountInput.Key?]] = [[.digit(1), .digit(2), .digit(3)], [.digit(4), .digit(5), .digit(6)], [.digit(7), .digit(8), .digit(9)], [nil, .digit(0), .delete]]
    var body: some View {
        VStack(spacing: 8) {
            ForEach(Self.keys, id: \.self) { row in
                HStack(spacing: 8) {
                    ForEach(row, id: \.self) { key in
                        if let key {
                            Button { input.press(key) } label: {
                                KeyLabel(key: key, size: 22).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, maxHeight: .infinity)
                                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small))
                                    .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                            }
                            .buttonStyle(PressStyle()).accessibilityLabel(key.spoken)
                        } else { Color.clear }
                    }
                }
            }
        }
        .frame(height: 248)
    }
}

/// Importe grande con cursor (`bigAmount()`): etiqueta, cifra y €. `ghost` = en gris, lo que hay ahora y aún no se ha cambiado.
struct BigAmount: View {
    let label: String
    let value: String
    var ghost = false
    /// La hoja del importe reserva el sitio de la cuenta aunque no haya ninguna.
    var labelHeight: CGFloat?
    var body: some View {
        let size = value.count > 8 ? min(54, Pantalla.dvh(6.5)) : min(72, Pantalla.dvh(8.6))
        let caret = min(60, Pantalla.dvh(7))
        VStack(alignment: .leading, spacing: 0) {
            Text(label.isEmpty ? " " : label).font(DipperFont.body(14)).foregroundStyle(Theme.muted).lineLimit(1).frame(height: labelHeight)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(value).font(.dipper(size, .heavy)).tracking(-3).foregroundStyle(ghost ? Theme.lineDash : Theme.ink).lineLimit(1).fixedSize()
                    .contentTransition(.numericText()).animation(.snappy(duration: 0.25), value: value)
                BlinkingCaret(height: caret).padding(.leading, 4)
                    .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + size * 0.35 }   // centrado con las cifras
                Text("€").font(.dipper(34, .bold)).foregroundStyle(Theme.ink)
            }
            .frame(height: size)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore).accessibilityLabel("\(value) euros")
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
                .foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 44)
                .background(selected ? Theme.lima : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(selected ? Theme.ink : Theme.line, lineWidth: Theme.lineWidth))
                .papel(selected)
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

/// Hoja "¿Cuánto ha sido?" (`amountSheet()`): el importe de un pago, con cuentas. Lo que hay sale en gris y la primera cifra lo sustituye.
struct AmountSheet: View {
    let now: Int
    let close: () -> Void
    let onDone: (Int) -> Void
    @State private var input = AmountInput(text: AppEnvironment.devAmount)
    private static let max = 100_000_000   // el tope del servidor

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SheetTitle("¿Cuánto ha sido?")
            BigAmount(label: input.sum, value: input.text.isEmpty ? AmountInput(text: AmountInput.typed(cents: now)).display : input.display, ghost: input.text.isEmpty, labelHeight: 20)
                .padding(.top, 8)
            SumKeypad(input: $input).padding(.top, 10)
            Button("Listo") { onDone(input.cents); close() }.buttonStyle(WideButtonStyle(.lima))
                .disabled(!(1...Self.max).contains(input.cents)).padding(.top, 14)
        }
    }
}

/// Hoja con el teclado sin decimales para un importe al mes (`askAmount()`): título (con el icono de la categoría si es una), lo que hay
/// ahora en gris y **Listo**. Lo escrito sustituye al importe; sin escribir nada no cambia.
struct AskAmountSheet: View {
    let title: String
    var icon: DipperKit.Category?
    let now: Int
    let close: () -> Void
    let onDone: (Int) -> Void
    @State private var input = AmountInput(allowsDecimals: false)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                if let icon { CategoryCircle(icon, size: 40) }
                Text(title).font(DipperFont.title(22)).tracking(-0.4).foregroundStyle(Theme.ink).lineLimit(1)
            }
            BigAmount(label: "al mes", value: input.text.isEmpty ? Format.thousands(Int((Double(now) / 100).rounded())) : input.display, ghost: input.text.isEmpty).padding(.top, 14)
            PlainKeypad(input: $input).padding(.top, 14)
            Button("Listo") { if !input.text.isEmpty { onDone(input.cents) }; close() }.buttonStyle(WideButtonStyle(.lima)).padding(.top, 16)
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

/// Elegido en un selector de icono o color (`.pick`): anillo de 2 del fondo y otro de 2 en tinta.
extension View {
    func swatchSelected(_ on: Bool) -> some View {
        self.overlay { if on {
            ZStack {
                Circle().inset(by: -1).stroke(Theme.bg, lineWidth: 2)
                Circle().inset(by: -3).stroke(Theme.ink, lineWidth: 2)
            }
        } }
        .animation(.easeOut(duration: 0.2), value: on)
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
                                .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel(name == m.name)
                        }.buttonStyle(PressStyle())
                    }
                }
                .padding(.top, 8)
            }
        }
        .onAppear { focused = true }
    }
}
