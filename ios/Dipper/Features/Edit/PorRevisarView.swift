import SwiftUI
import DipperKit

struct PorRevisarView: View {
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss

    @State private var response: PendingResponse?
    @State private var error: String?
    @State private var resolved: [Int: Resolved] = [:]

    /// Lo que se enseña de un pago ya confirmado (con Deshacer si lo confirmó el usuario).
    struct Resolved { let category: DipperKit.Category?; let remember: Bool; let appliedIds: [Int]; let byUser: Bool; let parent: Int? }

    private var open: Int { (response?.items.count ?? 0) - resolved.count }

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Por revisar", onBack: { dismiss() }) {
                    if open > 0 { Text("\(open)").font(DipperFont.title(15)).foregroundStyle(Theme.onInk).frame(width: 44, height: 32).background(Theme.ink, in: Capsule()) }
                }
                if let response {
                    if response.items.isEmpty {
                        VStack(spacing: 12) {
                            Spacer()
                            RoundedRectangle(cornerRadius: 40).fill(Theme.surface).frame(width: 120, height: 120)
                                .overlay(RoundedRectangle(cornerRadius: 40).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                                .overlay(Dots(size: 26))
                                .stickIn()
                                .overlay { ConfettiBurst().frame(width: 360, height: 360).allowsHitTesting(false) }
                            Text("Todo al día").font(DipperFont.title(28)).foregroundStyle(Theme.ink).padding(.top, 6)
                            Text("No hay pagos esperando categoría.").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                            Button("Volver al inicio") { dismiss() }.buttonStyle(WideButtonStyle(.lima)).padding(.top, 14)
                            Spacer()
                        }
                        .frame(maxWidth: .infinity)
                    } else {
                        ScrollView {
                            VStack(spacing: 14) {
                                Text("Pagos de Apple Pay que llegaron solos. Confirma la categoría y Dipper la recordará para ese comercio.")
                                    .font(DipperFont.text(16)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, -2)
                                ForEach(Array(response.items.enumerated()), id: \.element.id) { idx, item in
                                    Group { if let r = resolved[item.id] { resolvedCard(item, r) }
                                    else { PendingCardView(item: item, response: response, path: $path) { confirmed in
                                        resolved[item.id] = Resolved(category: response.categories.first { $0.id == confirmed.categoryId }, remember: confirmed.remember,
                                                                      appliedIds: confirmed.appliedIds, byUser: true, parent: nil)
                                        for a in confirmed.appliedIds where a != item.id {
                                            resolved[a] = Resolved(category: response.categories.first { $0.id == confirmed.categoryId }, remember: true, appliedIds: [], byUser: false, parent: item.id)
                                        }
                                    } } }.staggerIn(idx)
                                }
                            }
                        }
                        .scrollIndicators(.hidden).edgeToEdgeScroll()
                    }
                } else if let error { ErrorText(error) } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
            }
        }
        .task { await load() }
        .onAppear { if response != nil, resolved.isEmpty { Task { await load() } } }   // al volver de guardar una tarjeta
    }

    private func load() async {
        do { response = try await data.loadPending(); error = nil } catch { if response == nil { self.error = error.localizedDescription } }
    }

    /// Tras confirmar: franja del color de la categoría, círculo tinta con check, "Comercio → Categoría · recordado" y Deshacer. Entra con rebote.
    private func resolvedCard(_ item: PendingItem, _ r: Resolved) -> some View {
        HStack(spacing: 12) {
            Circle().fill(Theme.ink).frame(width: 34, height: 34).overlay(IconView(.check, size: 16).foregroundStyle(Theme.onInk))
            Text("\(item.merchant) → \(r.category?.name ?? "tu categoría")\(r.remember && r.byUser ? " · recordado" : "")")
                .font(DipperFont.label(16)).foregroundStyle(Theme.ink).lineLimit(2)
            Spacer(minLength: 8)
            if r.byUser { LinkU("Deshacer", size: 14) { Task { await undo(item, r) } } }
        }
        .padding(14)
        .background(Color(hexString: r.category?.color ?? "#CDF56B"), in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        .papel()
        .stickIn()
    }

    private func undo(_ item: PendingItem, _ r: Resolved) async {
        do {
            let others = r.appliedIds.filter { $0 != item.id }
            try await data.undoPending(item.id, forgetRule: r.remember, appliedIds: others)
            resolved[item.id] = nil
            for a in others { resolved[a] = nil }
        } catch { self.error = error.localizedDescription }
    }
}

struct Confirmed { let categoryId: Int; let remember: Bool; let appliedIds: [Int] }

private struct PendingCardView: View {
    let item: PendingItem
    let response: PendingResponse
    @Binding var path: [Route]
    let onConfirmed: (Confirmed) -> Void
    @Environment(DataStore.self) private var data

    @State private var categoryId: Int?
    @State private var cardId: Int?
    @State private var remember = true
    @State private var name: String
    @State private var editing = false
    @State private var busy = false
    @State private var error = ""

    init(item: PendingItem, response: PendingResponse, path: Binding<[Route]>, onConfirmed: @escaping (Confirmed) -> Void) {
        self.item = item; self.response = response; self._path = path; self.onConfirmed = onConfirmed
        _name = State(initialValue: item.merchant)
        _cardId = State(initialValue: item.cardCheck ? item.cardId : nil)
        _categoryId = State(initialValue: nil)
    }

    private var suggested: DipperKit.Category? { response.categories.first { $0.id == item.suggestedCategoryId } }
    private var sortedCategories: [DipperKit.Category] {
        response.categories.sorted { ($0.id == item.suggestedCategoryId ? 0 : 1) < ($1.id == item.suggestedCategoryId ? 0 : 1) }
    }
    private var ready: Bool { categoryId != nil && (!item.cardCheck || cardId != nil) && !editing }
    private var editedName: String? { let n = name.trimmingCharacters(in: .whitespaces); return n != item.merchant && !n.isEmpty ? n : nil }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 8) {
                            Text(name).font(.dipper(17, .heavy)).tracking(-0.2).lineLimit(1)
                            RoundButton(.edit, small: true) { editing.toggle() }
                        }
                        Text("Apple Pay: \(item.merchantRaw)").font(.dipper(12, .semibold)).foregroundStyle(Theme.faint).lineLimit(1)
                        HStack(spacing: 6) {
                            if let c = item.card { Circle().fill(Color(hexString: c.color)).frame(width: 10, height: 10).overlay(Circle().strokeBorder(Theme.ink.opacity(0.3), lineWidth: 1)) }
                            Text("\(Format.when(item.occurredAt))\(item.card.map { " · \($0.name)" } ?? (item.walletCard.map { " · \($0)" } ?? ""))")
                                .font(DipperFont.text(13)).foregroundStyle(Theme.muted).lineLimit(1)
                        }
                    }
                    Spacer()
                    Text(Format.euros(item.amountCents)).font(.dipper(26, .heavy)).tracking(-0.6).minimumScaleFactor(0.6).lineLimit(1)
                }
                if item.isNewCard {
                    Button { path.append(.tarjetaNueva(wallet: item.walletCard ?? "")) } label: {
                        HStack(spacing: 10) {
                            IconView(.card, size: 20)
                            Text("Tarjeta nueva · Guardarla en Dipper").font(DipperFont.label(14))
                            Spacer()
                        }
                        .foregroundStyle(Theme.ink).padding(.horizontal, 15).frame(height: 44)
                        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
                    }.buttonStyle(PressStyle())
                }
                if item.cardCheck {
                    Text("Tienes varias tarjetas con este nombre. ¿Con cuál pagaste?").font(DipperFont.title(14))
                    ScrollView(.horizontal) { HStack(spacing: 8) {
                        ForEach(item.cardOptions) { o in
                            CardChoice(name: o.name, detail: "···· \(o.last4 ?? "")", color: o.color, selected: cardId == o.id) { cardId = o.id }
                        }
                    }.padding(.vertical, 3) }.scrollIndicators(.hidden)
                }
            }
            .foregroundStyle(Theme.ink)
            .padding(EdgeInsets(top: 18, leading: 18, bottom: 14, trailing: 18))

            VStack(alignment: .leading, spacing: 0) {
                if editing { nameEditor } else { categoryPicker }
                if !error.isEmpty { ErrorText(error).padding(.top, 8) }
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Theme.surface2).padding(.horizontal, 2)
        }
        .padding(.bottom, 2)
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    private var categoryPicker: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(suggested.map { "Sugerida: \($0.name)" } ?? "¿En qué categoría va?").font(DipperFont.label(13)).foregroundStyle(Theme.muted)
            ChipGrid {
                ForEach(sortedCategories) { c in
                    ChoiceChip(c.name, selected: categoryId == c.id, suggested: c.id == item.suggestedCategoryId) { categoryId = c.id }
                }
            }
            .padding(.top, 9)
            HStack(spacing: 12) {
                LimaSwitch(isOn: $remember)
                Text("Recordar este comercio").font(DipperFont.label(14)).foregroundStyle(Theme.ink)
                Spacer()
            }
            .padding(.top, 20)
            Button { Task { await confirm() } } label: { Text("Confirmar") }.buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(!ready).padding(.top, 8)
        }
    }

    private var nameEditor: some View {
        MerchantEditor(name: $name, original: item.merchant, raw: nil, merchants: response.merchants,
                       onPick: { m in if let k = m.categoryId, categoryId == nil { categoryId = k } }, onDone: { editing = false })
    }

    private func confirm() async {
        guard let categoryId else { return }
        busy = true; defer { busy = false }
        do {
            let applied = try await data.confirmPending(item.id, categoryId: categoryId, remember: remember, name: editedName, cardId: item.cardCheck ? cardId : nil)
            onConfirmed(Confirmed(categoryId: categoryId, remember: remember, appliedIds: applied))
        } catch { self.error = error.localizedDescription }
    }
}
