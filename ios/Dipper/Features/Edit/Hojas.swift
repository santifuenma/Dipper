import SwiftUI
import DipperKit

// Hojas y piezas que comparten Nuevo gasto, Pago y Por revisar (public/js/components.js).

/// Importe en grande con el € pequeño, más pequeño cuanto más largo (`drawEuros()`, `.euros`).
struct Euros: View {
    let cents: Int
    var base: CGFloat = min(74, Pantalla.dvh(10), Pantalla.ancho * 0.184)
    var zero = "—"
    var body: some View {
        let amount = cents == 0 ? zero : String(Format.euros(cents).dropLast(2))
        let size = base * (amount.count <= 6 ? 1 : amount.count <= 7 ? 0.88 : amount.count <= 9 ? 0.7 : 0.56)
        HStack(alignment: .firstTextBaseline, spacing: size * 0.1) {
            Text(amount).font(.dipper(size, .heavy)).tracking(-size * 0.045)
            Text("€").font(.dipper(size * 0.5, .bold))
        }
        .foregroundStyle(Theme.ink).lineLimit(1).fixedSize().frame(height: size).accessibilityElement(children: .combine)
    }
}

/// Entra desde un lado al aparecer; con "Reducir movimiento", sin más.
private struct Entra: ViewModifier {
    let x: CGFloat, opacity: Double, duration: Double, delay: Double
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        let on = shown || reduce || x == 0
        content.geometryGroup().opacity(on ? 1 : opacity).offset(x: on ? 0 : x)
            .onAppear { withAnimation(.timingCurve(0.2, 0.9, 0.3, 1, duration: duration).delay(delay)) { shown = true } }
    }
}
extension View {
    func entra(x: CGFloat, opacity: Double = 0, duration: Double = 0.38, delay: Double = 0) -> some View {
        modifier(Entra(x: x, opacity: opacity, duration: duration, delay: delay))
    }
    /// La elegida en una rejilla: anillo de tinta de 2,5 separado 2 (`[aria-pressed="true"]`).
    func marcada(_ on: Bool, radius: CGFloat = 20) -> some View {
        overlay { if on { RoundedRectangle(cornerRadius: radius + 4.5).strokeBorder(Theme.ink, lineWidth: 2.5).padding(-4.5).allowsHitTesting(false) } }
    }
}

/// Lo que se desplaza solo si no cabe en `most`.
struct HastaAlto<Content: View>: View {
    let height: CGFloat, most: CGFloat
    @ViewBuilder let content: Content
    var body: some View {
        if height > most { ScrollView { content }.scrollIndicators(.hidden).frame(height: most) } else { content }
    }
}

/// El selector de fecha del sistema, invisible, encima de una fila o un botón: se abre al tocarlo.
struct FechaInvisible: View {
    @Binding var ms: Double
    let label: String
    var body: some View {
        // El servidor acepta los últimos 13 meses y el próximo año.
        let now = Date(), range = now.addingTimeInterval(-390 * 86400)...now.addingTimeInterval(360 * 86400)
        GeometryReader { geo in
            DatePicker("", selection: Binding(get: { Date(timeIntervalSince1970: ms / 1000) }, set: { ms = ($0.timeIntervalSince1970 * 1000).rounded() }), in: range, displayedComponents: .date)
                .labelsHidden().datePickerStyle(.compact)
                .environment(\.timeZone, Format.tz).environment(\.locale, Locale(identifier: "es_ES"))
                .fixedSize().scaleEffect(x: geo.size.width / 125, y: geo.size.height / 35)
                .position(x: geo.size.width / 2, y: geo.size.height / 2)
                .opacity(0.02)
        }
        .accessibilityLabel(label)
    }
}

// MARK: - Importe y compartido

/// Hoja "¿Cuánto ha sido?" (`amountSheet()`): el importe de un pago, con cuentas. Lo que hay sale en gris y la primera cifra lo sustituye.
/// `raw`: cómo llegó, si no se pudo leer o venía en otra moneda. Devuelve los céntimos, sin signo.
struct AmountSheet: View {
    let now: Int
    var raw: String?
    let onDone: (Int) -> Void
    @State private var input = AmountInput(text: AppEnvironment.devAmount)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SheetTitle("¿Cuánto ha sido?", text: raw.map { "Llegó como \($0)." } ?? "")
            BigAmount(label: input.sum, value: input.text.isEmpty ? AmountInput(text: AmountInput.typed(cents: now)).display : input.display, ghost: input.text.isEmpty, labelHeight: 20)
                .padding(.top, 8)
            SumKeypad(input: $input).padding(.top, 10)
            Button("Listo") { onDone(input.cents) }.buttonStyle(WideButtonStyle(.lima))
                .disabled(!(1...ExpenseAmount.max).contains(input.cents)).padding(.top, 14)
        }
    }
}

/// Línea partida en dos: en tinta lo que pagas tú y a rayas lo que te devuelven (`shareBar()`).
struct ShareBar: View {
    let paid: Int
    let shared: Int
    var body: some View {
        let back = paid > 0 ? min(1, CGFloat(shared) / CGFloat(paid)) : 0
        GeometryReader { geo in
            let free = geo.size.width - (back > 0 ? 3 : 0)
            HStack(spacing: 3) {
                RoundedRectangle(cornerRadius: 4).fill(Theme.ink).frame(width: max(0, free * (1 - back)))
                if back > 0 {
                    Rayas().stroke(Theme.track, lineWidth: 3).clipShape(RoundedRectangle(cornerRadius: 4))
                        .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                }
            }
            .animation(.timingCurve(0.3, 1.3, 0.5, 1, duration: 0.5), value: back)
        }
        .frame(height: 12).accessibilityHidden(true)
    }
}

private struct Rayas: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path(), x = -r.height
        while x < r.width + r.height {
            p.move(to: CGPoint(x: x, y: r.height)); p.addLine(to: CGPoint(x: x + r.height * 0.47, y: 0))
            x += 7.7
        }
        return p
    }
}

/// Hoja "¿Cuánto te devuelven?" (`sharedSheet()`): una resta de arriba abajo. Devuelve lo que te devuelven y entre cuántos se ha
/// repartido (nil si se ha escrito). 0 = ya no es compartido.
struct SharedSheet: View {
    let paid: Int
    let was: Int
    let onDone: (Int, Int?) -> Void
    @State private var input: AmountInput
    @State private var parts: Int?

    init(paid: Int, shared: Int, parts: Int?, onDone: @escaping (Int, Int?) -> Void) {
        self.paid = paid; was = shared; self.onDone = onDone
        _input = State(initialValue: AmountInput(text: shared > 0 ? AmountInput.typed(cents: shared) : ""))
        _parts = State(initialValue: parts)
    }

    var body: some View {
        let cents = max(0, input.cents), over = cents >= paid
        VStack(alignment: .leading, spacing: 0) {
            SheetTitle("¿Cuánto te devuelven?")
            HStack { Text("Pagaste").font(DipperFont.body(15)); Spacer(); Text(Format.euros(paid)).font(DipperFont.label(15)) }
                .foregroundStyle(Theme.muted).padding(.horizontal, 16).frame(height: 28).padding(.top, min(16, Pantalla.dvh(1.8)))
            back.padding(.top, 6)
            HStack(spacing: 8) { ForEach([2, 3, 4], id: \.self) { option($0) } }.padding(.top, 8)
            ShareBar(paid: paid, shared: cents).padding(.top, min(18, Pantalla.dvh(2)))
            HStack {
                Text("Al final pagas").font(DipperFont.title(18))
                Spacer()
                Text(over ? "—" : Format.euros(paid - cents)).font(.dipper(40, .heavy)).tracking(-1.6).lineLimit(1).minimumScaleFactor(0.6)
            }
            .foregroundStyle(Theme.ink).padding(.horizontal, 16).frame(height: 52).padding(.top, 4)
            SumKeypad(input: Binding(get: { input }, set: { input = $0; parts = nil }), maxKey: min(66, Pantalla.dvh(7.3))).padding(.top, min(12, Pantalla.dvh(1.2)))
            Button(over ? "Tiene que ser menos de \(Format.euros(paid))" : "Listo") { onDone(cents, parts) }
                .buttonStyle(WideButtonStyle(.lima)).disabled(cents == 0 || over).padding(.top, min(12, Pantalla.dvh(1.2)))
            if was > 0 { LinkU("No fue compartido", size: 15) { onDone(0, nil) }.frame(maxWidth: .infinity).padding(.top, 12) }
        }
    }

    private var back: some View {
        let text = input.text.isEmpty ? "0" : input.isSum ? input.sum : input.display, color = input.text.isEmpty ? Theme.lineDash : Theme.ink
        return HStack(spacing: 12) {
            Text("Te devuelven").font(DipperFont.label(16)).foregroundStyle(Theme.ink)
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                Text("−").foregroundStyle(color)
                Text(text).font(.dipper(text.count > 8 ? 20 : 26, .heavy)).foregroundStyle(color)
                BlinkingCaret(height: 26)
                Text("€").font(DipperFont.label(18)).foregroundStyle(Theme.ink)
            }
            .font(.dipper(26, .heavy)).tracking(-0.5).lineLimit(1).minimumScaleFactor(0.6)
        }
        .padding(.horizontal, 16).frame(height: 56)
        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
    }

    private func option(_ n: Int) -> some View {
        let on = parts == n
        return Button {
            input = AmountInput(text: AmountInput.typed(cents: Reparto.back(paid, parts: n)))
            parts = n
        } label: {
            Text(n == 2 ? "A medias" : "Entre \(n)").font(DipperFont.label(14)).foregroundStyle(Theme.ink).lineLimit(1)
                .frame(maxWidth: .infinity).frame(height: 44)
                .background(on ? Color(hex: 0xA9D8FF) : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(on ? Theme.ink : Theme.line, lineWidth: Theme.lineWidth)).papel(on)
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Tarjeta

/// Hoja para elegir con qué se ha pagado (`cardSheet()`): tus tarjetas de dos en dos y Efectivo (nil). `first`: la que va primero.
struct CardSheet: View {
    var title = "¿Con qué has pagado?"
    let cards: [Card]
    let selected: Int?
    var first: Int??
    var cash = true
    let onPick: (Int?) -> Void

    private struct Option: Identifiable { let id: Int?, name: String, detail: String, color: String? }
    private var options: [Option] {
        var out = cards.map { Option(id: $0.id, name: $0.name, detail: "···· \($0.last4 ?? "")", color: $0.color) }
        if cash { out.append(Option(id: nil, name: "Efectivo", detail: "Otros", color: nil)) }
        if let first, let i = out.firstIndex(where: { $0.id == first }) { out.insert(out.remove(at: i), at: 0) }
        return out
    }

    var body: some View {
        let options = options
        VStack(alignment: .leading, spacing: 6) {
            SheetTitle(title)
            HastaAlto(height: CGFloat((options.count + 1) / 2) * 68, most: Pantalla.dvh(46)) {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                    ForEach(options) { o in
                        CardChoice(name: o.name, detail: o.detail, color: o.color, selected: o.id == selected, wide: true) { onPick(o.id) }
                    }
                }
                .padding(6)
            }
            .padding(.horizontal, -6)
        }
    }
}

// MARK: - Categoría

/// Recuadro para elegir categoría (`.tejas`): icono en su color y nombre; la elegida, pintada.
struct Teja: View {
    let category: DipperKit.Category
    let selected: Bool
    var fill = Theme.bg
    var height: CGFloat = 58
    /// La que se propone sola.
    var habitual = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 9) {
                CategoryCircle(category, size: 34)
                Text(category.name).font(DipperFont.label(category.hasLongWord ? 13 : 15.5)).tracking(-0.2).lineLimit(2).minimumScaleFactor(0.85).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .foregroundStyle(Theme.ink).padding(.horizontal, 10).frame(height: height)
            .background(selected ? Color.tinte(category.color) : fill, in: RoundedRectangle(cornerRadius: 20))
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
            .marcada(selected)
            .overlay(alignment: .topTrailing) {
                if habitual {
                    Text("Lo habitual").font(DipperFont.title(12)).foregroundStyle(Theme.onInk).padding(.horizontal, 9).padding(.vertical, 3)
                        .background(Theme.ink, in: Capsule()).offset(x: -10, y: -11)
                }
            }
        }
        .buttonStyle(PressStyle()).sensoryFeedback(.selection, trigger: selected).accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// "Nueva", al final de las categorías.
struct TejaNueva: View {
    var height: CGFloat = 58
    var tall = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            (tall ? AnyLayout(VStackLayout(spacing: 2)) : AnyLayout(HStackLayout(spacing: 9))) {
                IconView(.plus, size: tall ? 22 : 20)
                Text("Nueva").font(DipperFont.label(tall ? 15 : 15.5))
            }
            .foregroundStyle(Theme.ink).frame(maxWidth: .infinity).frame(height: height).contentShape(Rectangle())
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
        }
        .buttonStyle(PressStyle()).accessibilityLabel("Nueva categoría")
    }
}

extension GridItem {
    /// Dos columnas iguales.
    static func dos(_ gap: CGFloat) -> [GridItem] { [GridItem(.flexible(), spacing: gap), GridItem(.flexible(), spacing: gap)] }
}

/// Las categorías en una hoja (`categorySheet()`).
struct CategorySheet: View {
    let categories: [DipperKit.Category]
    let selected: Int?
    let month: String
    let onPick: (Int) -> Void
    let onNew: () -> Void
    var body: some View {
        let list = categories.filter { $0.id == selected || $0.inMonth(month) }
        let rows = CGFloat((list.count + 2) / 2)
        VStack(alignment: .leading, spacing: 12) {
            SheetTitle("¿De qué categoría es?")
            HastaAlto(height: rows * 67 - 9 + 12, most: Pantalla.dvh(58)) {
                LazyVGrid(columns: GridItem.dos(9), spacing: 9) {
                    ForEach(list) { c in Teja(category: c, selected: c.id == selected) { onPick(c.id) } }
                    TejaNueva(action: onNew)
                }
                .padding(6)
            }
            .padding(.horizontal, -6)
        }
    }
}

/// Hoja "Nueva categoría" para crearla sin salir de la pantalla (`newCategorySheet()`).
struct NewCategorySheet: View {
    let onCreated: (DipperKit.Category) -> Void
    @Environment(DataStore.self) private var data
    @State private var name = ""
    @State private var icon = Choices.allIcons[6]
    @State private var color = Choices.categoryColors[0]
    @State private var busy = false
    @State private var error = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            SheetTitle("Nueva categoría")
            CampoHoja(text: $name, placeholder: "Nombre", max: 24, onSubmit: {})
            ScrollView(.horizontal) {
                HStack(spacing: 10) {
                    ForEach(Choices.allIcons, id: \.self) { k in
                        Button { icon = k } label: {
                            IconView(category: k).foregroundStyle(Theme.ink).frame(width: 44, height: 44)
                                .background(icon == k ? Color.tinte(color) : Theme.surface, in: Circle())
                                .overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).swatchSelected(icon == k, under: Theme.surface)
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel("Icono \(k)").accessibilityAddTraits(icon == k ? .isSelected : [])
                    }
                }
                .padding(.vertical, 6)
            }
            .scrollIndicators(.hidden).contentMargins(.horizontal, 22, for: .scrollContent).padding(.horizontal, -22).padding(.vertical, -4)
            HStack(spacing: 0) {
                ForEach(Choices.categoryColors, id: \.self) { c in
                    Button { color = c } label: {
                        Circle().fill(Color.tinte(c)).frame(width: 44, height: 44).overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                            .swatchSelected(color == c, under: Theme.surface)
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel("Color \(c)").accessibilityAddTraits(color == c ? .isSelected : [])
                    if c != Choices.categoryColors.last { Spacer(minLength: 0) }
                }
            }
            .padding(4)
            if !error.isEmpty { ErrorText(error) }
            Button("Crear categoría") { Task { await create() } }.buttonStyle(WideButtonStyle(.lima, busy: busy))
                .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
        }
    }

    private func create() async {
        guard !busy else { return }
        busy = true; defer { busy = false }
        do { onCreated(try await data.saveCategory(id: nil, name: name.trimmingCharacters(in: .whitespaces), icon: icon, color: color)) }
        catch { self.error = error.localizedDescription }
    }
}

// MARK: - Textos

/// Campo de una hoja (`.input`): 48 de alto, radio 16.
struct CampoHoja: View {
    @Binding var text: String
    let placeholder: String
    let max: Int
    var starts = false
    let onSubmit: () -> Void
    @FocusState private var focused: Bool
    var body: some View {
        TextField("", text: $text, prompt: Text(placeholder).foregroundColor(Theme.faint))
            .font(DipperFont.body(17)).foregroundStyle(Theme.ink).focused($focused).submitLabel(.done).onSubmit(onSubmit)
            .onChange(of: text) { if text.count > max { text = String(text.prefix(max)) } }
            .padding(.horizontal, 16).frame(height: 48)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.ink, lineWidth: 2).opacity(focused ? 1 : 0))
            .accessibilityLabel(placeholder)
            .onAppear { if starts { focused = true } }
    }
}

/// Sin espacios a los lados ni repetidos.
func limpio(_ s: String) -> String { s.split(whereSeparator: \.isWhitespace).joined(separator: " ") }

/// Hoja "Concepto" de un pago.
struct ConceptSheet: View {
    @State private var text: String
    let onDone: (String) -> Void
    init(_ text: String, onDone: @escaping (String) -> Void) { _text = State(initialValue: text); self.onDone = onDone }
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            SheetTitle("Concepto")
            CampoHoja(text: $text, placeholder: "Regalo de Marta, cena…", max: 80, starts: true) { onDone(limpio(text)) }
            Button("Listo") { onDone(limpio(text)) }.buttonStyle(WideButtonStyle(.lima))
        }
    }
}

/// Hoja "¿Dónde ha sido?" (`merchantEditor()`): el nombre, cómo llegó de Apple Pay y las fichas "Tus comercios". Hasta que se escribe se ven
/// los más usados; luego, los que coinciden. Devuelve el nombre y, si se ha tocado una ficha y no se ha cambiado, ese comercio.
struct MerchantSheet: View {
    var raw: String?
    var note: String?
    let merchants: [MerchantChoice]
    let categories: [DipperKit.Category]
    let onDone: (String, MerchantChoice?) -> Void
    @State private var name: String
    @State private var typed = false
    @State private var picked: MerchantChoice?
    @FocusState private var focused: Bool

    init(_ name: String, raw: String? = nil, note: String? = nil, merchants: [MerchantChoice], categories: [DipperKit.Category], onDone: @escaping (String, MerchantChoice?) -> Void) {
        _name = State(initialValue: name); self.raw = raw; self.note = note; self.merchants = merchants; self.categories = categories; self.onDone = onDone
    }

    private var chips: [MerchantChoice] {
        Array((typed && !limpio(name).isEmpty ? merchants.matching(name) : merchants).prefix(6))
    }
    private func done() { let n = limpio(name); onDone(n, picked?.name == n ? picked : nil) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SheetTitle("¿Dónde ha sido?")
            HStack(spacing: 8) {
                TextField("", text: Binding(get: { name }, set: { if $0 != name { name = String($0.prefix(60)); typed = true } }), prompt: Text("Nombre del comercio").foregroundColor(Theme.faint))
                    .font(DipperFont.body(17)).foregroundStyle(Theme.ink).focused($focused).submitLabel(.done).onSubmit(done)
                    .textInputAutocapitalization(.words).autocorrectionDisabled()
                Button(action: done) { Text("Listo").font(DipperFont.label(14)).underline().foregroundStyle(Theme.ink).padding(.horizontal, 12).frame(height: 44).contentShape(Rectangle()) }
                    .buttonStyle(PressStyle())
            }
            .padding(.leading, 16).padding(.trailing, 4).frame(height: 50)
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(focused ? Theme.ink : Theme.line, lineWidth: focused ? 2 : Theme.lineWidth)).padding(.top, 16)
            if let raw { Text("Apple Pay: \(raw)").font(DipperFont.body(12)).foregroundStyle(Theme.faint).padding(.top, 2) }
            if let note { Text(note).font(DipperFont.body(12)).foregroundStyle(Theme.muted).padding(.top, 4) }
            if !chips.isEmpty {
                SectionLabel("Tus comercios").padding(.top, 12)
                FlowLayout(spacing: 8) { ForEach(chips, id: \.name) { chip($0) } }.padding(.top, 8)
            }
        }
        // Con el texto seleccionado, para escribir encima.
        .onReceive(NotificationCenter.default.publisher(for: UITextField.textDidBeginEditingNotification)) { ($0.object as? UITextField)?.selectAll(nil) }
        .onAppear { focused = true }
    }

    private func chip(_ m: MerchantChoice) -> some View {
        let color = categories.first { $0.id == m.categoryId }?.color, on = [MerchantChoice].same(m.name, name)
        return Button { name = m.name; picked = m } label: {
            HStack(spacing: 6) {
                Circle().fill(on ? Theme.ink : color.map { Color(hexString: $0) } ?? Theme.surface).frame(width: 8, height: 8)
                    .overlay { if !on { Circle().strokeBorder(Theme.line, lineWidth: 1) } }
                Text(m.name).font(DipperFont.label(14)).lineLimit(1)
            }
            .foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 44)
            .background(on ? color.map { Color(hexString: $0) } ?? Theme.surface : Theme.surface, in: Capsule())
            .overlay(Capsule().strokeBorder(on ? Theme.ink : Theme.line, lineWidth: Theme.lineWidth)).papel(on && color != nil)
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Cuándo y hasta cuándo

/// El día de un gasto nuevo.
struct Cuando: Equatable {
    enum Dia { case hoy, ayer, otra }
    var day = Dia.hoy
    var other: Double?
    var ms: Double {
        let now = (Date().timeIntervalSince1970 * 1000).rounded()
        switch day { case .hoy: return now; case .ayer: return now - 86_400_000; case .otra: return other ?? now }
    }
}

/// Hoja "¿Cuándo?" de Nuevo gasto.
struct DateSheet: View {
    @Binding var when: Cuando
    let close: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SheetTitle("¿Cuándo?").padding(.bottom, 6)
            option("Hoy", .hoy)
            option("Ayer", .ayer)
            Button {} label: {
                HStack(spacing: 8) {
                    IconView(.calendar)
                    Text(when.day == .otra && when.other != nil ? Format.dayTitle(when.ms) : "Otra fecha")
                }
            }
            .buttonStyle(WideButtonStyle(when.day == .otra ? .dark : .white))
            .overlay { FechaInvisible(ms: Binding(get: { when.ms }, set: { when = Cuando(day: .otra, other: Format.noon($0)) }), label: "Otra fecha") }
            if when.day == .otra { Button("Listo", action: close).buttonStyle(WideButtonStyle(.lima)) }
        }
    }
    private func option(_ title: String, _ day: Cuando.Dia) -> some View {
        Button(title) { when.day = day; close() }.buttonStyle(WideButtonStyle(when.day == day ? .dark : .white))
            .accessibilityAddTraits(when.day == day ? .isSelected : [])
    }
}

/// Hoja "¿Hasta cuándo?" de un gasto de cada mes (`limitSheet()`). Devuelve los meses, o nil si no tiene límite.
struct LimitSheet: View {
    let day: Int
    let from: String
    let onDone: (Int?) -> Void
    /// Deja de repetirlo; solo si ya se repetía.
    var onOff: (() -> Void)?
    @State private var n: Int
    private static let most = 60

    init(day: Int, from: String, months: Int?, onDone: @escaping (Int?) -> Void, onOff: (() -> Void)?) {
        self.day = day; self.from = from; self.onDone = onDone; self.onOff = onOff
        _n = State(initialValue: max(2, min(Self.most, months ?? 3)))
    }

    var body: some View {
        let last = Format.shiftMonth(from, by: n - 1), thisYear = Format.monthKey(Date().timeIntervalSince1970 * 1000).prefix(4)
        VStack(spacing: 0) {
            SheetTitle("¿Hasta cuándo?", text: "Elige cuántos meses se cobra. Después, Dipper deja de apuntarlo.")
            HStack(spacing: 8) {
                step(.minus, -1, "Un mes menos").disabled(n <= 2).opacity(n <= 2 ? 0.35 : 1)
                Spacer(minLength: 0)
                Text("\(n) meses").font(.dipper(min(42, Pantalla.ancho * 0.105), .heavy)).tracking(-1.8).foregroundStyle(Theme.ink).lineLimit(1)
                Spacer(minLength: 0)
                step(.plus, 1, "Un mes más").disabled(n >= Self.most).opacity(n >= Self.most ? 0.35 : 1)
            }
            .padding(.top, 20).padding(.bottom, 10)
            VStack(spacing: 2) {
                Text("Último cobro").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                Text(Format.dayOfMonth(day, last) + (last.prefix(4) == thisYear ? "" : " de \(last.prefix(4))")).font(DipperFont.label(15)).foregroundStyle(Theme.ink)
            }
            .padding(.bottom, 18)
            Button("Durante \(n) meses") { onDone(n) }.buttonStyle(WideButtonStyle(.lima))
            Button("Sin límite") { onDone(nil) }.buttonStyle(WideButtonStyle(.white)).padding(.top, 8)
            if let onOff { LinkU("No repetir", size: 15, action: onOff).padding(.top, 16) }
        }
    }

    private func step(_ icon: Icon, _ d: Int, _ label: String) -> some View {
        Button { n += d } label: {
            IconView(icon, size: 24).foregroundStyle(Theme.ink).frame(width: 58, height: 58)
                .background(Theme.surface, in: Circle()).overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }
}

/// Las hojas de una pantalla de estas tres; cada una abre las suyas.
enum Hoja: Identifiable {
    case when, card, limit(wasOn: Bool), shared, category, newCategory, amount, name, concept
    var id: String {
        switch self {
        case .when: "when"; case .card: "card"; case .limit: "limit"; case .shared: "shared"; case .category: "category"
        case .newCategory: "newCategory"; case .amount: "amount"; case .name: "name"; case .concept: "concept"
        }
    }
    /// Las que se abren con el teclado del iPhone.
    var writes: Bool { switch self { case .name, .concept: true; default: false } }
}
