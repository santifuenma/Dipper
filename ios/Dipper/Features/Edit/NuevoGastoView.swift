import SwiftUI
import DipperKit

/// Nuevo gasto, en dos pasos (public/js/views/nuevo-gasto.js): el importe, con cuentas, y el concepto con la categoría. Con las dos cosas
/// aparece el botón de guardar. Con `waiting` corrige uno apuntado sin conexión que aún no se ha enviado.
struct NuevoGastoView: View {
    var waiting: String?
    @Environment(DataStore.self) private var data
    @Environment(ExpenseQueue.self) private var queue
    @Environment(\.dismiss) private var dismiss

    @State private var olas = Olas()
    @State private var step = 1
    @State private var moved = false
    @State private var amount = ExpenseAmount(text: AppEnvironment.devAmount)
    @State private var when = Cuando()
    @State private var repeats = false
    @State private var months: Int?
    @State private var card: Int?
    @State private var category: Int?
    /// La categoría la ha elegido la persona: ya no se propone otra por el lugar.
    @State private var picked = false
    @State private var concept = ""
    @State private var merchant = ""
    @State private var hasPlace = false

    @State private var categories: [DipperKit.Category] = []
    @State private var cards: [Card] = []
    @State private var merchants: [MerchantChoice] = []
    @State private var firstCard: Int??
    @State private var month: MonthResponse?
    @State private var clientKey = UUID().uuidString   // la misma mientras se reintenta: no se apunta dos veces
    @State private var loaded = false
    @State private var saving = false
    @State private var error = ""
    @State private var sheet: Hoja?
    @State private var sure = false
    @State private var done: Guardado?
    @FocusState private var field: Campo?

    private enum Campo { case concept, merchant }
    private var monthKey: String { Format.monthKey(when.ms) }
    private var shownCategories: [DipperKit.Category] { categories.filter { $0.inMonth(monthKey) } }
    private var conceptText: String { limpio(concept) }
    private var ready: Bool { category != nil && !conceptText.isEmpty }
    private static let gap = min(12, Pantalla.dvh(1.5))

    var body: some View {
        ZStack {
            Screen {
                if step == 1 { first.entra(x: moved ? -Pantalla.ancho * 0.4 : 0, opacity: 0.3) }
                else { second.entra(x: Pantalla.ancho, opacity: 1) }
            }
            .dipperSheet(item: $sheet) { hoja, close in content(hoja, close) }
            if let done {
                GuardadoView(saved: done, again: again, undo: { try await undo(done) }, home: { dismiss() })
                    .transition(.asymmetric(insertion: .identity, removal: .offset(y: -UIScreen.main.bounds.height - 40))).zIndex(1)
            }
            OlasView(olas: olas).zIndex(2)
        }
        .task { await load() }
        .task(id: monthKey) { await loadMonth() }
        .task(id: merchant) { await suggest() }
        .onChange(of: monthKey) { dropCategory() }
    }

    // MARK: Paso 1: el importe

    private var first: some View {
        VStack(spacing: Self.gap) {
            TopBar(waiting == nil ? "Nuevo gasto" : "Pendiente de enviar", closes: true, onBack: { dismiss() }) {
                if waiting != nil { RoundButton(.trash, dashed: true, danger: sure, action: discard).accessibilityLabel("Borrar gasto") }
            }
            if sure { Aviso("Toca otra vez la papelera para borrarlo.") }
            figure
            HStack(spacing: 6) {
                pill(.calendar, Format.dayShort(when.ms)) { sheet = .when }
                pill(cards.first { $0.id == card } == nil ? .cash : .card, cards.first { $0.id == card }?.name ?? "Efectivo") { sheet = .card }
                RoundedRectangle(cornerRadius: 1).fill(Theme.lineSoft).frame(width: 1.5, height: 32).padding(.horizontal, 3).accessibilityHidden(true)
                pill(.repeat, repeats ? months.map { "\($0) meses" } ?? "Cada mes" : "Cada mes", on: repeats, color: 0xCDB6FF, wide: true) {
                    let was = repeats
                    repeats = true
                    sheet = .limit(wasOn: was)
                }
                pill(.refund, "Devolución", on: amount.refund, color: 0x98EBC6, wide: true) { amount.refund.toggle() }
            }
            SumKeypad(input: $amount.input)
            if !error.isEmpty { ErrorText(error) }
            Button(amount.next) { go(2) }.buttonStyle(WideButtonStyle(.lima)).disabled(!amount.valid)
        }
        .frame(maxHeight: .infinity)
    }

    private var figure: some View {
        let size = amount.scale * min(108, Pantalla.dvh(13), Pantalla.ancho * 0.26)
        let canShare = amount.valid && !amount.refund, on = amount.shared > 0
        return VStack(spacing: 4) {
            Text(amount.input.sum.isEmpty ? " " : amount.input.sum).font(DipperFont.label(18)).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.6).frame(height: 24)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(amount.shown).font(.dipper(size, .heavy)).tracking(-size * 0.03).foregroundStyle(amount.input.text.isEmpty ? Theme.lineDash : Theme.ink)
                    .contentTransition(.numericText()).animation(.snappy(duration: 0.25), value: amount.shown)
                BlinkingCaret(height: size * 0.74).alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + size * 0.35 }
                Text("€").font(.dipper(size * 0.44, .bold)).foregroundStyle(Theme.ink)
            }
            .lineLimit(1).fixedSize().frame(height: size)
            .accessibilityElement(children: .ignore).accessibilityLabel("\(amount.shown) euros")
            Button { sheet = .shared } label: {
                HStack(spacing: 8) { IconView(.shared); Text(on ? "Al final pagas \(Format.euros(amount.cents))" : "Fue compartido").font(DipperFont.label(14)) }
                    .foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 44)
                    .background(on ? Color(hex: 0xA9D8FF) : .clear, in: Capsule()).contentShape(Capsule())
                    .overlay(Capsule().strokeBorder(on ? Theme.line : Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: on ? [] : [4, 4])))
                    .papel(on)
            }
            .buttonStyle(PressStyle()).padding(.top, min(10, Pantalla.dvh(1.2))).opacity(canShare ? 1 : 0).disabled(!canShare).accessibilityHidden(!canShare)
        }
        .frame(maxWidth: .infinity, minHeight: 84, maxHeight: .infinity)
    }

    /// Icono sobre el nombre, para que las cuatro quepan en una línea.
    private func pill(_ icon: Icon, _ text: String, on: Bool = false, color: UInt32 = 0, wide: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                IconView(icon, size: 20)
                Text(text).font(DipperFont.label(13)).tracking(-0.1).lineLimit(1).truncationMode(.tail).minimumScaleFactor(wide ? 0.85 : 1).frame(height: 16)
            }
            .foregroundStyle(Theme.ink).padding(.horizontal, 5).frame(minWidth: wide ? 80 : 58, maxWidth: .infinity).frame(height: 58)
            .background(on ? Color(hex: color) : Theme.surface, in: RoundedRectangle(cornerRadius: 20))
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(on ? Theme.ink : Theme.line, lineWidth: Theme.lineWidth)).papel(on)
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Paso 2: el concepto y la categoría

    private var second: some View {
        VStack(alignment: .leading, spacing: Self.gap) {
            TopBar("", onBack: { if !saving { go(1) } })
                .overlay { Text(Format.euros(amount.cents)).font(DipperFont.title(26)).tracking(-0.8).foregroundStyle(Theme.ink).allowsHitTesting(false) }
            fields.zIndex(3)
            Text(amount.refund ? "¿De qué categoría es?" : "¿En qué lo has gastado?").font(DipperFont.title(22)).tracking(-0.6).foregroundStyle(Theme.ink)
            tiles.allowsHitTesting(!saving)
            if !error.isEmpty { ErrorText(error) }
            if waiting != nil {
                Button(conceptText.isEmpty ? "Escribe el concepto" : "Guardar gasto") { Task { await save() } }.buttonStyle(WideButtonStyle(.lima, busy: saving)).disabled(!ready)
            } else if ready {
                Button("Guardar gasto") { Task { await save() } }.buttonStyle(WideButtonStyle(.lima, busy: saving)).plopIn()
            }
        }
        .frame(maxHeight: .infinity)
    }

    /// El concepto hace falta: el recuadro va resaltado mientras está vacío. El lugar ocupa sitio solo cuando se pide.
    private var fields: some View {
        HStack(spacing: 0) {
            HStack(spacing: 10) {
                IconView(.edit).foregroundStyle(Theme.muted)
                input("Concepto", $concept, .concept, DipperFont.label(17))
                if !hasPlace {
                    Button { hasPlace = true; field = .merchant } label: {
                        Text("+ Lugar").font(DipperFont.label(14)).foregroundStyle(Theme.muted).fixedSize().padding(.leading, 8).padding(.trailing, 16).frame(height: 46).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).padding(.trailing, -16).accessibilityLabel("Añadir el lugar")
                }
            }
            .padding(.horizontal, 16).frame(maxWidth: .infinity)
            if hasPlace {
                Theme.lineSoft.frame(width: Theme.lineWidth)
                HStack(spacing: 10) { IconView(.store).foregroundStyle(Theme.muted); input("Lugar", $merchant, .merchant, DipperFont.body(16)) }
                    .padding(.horizontal, 16).frame(width: (min(Pantalla.ancho, 480) - 40) / 2.35)
            }
        }
        .frame(height: 46).padding(Theme.lineWidth)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 24))
        .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(conceptText.isEmpty ? Theme.ink : Theme.line, lineWidth: conceptText.isEmpty ? 2.5 : Theme.lineWidth).allowsHitTesting(false))
        .overlay(alignment: .topTrailing) { if field == .merchant { matches } }
    }

    private func input(_ label: String, _ text: Binding<String>, _ id: Campo, _ font: Font) -> some View {
        TextField("", text: text, prompt: Text(label).foregroundColor(Theme.faint)).font(font).foregroundStyle(Theme.ink)
            .focused($field, equals: id).submitLabel(.done).accessibilityLabel(label)
            .onChange(of: text.wrappedValue) { _, t in if t.count > 80 { text.wrappedValue = String(t.prefix(80)) } }
    }

    /// Los comercios tuyos que coinciden con lo que se escribe.
    @ViewBuilder private var matches: some View {
        let list = Array(merchants.matching(merchant, exact: false).prefix(3))
        if !list.isEmpty {
            VStack(spacing: 0) {
                ForEach(Array(list.enumerated()), id: \.element.name) { i, m in
                    if i > 0 { Theme.lineSoft.frame(height: Theme.lineWidth) }
                    Button { merchant = m.name; field = nil; propose(m.categoryId) } label: {
                        HStack(spacing: 10) {
                            Circle().fill(categories.first { $0.id == m.categoryId }.map { Color(hexString: $0.color) } ?? .clear).frame(width: 10, height: 10)
                                .overlay(Circle().strokeBorder(Theme.line, lineWidth: 1))
                            Text(m.name).font(DipperFont.label(15)).foregroundStyle(Theme.ink).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .padding(.horizontal, 14).frame(height: 46).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .frame(width: 240).background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
            .shadow(color: Color(hex: 0x1B1B1F, opacity: 0.18), radius: 15, y: 14).offset(y: 50)
        }
    }

    /// Cada recuadro, como quedaría con este gasto dentro.
    private var tiles: some View {
        GeometryReader { geo in
            let list = shownCategories, rows = CGFloat(max(3, (list.count + 2) / 2)), gap: CGFloat = 10
            let height = max(92, (geo.size.height - 8 - gap * (rows - 1)) / rows)
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVGrid(columns: GridItem.dos(gap), spacing: gap) {
                        ForEach(list) { c in
                            ElegirTile(category: c, ending: month?.category(c.id)?.ending(adding: amount.cents), selected: c.id == category, height: height) { category = c.id; picked = true }
                                .id(c.id)
                        }
                        TejaNueva(height: height, tall: true) { field = nil; sheet = .newCategory }
                    }
                    .padding(.horizontal, 6).padding(.vertical, 4)
                }
                .scrollIndicators(.hidden).scrollBounceBehavior(.basedOnSize)
                // La elegida, a la vista; también cuando el botón de guardar o el teclado le quitan sitio.
                .onChange(of: [AnyHashable(category), AnyHashable(geo.size.height)]) { if let category { withAnimation(.easeInOut(duration: 0.3)) { proxy.scrollTo(category) } } }
            }
        }
        .padding(.horizontal, -6)
    }

    // MARK: Hojas

    @ViewBuilder private func content(_ hoja: Hoja, _ close: @escaping () -> Void) -> some View {
        switch hoja {
        case .when: DateSheet(when: $when, close: close)
        case .card: CardSheet(cards: cards, selected: card, first: firstCard) { close(); card = $0 }
        case .limit(let wasOn):
            LimitSheet(day: Int(Format.dayKey(when.ms).suffix(2)) ?? 1, from: monthKey, months: months, onDone: { close(); months = $0 },
                       onOff: wasOn ? { close(); repeats = false; months = nil } : nil)
        case .shared: SharedSheet(paid: amount.paid, shared: amount.shared, parts: amount.parts) { close(); amount.share($0, parts: $1) }
        case .newCategory: NewCategorySheet { c in close(); categories.append(c); category = c.id; picked = true }
        default: EmptyView()
        }
    }

    // MARK: Datos

    private func load() async {
        guard !loaded else { return }
        loaded = true
        if let waiting, let item = queue.item(waiting) { fill(item) }
        if let f = data.savedForm { show(f) }
        do { show(try await data.loadForm()) } catch { if categories.isEmpty { self.error = error.localizedDescription } }
    }

    private func show(_ f: ExpenseForm) {
        let first = firstCard == nil
        // Una recién creada aquí puede no estar en lo que llega.
        categories = f.categories + categories.filter { c in c.id == category && !f.categories.contains { $0.id == c.id } }
        cards = f.cards
        merchants = f.merchants
        if first, waiting == nil { card = f.cardId }
        if first { firstCard = .some(waiting == nil ? f.cardId : card) }
        if waiting != nil { dropCategory() }
    }

    /// Uno apuntado sin conexión, tal y como se guardó.
    private func fill(_ item: ExpenseQueue.Item) {
        let w = item.body
        amount = ExpenseAmount(amountCents: w.amountCents, sharedCents: w.sharedCents)
        category = w.categoryId; picked = true; card = w.cardId; clientKey = w.clientKey
        concept = w.concept; merchant = w.merchant; hasPlace = !w.merchant.isEmpty
        repeats = w.repeats
        months = w.endMonth.map { Format.monthCount(from: Format.monthKey(w.date), to: $0) }
        let day = Format.dayLabel(w.date)
        when = Cuando(day: day == "hoy" ? .hoy : day == "ayer" ? .ayer : .otra, other: w.date)
        error = item.error ?? ""
    }

    /// Lo gastado y el presupuesto del mes del gasto, para decir cómo quedaría cada categoría. Sin cifras se puede guardar igual.
    private func loadMonth() async {
        let key = monthKey, now = key == Format.monthKey(Date().timeIntervalSince1970 * 1000)
        let saved = data.cached(month: key) ?? (now ? data.cached() : nil)
        month = saved?.month == key ? saved : nil
        if let m = try? await data.loadMonth(now ? nil : key), m.month == key, !Task.isCancelled { month = m }
    }

    /// Al cambiar la fecha, la elegida puede no usarse ese mes.
    private func dropCategory() {
        if let category, !categories.isEmpty, !shownCategories.contains(where: { $0.id == category }) { self.category = nil; picked = false }
    }

    private func propose(_ id: Int?) {
        if !picked, let id, shownCategories.contains(where: { $0.id == id }) { category = id }
    }

    /// Mientras no se elija, se marca la categoría que le toca al lugar.
    private func suggest() async {
        let text = limpio(merchant)
        guard text.count >= 3, !picked else { return }
        try? await Task.sleep(for: .milliseconds(300))
        guard !Task.isCancelled, let id = try? await data.suggestCategory(merchant: text, month: monthKey), !Task.isCancelled else { return }
        propose(id)
    }

    private func go(_ n: Int) {
        field = nil; error = ""; moved = true; sure = false
        step = n
    }

    // MARK: Guardar

    private func save() async {
        guard amount.valid, let category, ready, !saving else { return }
        saving = true; error = ""; field = nil
        defer { saving = false }
        let body = NewExpense(amountCents: amount.cents, sharedCents: amount.shared, merchant: limpio(merchant), concept: conceptText, categoryId: category, cardId: card,
                              date: when.ms, repeats: repeats, endMonth: repeats ? months.map { Format.shiftMonth(monthKey, by: $0 - 1) } : nil, clientKey: clientKey)
        if let waiting {
            await queue.settle()
            guard queue.item(waiting) != nil else { error = "Este gasto ya se ha enviado. Corrígelo desde Historial."; return }
        }
        do {
            let r = try await data.createCharge(body)
            guard let waiting else { return show(Guardado(body: body, category: found(category), card: cardName, id: r.id)) }
            // Había llegado al servidor sin que lo supiéramos: se le pasan las correcciones.
            if r.already == true {
                try await data.updateCharge(r.id, ChargePatch(categoryId: category, cardId: .some(card), merchant: body.merchant.isEmpty ? nil : body.merchant, concept: body.concept,
                                                              amountCents: body.amountCents, dateMs: body.date, sharedCents: body.sharedCents))
            }
            queue.dequeue(waiting)
            dismiss()
        } catch let e as APIError where e.status == nil {
            guard queue.enqueue(body) else { error = e.message; return }
            if waiting != nil { dismiss() } else { show(Guardado(body: body, category: found(category), card: cardName, id: nil)) }
        } catch { self.error = error.localizedDescription }
    }

    private var cardName: String { cards.first { $0.id == card }?.name ?? "Efectivo" }
    private func found(_ id: Int) -> DipperKit.Category? { categories.first { $0.id == id } }

    /// Las olas de la categoría lo tapan todo y al retirarse está el "Guardado en…".
    private func show(_ saved: Guardado) {
        if let c = saved.category { olas.open(c) { done = saved } } else { done = saved }
    }

    private func leave() { withAnimation(.timingCurve(0.5, 0, 0.3, 1, duration: 0.42)) { done = nil } }

    private func again() {
        amount = ExpenseAmount(); when = Cuando(); repeats = false; months = nil
        category = nil; picked = false; concept = ""; merchant = ""; hasPlace = false
        clientKey = UUID().uuidString
        moved = false; step = 1
        leave()
    }

    /// Se borra lo apuntado y se vuelve al segundo paso, con todo como estaba.
    private func undo(_ saved: Guardado) async throws {
        await queue.settle()
        if queue.item(saved.body.clientKey) != nil { queue.dequeue(saved.body.clientKey) }
        else {
            // Si ya había salido de la cola, la misma clave devuelve cuál es.
            var id = saved.id
            if id == nil { id = try await data.createCharge(saved.body).id }
            if let id { try await data.deleteCharge(id, undo: true) }
        }
        clientKey = UUID().uuidString
        leave()
        await loadMonth()
    }

    private func discard() {
        guard sure, let waiting else { sure = true; return }
        queue.dequeue(waiting)
        dismiss()
    }
}

/// Aviso en rojo, centrado bajo la barra (`.hint-danger`).
struct Aviso: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(DipperFont.body(13)).foregroundStyle(Theme.danger).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity)
    }
}

/// Un recuadro del segundo paso: quién es, qué pasará con este gasto y el líquido de cómo quedará (`.elegir`).
private struct ElegirTile: View {
    let category: DipperKit.Category
    let ending: DipperKit.Category.Ending?
    let selected: Bool
    let height: CGFloat
    let action: () -> Void

    var body: some View {
        let circle = min(32, Pantalla.dvh(4))
        Button(action: action) {
            LiquidBox(color: category.color, fraction: ending?.level ?? 0) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 8) {
                        IconView(category: category.icon, size: 18).papel().frame(width: circle, height: circle)
                            .background(Color(light: RGB(category.color).mixed(0.42, with: RGB(0xFFFFFF)), dark: RGB(category.color)), in: Circle())
                            .overlay(Circle().strokeBorder(Theme.tile, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 3])).padding(-3.5))
                        Text(category.name).font(DipperFont.label(category.hasLongWord ? 13.5 : 15)).tracking(-0.3).lineLimit(2).minimumScaleFactor(0.85).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 0)
                    if let ending {
                        if ending.over {
                            Text(ending.what).font(DipperFont.label(13)).foregroundStyle(Theme.onInk).padding(.horizontal, 8).padding(.vertical, 2).background(Theme.ink, in: Capsule()).offset(x: -2)
                        } else { Text(ending.what).font(DipperFont.body(13)) }
                        Text("\(Format.eurosInt(ending.cents)) €").font(.dipper(24, .heavy)).tracking(-0.6).lineLimit(1).minimumScaleFactor(0.7)
                    }
                }
                .foregroundStyle(Theme.ink).padding(.horizontal, 12).padding(.top, min(12, Pantalla.dvh(1.4))).padding(.bottom, min(10, Pantalla.dvh(1.2)))
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
            .frame(height: height).marcada(selected)
        }
        .buttonStyle(PressStyle()).sensoryFeedback(.selection, trigger: selected).accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Lo que se acaba de apuntar. Sin `id`, está pendiente de enviar.
private struct Guardado { let body: NewExpense, category: DipperKit.Category?, card: String, id: Int? }

/// "Guardado en…", con la pantalla del color de la categoría.
private struct GuardadoView: View {
    let saved: Guardado
    let again: () -> Void
    let undo: () async throws -> Void
    let home: () -> Void
    @Environment(DataStore.self) private var data
    @State private var pill: String?
    @State private var undoing = false
    @State private var error = ""

    var body: some View {
        let b = saved.body, color = saved.category?.color ?? "#CDF56B"
        VStack(spacing: 10) {
            VStack(spacing: 8) {
                IconView(.check, size: 56).foregroundStyle(Theme.ink).frame(width: 112, height: 112).background(Color(hexString: color), in: Circle())
                    .overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel().plopIn().padding(.bottom, 14)
                Text("Guardado en \(saved.category?.name ?? "Dipper")").font(DipperFont.title(30)).tracking(-0.8)
                Text(subtitle(b)).font(DipperFont.body(16))
                if let pill {
                    Text(pill).font(DipperFont.label(15)).foregroundStyle(Theme.onInk).padding(.horizontal, 12).padding(.vertical, 7).background(Theme.ink, in: Capsule()).plopIn().padding(.top, 8)
                }
                if saved.id == nil {
                    Text("Guardado en este móvil. Se enviará solo al volver la conexión.").font(DipperFont.body(14))
                }
            }
            .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).frame(maxHeight: .infinity)
            if !error.isEmpty { Text(error).font(DipperFont.body(14)).multilineTextAlignment(.center) }
            button("Añadir otro", dark: false, again)
            HStack(spacing: 10) {
                button("Deshacer", dark: false) {
                    undoing = true; error = ""
                    Task { do { try await undo() } catch { self.error = error.localizedDescription }; undoing = false }
                }
                button("Listo", dark: true, home)
            }
        }
        .foregroundStyle(Theme.ink).disabled(undoing).opacity(undoing ? 0.6 : 1)
        .padding(.horizontal, 20).padding(.top, 20).padding(.bottom, max(0, 20 - Pantalla.insets.bottom))
        .frame(maxWidth: 480, maxHeight: .infinity).frame(maxWidth: .infinity)
        .background(Color.tinte(color).ignoresSafeArea())
        .task { await count() }
    }

    private func button(_ title: String, dark: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(DipperFont.title(18)).foregroundStyle(dark ? Theme.onInk : Theme.ink).frame(maxWidth: .infinity).frame(height: 56)
                .background(dark ? Theme.ink : .clear, in: Capsule()).overlay(Capsule().strokeBorder(Theme.ink, lineWidth: Theme.lineWidth)).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func subtitle(_ b: NewExpense) -> String {
        let paid = b.sharedCents > 0 ? "Pagas \(Format.euros(b.amountCents)) de \(Format.euros(b.amountCents + b.sharedCents))" : Format.euros(b.amountCents)
        let day = b.repeats ? "cada mes" + (b.endMonth.map { " hasta " + Format.monthLabel($0) } ?? "") : Format.dayLabel(b.date)
        return "\(paid) · \(saved.card) · \(day)"
    }

    /// Cómo queda la categoría tras apuntarlo.
    private func count() async {
        let now = Date().timeIntervalSince1970 * 1000, key = Format.monthKey(saved.body.date)
        if saved.id == nil { pill = "Pendiente de enviar" }
        else if Format.dayKey(saved.body.date) > Format.dayKey(now) { pill = "Contará desde el \(Format.dateText(saved.body.date))" }
        else if let c = saved.category, let m = try? await data.loadMonth(key == Format.monthKey(now) ? nil : key) { pill = m.afterSaving(c.id) }
    }
}
