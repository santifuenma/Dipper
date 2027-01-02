import SwiftUI
import DipperKit

/// Pago (public/js/views/pago.js): arriba, con el líquido de su categoría, el concepto en grande (o el comercio, si no tiene), el lugar y
/// el importe; debajo, una fila por dato. Al tocar un dato se abre su hoja y se guarda al elegir, con "Cambiado · Deshacer".
struct PagoView: View {
    let id: Int
    @Environment(DataStore.self) private var data
    @Environment(Deshacer.self) private var deshacer
    @Environment(\.dismiss) private var dismiss

    /// Un cambio que ya se ve y el servidor todavía no ha confirmado.
    private struct Cambio { let id = UUID(); let apply: (inout Charge) -> Void }

    @State private var detail: ChargeDetailResponse?
    @State private var saved: Charge?            // como está en el servidor
    @State private var changes: [Cambio] = []
    @State private var last: Task<Void, Never>?  // los cambios se mandan de uno en uno y en orden
    @State private var sheet: Hoja?
    @State private var sure = false
    @State private var deleting = false
    @State private var pickedDate: Double?
    @State private var asked = false
    @State private var error = ""

    /// El pago tal y como se ve.
    private var charge: Charge? {
        guard var c = saved else { return nil }
        for x in changes { x.apply(&c) }
        return c
    }

    var body: some View {
        Screen {
            VStack(spacing: 12) {
                TopBar("Pago", onBack: { dismiss() }) {
                    if charge != nil {
                        RoundButton(.trash, dashed: true, danger: sure) { if sure { remove() } else { sure = true } }
                            .accessibilityLabel("Borrar pago").sensoryFeedback(.warning, trigger: sure) { _, on in on }
                    }
                }
                if sure { Aviso("Toca otra vez la papelera para borrar este pago.") }
                if let c = charge, let detail {
                    // Cabe entero; solo se desplaza con las letras grandes del iPhone.
                    ViewThatFits(in: .vertical) {
                        rows(c, detail)
                        ScrollView { rows(c, detail) }.scrollIndicators(.hidden)
                    }
                    .frame(maxHeight: .infinity, alignment: .top)
                } else if error.isEmpty { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
                else { ErrorText(error) }
            }
            .padding(.bottom, 62 - min(16, Pantalla.insets.bottom))   // sitio para "Cambiado · Deshacer"
            .disabled(deleting)
        }
        .dipperSheet(item: $sheet, writes: \.writes) { hoja, close in if let c = charge, let detail { content(hoja, c, detail, close) } }
        // Tras Deshacer, o al volver a la app: como esté en el servidor.
        .task(id: data.generation) { await load() }
        // Cada día que se toca avisa: se guarda cuando se deja de tocar.
        .task(id: pickedDate) {
            guard pickedDate != nil else { return }
            try? await Task.sleep(for: .seconds(1.2))
            if !Task.isCancelled { saveDate() }
        }
        .onDisappear(perform: saveDate)
    }

    @ViewBuilder private func rows(_ c: Charge, _ d: ChargeDetailResponse) -> some View {
        let category = d.categories.first { $0.id == c.categoryId }
        VStack(spacing: 12) {
            header(c, category).layoutPriority(1)
            if let at = c.repeatedOf == nil ? nil : c.repeatedAt { twin(at) }
            if let s = c.sharedCents, s > 0 { breakdown(c, s) }
            group(c, d, category)
            if !error.isEmpty { ErrorText(error) }
        }
    }

    // MARK: Cabecera

    private func header(_ c: Charge, _ category: DipperKit.Category?) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            edit(c.title, size: 27, weight: .heavy, icon: 18, lines: 2, label: c.hasConcept ? "Cambiar el concepto" : "Cambiar el nombre del comercio") { sheet = c.hasConcept ? .concept : .name }
            if c.hasConcept {
                edit(c.noMerchant == 1 ? "Añadir lugar" : c.merchant, size: 15, weight: .semibold, icon: 14, lines: 1, label: "Cambiar el lugar") { sheet = .name }.padding(.top, 5)
            }
            Button { sheet = .amount } label: {
                HStack(spacing: 10) { Euros(cents: c.amountCents); IconView(.edit, size: 22).opacity(0.6) }.contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint("Cambiar el importe").padding(.top, 8)
        }
        .foregroundStyle(Theme.ink)
        .padding(EdgeInsets(top: 46, leading: 18, bottom: 16, trailing: 18))
        .frame(maxWidth: .infinity, maxHeight: 250, alignment: .bottomLeading)
        .background {
            GeometryReader { geo in
                if let category {
                    LiquidBox(color: category.color, fraction: max(0, (geo.size.height - 30) / max(1, geo.size.height)), radius: 26, borderColor: Theme.line) { EmptyView() }
                } else {
                    RoundedRectangle(cornerRadius: 26).fill(Theme.surface).overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                }
            }
        }
    }

    private func edit(_ text: String, size: CGFloat, weight: Font.Weight, icon: CGFloat, lines: Int, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Text(text).font(.dipper(size, weight)).tracking(size > 20 ? -0.7 : 0).lineLimit(lines).multilineTextAlignment(.leading)
                IconView(.edit, size: icon).opacity(0.6)
            }
            .contentShape(Rectangle().inset(by: -8))
        }
        .buttonStyle(PressStyle()).accessibilityLabel(text).accessibilityHint(label)
    }

    // MARK: ¿Repetido? y compartido

    private func twin(_ at: Double) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Hay otro igual a las \(Format.time(at)). ¿Está repetido?").font(DipperFont.label(15)).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 8) {
                twinButton("Borrar uno", action: remove)
                twinButton("No, son distintos") { change(ChargePatch(notRepeated: true)) { $0.repeatedOf = nil } }
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
    }

    private func twinButton(_ text: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text).font(DipperFont.label(14)).foregroundStyle(Theme.ink).lineLimit(1).frame(maxWidth: .infinity).frame(height: 44)
                .background(Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        }
        .buttonStyle(PressStyle())
    }

    private func breakdown(_ c: Charge, _ shared: Int) -> some View {
        Button { sheet = .shared } label: {
            VStack(spacing: 4) {
                line("Pagaste · \(Format.dayTitle(c.occurredAt))", Format.euros(c.amountCents + shared))
                line("Te devuelven", "− " + Format.euros(shared))
                ShareBar(paid: c.amountCents + shared, shared: shared).padding(.top, 8).padding(.bottom, 4)
                HStack(alignment: .firstTextBaseline) {
                    Text("Al final pagas").font(DipperFont.title(17))
                    Spacer(minLength: 12)
                    Text(Format.euros(c.amountCents)).font(DipperFont.title(24)).tracking(-0.7).fixedSize()
                }
                .foregroundStyle(Theme.ink)
            }
            .padding(EdgeInsets(top: 14, leading: 16, bottom: 12, trailing: 16))
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 26))
            .overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        }
        .buttonStyle(PressStyle()).accessibilityHint("Cambiar cuánto te devuelven")
    }

    private func line(_ text: String, _ amount: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(text).font(DipperFont.body(15)).lineLimit(1)
            Spacer(minLength: 12)
            Text(amount).font(DipperFont.label(15)).fixedSize()
        }
        .foregroundStyle(Theme.muted)
    }

    // MARK: Una fila por dato

    private func group(_ c: Charge, _ d: ChargeDetailResponse, _ category: DipperKit.Category?) -> some View {
        let card = d.cards.first { $0.id == c.cardId }
        let cash = card == nil && (c.noCard == true || ((c.walletCard ?? "").isEmpty && !c.isApplePay))
        let shared = c.sharedCents ?? 0, at = pickedDate ?? c.occurredAt
        return VStack(spacing: 0) {
            // Llegó sin importe: primero hay que escribirlo.
            row("Categoría", category?.name ?? "Sin categoría") { sheet = c.amountCents == 0 ? .amount : .category } icon: {
                if let category { CategoryCircle(category, size: 38) } else { DatoIcon(.alert) }
            }
            separator
            row("Pagado con", card.map { "\($0.name) ···· \($0.last4 ?? "")" } ?? (cash ? "Efectivo u otros" : c.walletCard.flatMap { $0.isEmpty ? nil : $0 } ?? "Tarjeta desconocida")) { sheet = .card } icon: { DatoIcon(cash ? .cash : .card) }
            separator
            row("Fecha", "\(Format.dayTitle(at)) · \(Format.time(at))") {} icon: { DatoIcon(.calendar) }
                .overlay { FechaInvisible(ms: Binding(get: { at }, set: { pickedDate = $0 }), label: "Fecha del pago") }
            if !c.hasConcept {
                separator
                row("Concepto", "Añadir") { sheet = .concept } icon: { DatoIcon(.edit) }
            }
            if shared == 0, c.amountCents > 0 {
                separator
                row("Compartido", "No") { sheet = .shared } icon: { DatoIcon(.shared) }
            }
            if c.amountCents != 0, shared == 0 {
                separator
                HStack(spacing: 12) {
                    DatoIcon(.refund)
                    Text("Es una devolución").font(DipperFont.label(17)).foregroundStyle(Theme.ink).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                    LimaSwitch(isOn: Binding(get: { c.amountCents < 0 }, set: { refund(c, $0) })).accessibilityLabel("Es una devolución")
                }
                .padding(.horizontal, 14).padding(.vertical, Self.pad).frame(minHeight: Self.rowHeight)
            }
        }
        .padding(Theme.lineWidth).background(Theme.surface).clipShape(RoundedRectangle(cornerRadius: 26))
        .overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    private static var rowHeight: CGFloat { Pantalla.alto <= 720 ? 54 : 56 }
    private static var pad: CGFloat { Pantalla.alto <= 720 ? 5 : 8 }
    private var separator: some View { Theme.lineSoft.frame(height: Theme.lineWidth) }

    private func row<I: View>(_ label: String, _ value: String, action: @escaping () -> Void, @ViewBuilder icon: () -> I) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                icon()
                VStack(alignment: .leading, spacing: 0) {
                    Text(label).font(DipperFont.body(13)).foregroundStyle(Theme.muted)
                    Text(value).font(DipperFont.label(17)).foregroundStyle(Theme.ink)
                }
                .lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                IconView(.chevron).foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 14).padding(.vertical, Self.pad).frame(minHeight: Self.rowHeight).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Hojas

    @ViewBuilder private func content(_ hoja: Hoja, _ c: Charge, _ d: ChargeDetailResponse, _ close: @escaping () -> Void) -> some View {
        let month = Format.monthKey(c.occurredAt)
        switch hoja {
        case .category: CategorySheet(categories: d.categories, selected: c.categoryId, month: month, onPick: { close(); pickCategory(c, $0) }, onNew: { sheet = .newCategory })
        case .newCategory: NewCategorySheet { k in
            close()
            self.detail = ChargeDetailResponse(charge: d.charge, card: d.card, cards: d.cards, categories: d.categories + [k], merchants: d.merchants)
            pickCategory(c, k.id)
        }
        case .card: CardSheet(cards: d.cards, selected: c.cardId, first: .some(c.cardId)) { close(); pickCard(c, $0) }
        case .amount: AmountSheet(now: abs(c.amountCents) + (c.sharedCents ?? 0), raw: (c.sharedCents ?? 0) > 0 ? nil : c.amountRaw) { close(); pickAmount(c, $0) }
        case .shared: SharedSheet(paid: c.amountCents + (c.sharedCents ?? 0), shared: c.sharedCents ?? 0, parts: nil) { cents, _ in close(); share(c, cents) }
        case .concept: ConceptSheet(c.concept ?? "") { text in
            close()
            let old = c.concept ?? ""
            if text != old { change(ChargePatch(concept: text), undo: ChargePatch(concept: old)) { $0.concept = text.isEmpty ? nil : text } }
        }
        case .name:
            MerchantSheet(c.noMerchant == 1 ? "" : c.merchant, raw: c.isApplePay ? c.merchantRaw : nil,
                          note: c.noMerchant == 1 ? nil : "Se cambia en todos los pagos de este comercio.", merchants: d.merchants ?? [], categories: d.categories) { name, m in
                close()
                rename(c, name, m.flatMap { m in d.categories.first { $0.id == m.categoryId && $0.inMonth(month) } }?.id)
            }
        default: EmptyView()
        }
    }

    // MARK: Cambios

    /// Pone el cambio en pantalla y lo guarda. `undo` lo deja como estaba; sin él no se ofrece Deshacer.
    private func change(_ patch: ChargePatch, undo: (@MainActor (Bool) async throws -> Void)?, apply: @escaping (inout Charge) -> Void) {
        let x = Cambio(apply: apply), before = last, data = data, deshacer = deshacer, id = id
        changes.append(x)
        error = ""; sure = false
        last = Task {
            await before?.value
            do {
                let moved = try await data.updateCharge(id, patch)
                if var c = saved { x.apply(&c); saved = c }
                if let undo { deshacer.show("Cambiado") { try await undo(moved) } }
            } catch { self.error = error.localizedDescription }
            changes.removeAll { $0.id == x.id }
        }
    }

    private func change(_ patch: ChargePatch, undo: ChargePatch? = nil, apply: @escaping (inout Charge) -> Void) {
        let data = data, id = id
        var back: (@MainActor (Bool) async throws -> Void)?
        if let undo { back = { _ in try await data.updateCharge(id, undo) } }
        change(patch, undo: back, apply: apply)
    }

    private func pickCategory(_ c: Charge, _ new: Int) {
        guard new != c.categoryId else { return }
        let data = data, id = id, old = c.categoryId
        change(ChargePatch(categoryId: new), undo: { moved in
            // Sin categoría estaba en Por revisar: deshacer lo devuelve allí. El comercio recordado solo vuelve si se movió.
            if let old { try await data.updateCharge(id, ChargePatch(categoryId: old, keepRule: !moved)) }
            else { try await data.undoPending(id, forgetRule: false, appliedIds: []) }
        }) { $0.categoryId = new }
    }

    private func pickCard(_ c: Charge, _ new: Int?) {
        guard new != c.cardId || (new == nil && c.noCard != true && !(c.walletCard ?? "").isEmpty) else { return }
        change(ChargePatch(cardId: .some(new)), undo: ChargePatch(cardId: .some(c.cardId))) {
            $0.cardId = new
            $0.noCard = new == nil
            if new == nil { $0.walletCard = nil }
        }
    }

    private func pickAmount(_ c: Charge, _ cents: Int) {
        // Compartido: se escribe lo que pagaste y lo de los demás se mantiene.
        if let was = c.sharedCents, was > 0 {
            let shared = was < cents ? was : 0, mine = cents - shared
            guard mine != c.amountCents else { return }
            return change(ChargePatch(amountCents: mine, sharedCents: shared), undo: ChargePatch(amountCents: c.amountCents, sharedCents: was)) { $0.amountCents = mine; $0.sharedCents = shared }
        }
        let now = c.amountCents < 0 ? -cents : cents
        guard now != c.amountCents else { return }
        change(ChargePatch(amountCents: now), undo: c.amountCents == 0 ? nil : ChargePatch(amountCents: c.amountCents)) { $0.amountCents = now; $0.amountRaw = nil }
    }

    private func share(_ c: Charge, _ cents: Int) {
        let was = c.sharedCents ?? 0, mine = c.amountCents + was - cents
        guard cents != was else { return }
        change(ChargePatch(amountCents: mine, sharedCents: cents), undo: ChargePatch(amountCents: c.amountCents, sharedCents: was)) { $0.amountCents = mine; $0.sharedCents = cents }
    }

    private func refund(_ c: Charge, _ on: Bool) {
        let now = abs(c.amountCents) * (on ? -1 : 1)
        change(ChargePatch(amountCents: now), undo: ChargePatch(amountCents: c.amountCents)) { $0.amountCents = now }
    }

    /// Sin Deshacer: el nombre cambia en todos sus pagos, y podían tener nombres distintos.
    private func rename(_ c: Charge, _ name: String, _ category: Int?) {
        var patch = ChargePatch()
        if !name.isEmpty, name != c.merchant || c.noMerchant == 1 { patch.merchant = name }
        // Al elegir uno de tus comercios, el pago pasa también a su categoría.
        if let category, category != c.categoryId, c.amountCents != 0 { patch.categoryId = category }
        guard !patch.isEmpty else { return }
        let new = patch
        change(new) {
            if let m = new.merchant { $0.merchant = m; $0.noMerchant = 0 }
            if let k = new.categoryId { $0.categoryId = k }
        }
    }

    private func saveDate() {
        guard let now = pickedDate, let c = charge else { return }
        pickedDate = nil
        if now != c.occurredAt { change(ChargePatch(dateMs: now), undo: ChargePatch(dateMs: c.occurredAt)) { $0.occurredAt = now } }
    }

    private func remove() {
        guard !deleting else { return }
        deleting = true; error = ""
        Task {
            await last?.value
            do { try await deshacer.delete(id, data); dismiss() }
            catch { self.error = error.localizedDescription; deleting = false; sure = false }
        }
    }

    private func load() async {
        await last?.value
        guard changes.isEmpty, !deleting else { return }
        do {
            let d = try await data.loadCharge(id)
            // Si mientras tanto se ha cambiado algo, lo que llega ya es viejo: al guardarlo se vuelve a pedir.
            guard !Task.isCancelled, changes.isEmpty, !deleting else { return }
            detail = d; saved = d.charge; error = ""
        } catch { if saved == nil, !Task.isCancelled { self.error = error.localizedDescription } }
        // Llegó sin importe legible o en otra moneda: se abre ya para escribirlo en euros.
        guard !asked, saved?.amountRaw != nil else { return }
        asked = true
        try? await Task.sleep(for: .seconds(0.45))
        if !Task.isCancelled, sheet == nil { sheet = .amount }
    }
}

/// Círculo gris con el icono de un dato.
private struct DatoIcon: View {
    let icon: Icon
    init(_ icon: Icon) { self.icon = icon }
    var body: some View { IconView(icon, size: 20).foregroundStyle(Theme.ink).frame(width: 38, height: 38).background(Theme.lineSoft, in: Circle()) }
}
