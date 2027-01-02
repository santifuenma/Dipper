import SwiftUI
import DipperKit

/// Por revisar (public/js/views/por-revisar.js): los pagos de Apple Pay sin categoría, de uno en uno. Se elige la categoría y el botón de
/// abajo lo guarda y pasa al siguiente.
struct PorRevisarView: View {
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(Deshacer.self) private var deshacer
    @Environment(\.dismiss) private var dismiss

    /// Un pago que espera, con lo que se va eligiendo encima de lo que manda el servidor.
    private struct Espera: Identifiable {
        var it: PendingItem
        var name: String
        var marked: Int?
        var suggested: Int?
        var remember = true
        var shared: Int
        var parts: Int?
        var id: Int { it.id }
        init(_ it: PendingItem) {
            self.it = it; name = it.merchant; marked = it.suggestedCategoryId; suggested = it.suggestedCategoryId; shared = it.sharedCents ?? 0
        }
    }

    @State private var queue: [Espera] = []      // los que faltan; el primero es el que se ve
    @State private var total = 0                 // los de esta tanda, para la barra de arriba
    @State private var categories: [DipperKit.Category] = []
    @State private var merchants: [MerchantChoice] = []
    @State private var loaded = false
    @State private var saving = false
    @State private var sure = false
    @State private var error = ""
    @State private var sheet: Hoja?
    /// Al escribir el importe o elegir la tarjeta que faltaba, se sigue guardando.
    @State private var thenSave = false
    /// Hacia dónde se ha movido: 1, el siguiente entra por la derecha; -1, vuelve uno por la izquierda.
    @State private var from: CGFloat = 0
    @State private var turn = 0

    var body: some View {
        Screen {
            VStack(spacing: 0) {
                TopBar("Por revisar", onBack: { dismiss() }) {
                    if !queue.isEmpty {
                        RoundButton(.trash, dashed: true, danger: sure, action: discard).accessibilityLabel("Descartar este pago")
                            .sensoryFeedback(.warning, trigger: sure) { _, on in on }
                    }
                }
                if let x = queue.first { review(x) } else if loaded { end } else if error.isEmpty { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
                if !error.isEmpty { ErrorText(error).padding(.top, 8) }
            }
            .padding(.bottom, 58 - min(16, Pantalla.insets.bottom))   // sitio para "Guardado en… · Deshacer"
        }
        .dipperSheet(item: $sheet, writes: \.writes) { hoja, close in if let x = queue.first { content(hoja, x, close) } }
        .task(id: data.generation) { await load() }
        .onChange(of: sheet == nil) { _, closed in if closed { thenSave = false } }
    }

    // MARK: El pago

    private func review(_ x: Espera) -> some View {
        VStack(spacing: 8) {
            if total > 1 { steps }
            if sure { Aviso("Toca otra vez la papelera para borrar este pago.") }
            hero(x).entra(x: from * 70, duration: 0.42).id(turn)
            tiles(x).entra(x: from * 70, duration: 0.42, delay: 0.045).id(turn)
            HStack(spacing: 12) {
                HStack(spacing: 12) {
                    Text("Recordar para la próxima vez").font(DipperFont.label(15)).foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.85).frame(maxWidth: .infinity, alignment: .leading)
                    LimaSwitch(isOn: Binding(get: { x.remember }, set: { on in edit(x.id) { $0.remember = on } })).accessibilityLabel("Recordar para la próxima vez")
                }
                if queue.count > 1 { LinkU("Saltar", size: 15, action: skip) }
            }
            .frame(height: 44)
            let category = categories.first { $0.id == x.marked }
            Button(category.map { "Guardar en \($0.name)" } ?? "Elige una categoría") { save() }
                .buttonStyle(WideButtonStyle(.lima, busy: saving)).disabled(category == nil).lineLimit(1).minimumScaleFactor(0.8).padding(.top, 2)
        }
        .padding(.top, 10).frame(maxHeight: .infinity)
    }

    /// Un tramo por pago; si son muchos, una sola barra.
    private var steps: some View {
        let at = total - queue.count + 1
        return Group {
            if total > 12 {
                GeometryReader { geo in
                    Capsule().fill(Theme.track).overlay(alignment: .leading) { Capsule().fill(Theme.ink).frame(width: geo.size.width * CGFloat(at) / CGFloat(total)) }
                }
            } else {
                HStack(spacing: 6) { ForEach(0..<total, id: \.self) { Capsule().fill($0 < at ? Theme.ink : Theme.track) } }
            }
        }
        .frame(height: 7).accessibilityElement().accessibilityLabel("Pago \(at) de \(total)")
    }

    private func hero(_ x: Espera) -> some View {
        // Con tarjetas que se llaman igual, la elegida aquí.
        let card = x.it.cardCheck ? x.it.cardOptions.first { $0.id == x.it.cardId } : x.it.card
        let paidWith = card.map { "\($0.name) ···· \($0.last4 ?? "")" } ?? (x.it.cardCheck ? "Elige la tarjeta" : x.it.walletCard ?? "Tarjeta desconocida")
        return VStack(spacing: 7) {
            Euros(cents: x.it.amountCents - x.shared)
            Button { sheet = .name } label: {
                HStack(spacing: 8) {
                    Text(x.name).font(DipperFont.title(23)).tracking(-0.5).lineLimit(2).multilineTextAlignment(.center)
                    IconView(.edit, size: 17).opacity(0.6)
                }
                .foregroundStyle(Theme.ink).contentShape(Rectangle().inset(by: -8))
            }
            .buttonStyle(PressStyle()).accessibilityHint("Cambiar el nombre del comercio")
            Text("\(Format.when(x.it.occurredAt)) · \(paidWith)").font(DipperFont.body(14)).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.85)
            // Lo que hace falta mirar en algunos pagos: importe sin leer o en otra moneda, tarjeta dudosa o sin guardar.
            VStack(spacing: 8) {
                if let raw = x.it.amountRaw { extra(.edit, x.it.amountCents != 0 ? "Llegó como \(raw) · Escribir en euros" : "Falta el importe · Escribirlo") { sheet = .amount } }
                if x.it.cardCheck { extra(.card, x.it.cardId == nil ? "Elegir la tarjeta" : "Cambiar la tarjeta") { sheet = .card } }
                else if x.it.isNewCard { extra(.plus, "Guardar esta tarjeta en Dipper") { path.append(.tarjetaNueva(wallet: x.it.walletCard ?? "")) } }
                if x.it.amountCents > 0 {
                    extra(.shared, x.shared > 0 ? "Pagaste \(Format.euros(x.it.amountCents)) · te devuelven \(Format.euros(x.shared))" : "Fue compartido", on: x.shared > 0) { sheet = .shared }
                }
            }
        }
        .frame(maxWidth: .infinity).padding(.top, min(18, Pantalla.dvh(2.2))).padding(.bottom, min(6, Pantalla.dvh(1)))
    }

    private func extra(_ icon: Icon, _ text: String, on: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 8) { IconView(icon, size: 18); Text(text).font(DipperFont.label(14)).lineLimit(1).minimumScaleFactor(0.85) }
                .foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 44)
                .background(on ? Color(hex: 0xA9D8FF) : .clear, in: Capsule()).contentShape(Capsule())
                .overlay(Capsule().strokeBorder(on ? Theme.line : Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: on ? [] : [4, 4])))
                .papel(on)
        }
        .buttonStyle(PressStyle())
    }

    /// Lo habitual ya viene marcado: entonces basta con confirmar.
    private func tiles(_ x: Espera) -> some View {
        GeometryReader { geo in
            let month = Format.monthKey(x.it.occurredAt), list = categories.filter { $0.id == x.marked || $0.inMonth(month) }
            let rows = CGFloat((list.count + 2) / 2), gap: CGFloat = 9
            let height = min(88, max(54, (geo.size.height - 20 - gap * (rows - 1)) / rows))
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVGrid(columns: GridItem.dos(gap), spacing: gap) {
                        ForEach(list) { c in
                            Teja(category: c, selected: c.id == x.marked, fill: Theme.surface, height: height, habitual: c.id == x.marked && c.id == x.suggested) {
                                if !saving { edit(x.id) { $0.marked = c.id } }
                            }
                            .id(c.id)
                        }
                        TejaNueva(height: height) { if !saving { sheet = .newCategory } }
                    }
                    .padding(EdgeInsets(top: 14, leading: 6, bottom: 6, trailing: 6))
                }
                .scrollIndicators(.hidden).scrollBounceBehavior(.basedOnSize)
                .onChange(of: x.marked, initial: true) { _, id in if let id { proxy.scrollTo(id) } }
            }
        }
        .padding(.horizontal, -6).frame(maxHeight: .infinity)
    }

    private var end: some View {
        VStack(spacing: 8) {
            RoundedRectangle(cornerRadius: 28).fill(Theme.surface).frame(width: 120, height: 120)
                .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).overlay(Dots(size: 28)).stickIn().padding(.bottom, 8)
            Text("Todo al día").font(DipperFont.title(28)).tracking(-0.6).foregroundStyle(Theme.ink)
            Text("No queda ningún pago por revisar.").font(DipperFont.text(16)).foregroundStyle(Theme.muted)
            Button("Volver al inicio") { dismiss() }.buttonStyle(WideButtonStyle(.lima)).padding(.top, 14)
        }
        .multilineTextAlignment(.center).frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // MARK: Hojas

    @ViewBuilder private func content(_ hoja: Hoja, _ x: Espera, _ close: @escaping () -> Void) -> some View {
        switch hoja {
        case .amount: AmountSheet(now: abs(x.it.amountCents), raw: x.it.amountRaw) { cents in let go = thenSave; close(); Task { await write(x.id, cents, go) } }
        case .card:
            CardSheet(title: "Tienes varias tarjetas con este nombre. ¿Con cuál pagaste?", cards: x.it.cardOptions.compactMap { o in o.id.map { Card(id: $0, name: o.name, last4: o.last4, walletName: nil, color: o.color) } },
                      selected: x.it.cardId, cash: false) { id in
                let go = thenSave
                close()
                edit(x.id) { $0.it.cardId = id }
                if go { save() }
            }
        case .shared: SharedSheet(paid: x.it.amountCents, shared: x.shared, parts: x.parts) { cents, parts in close(); edit(x.id) { $0.shared = cents; $0.parts = parts } }
        case .newCategory: NewCategorySheet { c in close(); categories.append(c); edit(x.id) { $0.marked = c.id } }
        case .name:
            MerchantSheet(x.name, raw: x.it.merchantRaw, merchants: merchants, categories: categories) { name, m in
                close()
                let month = Format.monthKey(x.it.occurredAt)
                edit(x.id) {
                    if !name.isEmpty { $0.name = name }
                    // Es uno de tus comercios: se marca su categoría.
                    if let k = m?.categoryId, categories.contains(where: { $0.id == k && $0.inMonth(month) }) { $0.marked = k; $0.suggested = k }
                }
            }
        default: EmptyView()
        }
    }

    // MARK: Guardar, saltar y borrar

    private func edit(_ id: Int, _ change: (inout Espera) -> Void) {
        if let i = queue.firstIndex(where: { $0.id == id }) { change(&queue[i]) }
    }

    private func move(_ dir: CGFloat) { from = dir; turn += 1; sure = false }

    private func save() {
        guard !saving, let x = queue.first, let marked = x.marked, let category = categories.first(where: { $0.id == marked }) else { return }
        sure = false
        if x.it.amountCents == 0 { thenSave = true; sheet = .amount; return }
        if x.it.cardCheck, x.it.cardId == nil { thenSave = true; sheet = .card; return }
        error = ""; saving = true
        Task {
            defer { saving = false }
            do {
                let applied = try await data.confirmPending(x.id, categoryId: marked, remember: x.remember, sharedCents: x.shared, name: x.name == x.it.merchant ? nil : x.name, cardId: x.it.cardCheck ? x.it.cardId : nil)
                // Recordar el comercio coloca también sus otros pagos que estaban esperando.
                let gone = queue.filter { $0.id == x.id || applied.contains($0.id) }
                queue.removeAll { q in gone.contains { $0.id == q.id } }
                move(1)
                let data = data
                deshacer.show(gone.count > 1 ? "\(gone.count) pagos guardados en \(category.name)" : "Guardado en \(category.name)") {
                    try await data.undoPending(x.id, forgetRule: x.remember, appliedIds: applied)
                    // Si se sigue aquí, vuelve delante tal y como estaba.
                    queue = gone + queue.filter { q in !gone.contains { $0.id == q.id } }
                    total = max(total, queue.count)
                    move(-1)
                }
            } catch { self.error = error.localizedDescription }
        }
    }

    private func write(_ id: Int, _ cents: Int, _ go: Bool) async {
        error = ""
        do {
            try await data.updateCharge(id, ChargePatch(amountCents: cents, sharedCents: 0))
            edit(id) { $0.it.amountCents = cents; $0.it.amountRaw = nil; $0.shared = 0; $0.parts = nil }
            if go { save() }
        } catch { self.error = error.localizedDescription }
    }

    private func skip() {
        guard !saving, queue.count > 1 else { return }
        queue.append(queue.removeFirst())
        move(1)
    }

    /// Un pago que no es tuyo o que no quieres contar.
    private func discard() {
        guard !saving, let x = queue.first else { return }
        guard sure else { sure = true; return }
        error = ""; saving = true
        Task {
            defer { saving = false }
            do {
                try await deshacer.delete(x.id, data)
                queue.removeAll { $0.id == x.id }
                total -= 1
                move(1)
            } catch { self.error = error.localizedDescription; sure = false }
        }
    }

    // MARK: Datos

    private func load() async {
        do {
            let d = try await data.loadPending()
            guard !Task.isCancelled, !saving else { return }
            categories = d.categories
            merchants = d.merchants
            // Se quitan los que ya no esperan y se añaden los nuevos al final, sin tocar lo que haya a medias.
            let first = queue.first?.id, done = total - queue.count
            var kept = queue.filter { q in d.items.contains { $0.id == q.id } }
            // Lo de la tarjeta sí se pone al día: puede que se acabe de guardar en Dipper.
            for i in kept.indices {
                guard let now = d.items.first(where: { $0.id == kept[i].id }) else { continue }
                kept[i].it.card = now.card; kept[i].it.walletCard = now.walletCard; kept[i].it.cardCheck = now.cardCheck; kept[i].it.cardOptions = now.cardOptions
            }
            queue = kept + d.items.filter { n in !kept.contains { $0.id == n.id } }.map(Espera.init)
            total = done + queue.count
            if first != queue.first?.id { from = 0; turn += 1; sure = false }
            loaded = true; error = ""
        } catch { if !loaded, !Task.isCancelled { self.error = error.localizedDescription } }
    }
}
