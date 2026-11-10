import SwiftUI
import DipperKit

/// Pago: ver y editar. Guardar solo se activa si algo cambió.
struct PagoView: View {
    let id: Int
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss
    @State private var generation = 0

    var body: some View {
        Screen {
            Loadable(cached: { nil }, load: { try await data.loadCharge(id) }, id: generation) { d in
                PagoForm(detail: d, onDeleted: { dismiss() }, onBack: { dismiss() })
            }
        }
    }
}

private struct PagoForm: View {
    let detail: ChargeDetailResponse
    let onDeleted: () -> Void
    let onBack: () -> Void
    @Environment(DataStore.self) private var data

    @State private var categoryId: Int?
    @State private var cardId: Int?
    @State private var merchant: String
    @State private var concept: String
    @State private var amount: Int
    @State private var date: Date
    @State private var editingName = false
    @State private var editingAmount = false
    @State private var busy = false
    @State private var error = ""

    init(detail: ChargeDetailResponse, onDeleted: @escaping () -> Void, onBack: @escaping () -> Void) {
        self.detail = detail; self.onDeleted = onDeleted; self.onBack = onBack
        let c = detail.charge
        _categoryId = State(initialValue: c.categoryId); _cardId = State(initialValue: c.cardId)
        _merchant = State(initialValue: c.merchant); _concept = State(initialValue: c.concept ?? "")
        _amount = State(initialValue: c.amountCents); _date = State(initialValue: Date(timeIntervalSince1970: c.occurredAt / 1000))
    }

    private var charge: Charge { detail.charge }
    private var patch: ChargePatch {
        var p = ChargePatch()
        if categoryId != charge.categoryId, let categoryId { p.categoryId = categoryId }
        if cardId != charge.cardId { p.cardId = .some(cardId) }
        if merchant.trimmingCharacters(in: .whitespaces) != charge.merchant { p.merchant = merchant.trimmingCharacters(in: .whitespaces) }
        if concept.trimmingCharacters(in: .whitespaces) != (charge.concept ?? "") { p.concept = concept.trimmingCharacters(in: .whitespaces) }
        if amount != charge.amountCents { p.amountCents = amount }
        if abs(date.timeIntervalSince1970 * 1000 - charge.occurredAt) > 60_000 { p.dateMs = date.timeIntervalSince1970 * 1000 }
        return p
    }
    private var dirty: Bool { !patch.isEmpty }
    private var card: Card? { detail.cards.first { $0.id == cardId } }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            TopBar("Pago", onBack: onBack) {
                TrashButton(hint: "Toca otra vez la papelera para borrar este pago.") { Task { await delete() } }
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    header.padding(.top, 8)
                    SectionLabel("Categoría").padding(.top, 14)
                    ChipGrid {
                        ForEach(detail.categories) { c in ChoiceChip(c.name, selected: categoryId == c.id) { categoryId = c.id } }
                    }
                    .padding(.top, 6)
                    SectionLabel("Tarjeta").padding(.top, 14)
                    CardChips(cards: detail.cards, selected: $cardId).padding(.top, 4)
                    SectionLabel("Concepto").padding(.top, 16)
                    TextField("", text: $concept, prompt: Text("Concepto").foregroundColor(Theme.faint))
                        .font(.dipper(16, .semibold)).foregroundStyle(Theme.ink)
                        .padding(.horizontal, 18).frame(height: 44)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                        .padding(.top, 6)
                        .onChange(of: concept) { if concept.count > 80 { concept = String(concept.prefix(80)) } }
                    HStack {
                        SectionLabel("Fecha")
                        DatePill(date: $date, range: Date.distantPast...Date().addingTimeInterval(366 * 86400))
                    }
                    .padding(.top, 10)
                    if !error.isEmpty { ErrorText(error).padding(.top, 8) }
                }
                .padding(.bottom, 12)
            }
            .scrollIndicators(.hidden).fullWidthScroll()
            Button { Task { await save() } } label: { Text("Guardar") }
                .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(!dirty)
        }
        .sheet(isPresented: $editingAmount) {
            AmountSheet(title: "Importe", allowsDecimals: true, suffix: "", initial: AmountInput.initialText(cents: abs(amount))) { v in
                if let v, v > 0 { amount = amount < 0 ? -v : v }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 9) {
                Text(Format.euros(amount)).font(.dipper(52, .heavy)).tracking(-2).minimumScaleFactor(0.6).lineLimit(1)
                RoundButton(.edit, small: true) { editingAmount = true }
            }
            if editingName {
                HStack {
                    TextField("Comercio", text: $merchant).font(DipperFont.title(22)).textFieldStyle(.plain)
                    Button("Listo") { editingName = false }.font(DipperFont.label(15))
                }
                .padding(.top, 8)
                Text("Se cambia en todos los pagos de este comercio.").font(DipperFont.text(13)).foregroundStyle(Theme.muted).padding(.top, 2)
            } else {
                HStack(spacing: 9) {
                    Text(merchant).font(.dipper(22, .heavy)).tracking(-0.4).lineLimit(2)
                    RoundButton(.edit, small: true) { editingName = true }
                }
                .padding(.top, 8)
            }
            if charge.isApplePay, let raw = charge.merchantRaw { Text("Apple Pay: \(raw)").font(.dipper(12, .semibold)).foregroundStyle(Theme.faint).padding(.top, 2) }
            Text("\(Format.when(charge.occurredAt))\(card.map { " · \($0.name) ···· \($0.last4 ?? "")" } ?? " · Efectivo")")
                .font(DipperFont.body(14)).foregroundStyle(Theme.muted).padding(.top, 8)
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 20).padding(.vertical, 18).frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.header, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.header, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    private func save() async {
        busy = true; defer { busy = false }
        do { try await data.updateCharge(charge.id, patch); onBack() }
        catch { self.error = error.localizedDescription }
    }

    private func delete() async {
        do { try await data.deleteCharge(charge.id); onDeleted() }
        catch { self.error = error.localizedDescription }
    }
}
