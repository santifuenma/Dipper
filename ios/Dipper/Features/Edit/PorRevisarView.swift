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
            VStack(alignment: .leading, spacing: 12) {
                TopBar("Por revisar", onBack: { dismiss() }) {
                    if open > 0 { Pill("\(open)", fill: Theme.ink).colorScheme(.dark) }
                }
                if let response {
                    if response.items.isEmpty {
                        VStack(spacing: 10) {
                            Spacer()
                            IconView(.check, size: 40).foregroundStyle(Theme.ink)
                            Text("Todo al día").font(DipperFont.title(28)).foregroundStyle(Theme.ink)
                            Text("No hay pagos esperando categoría.").font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                            Spacer()
                        }
                        .frame(maxWidth: .infinity)
                    } else {
                        ScrollView {
                            VStack(spacing: 12) {
                                Text("Pagos de Apple Pay que llegaron solos. Confirma la categoría y Dipper la recordará para ese comercio.")
                                    .font(DipperFont.body(15)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading)
                                ForEach(response.items) { item in
                                    if let r = resolved[item.id] { resolvedCard(item, r) }
                                    else { PendingCardView(item: item, response: response, path: $path) { confirmed in
                                        resolved[item.id] = Resolved(category: response.categories.first { $0.id == confirmed.categoryId }, remember: confirmed.remember,
                                                                      appliedIds: confirmed.appliedIds, byUser: true, parent: nil)
                                        for a in confirmed.appliedIds where a != item.id {
                                            resolved[a] = Resolved(category: response.categories.first { $0.id == confirmed.categoryId }, remember: true, appliedIds: [], byUser: false, parent: item.id)
                                        }
                                    } }
                                }
                            }
                        }
                        .scrollIndicators(.hidden)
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

    private func resolvedCard(_ item: PendingItem, _ r: Resolved) -> some View {
        HStack(spacing: 12) {
            CategoryCircle(r.category, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.merchant).font(DipperFont.title(16)).foregroundStyle(Theme.ink).lineLimit(1)
                Text("Pegado en \(r.category?.name ?? "tu categoría")\(r.byUser ? "" : " · solo")").font(DipperFont.body(13)).foregroundStyle(Theme.muted)
            }
            Spacer()
            Text(Format.euros(item.amountCents)).font(DipperFont.title(17)).foregroundStyle(Theme.ink)
            if r.byUser { LinkU("Deshacer", size: 14) { Task { await undo(item, r) } } }
        }
        .padding(14)
        .background(Theme.surface.opacity(0.7), in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Theme.line, lineWidth: Theme.lineWidth))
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
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 8) {
                            Text(name).font(DipperFont.title(18)).lineLimit(1)
                            RoundButton(.edit, small: true) { editing.toggle() }
                        }
                        Text("Apple Pay: \(item.merchantRaw)").font(DipperFont.body(12)).foregroundStyle(Theme.faint).lineLimit(1)
                        HStack(spacing: 6) {
                            if let c = item.card { Circle().fill(Color(hexString: c.color)).frame(width: 10, height: 10).overlay(Circle().stroke(Theme.ink.opacity(0.3), lineWidth: 1)) }
                            Text("\(Format.when(item.occurredAt))\(item.card.map { " · \($0.name)" } ?? "")").font(DipperFont.body(13)).foregroundStyle(Theme.muted)
                        }
                    }
                    Spacer()
                    Text(Format.euros(item.amountCents)).font(DipperFont.title(26)).minimumScaleFactor(0.6).lineLimit(1)
                }
                if item.isNewCard {
                    Button { path.append(.tarjetaNueva(wallet: item.walletCard ?? "")) } label: {
                        HStack { IconView(.card, size: 18); VStack(alignment: .leading, spacing: 1) {
                            Text("Tarjeta nueva").font(DipperFont.title(15)); Text("Guardarla en Dipper").font(DipperFont.body(13)).foregroundStyle(Theme.muted) }; Spacer(); IconView(.chevron) }
                            .foregroundStyle(Theme.ink).padding(12)
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
                    }.buttonStyle(PressStyle())
                }
                if item.cardCheck {
                    Text("Tienes varias tarjetas con este nombre. ¿Con cuál pagaste?").font(DipperFont.title(14))
                    ScrollView(.horizontal) { HStack(spacing: 8) {
                        ForEach(item.cardOptions) { o in
                            Chip(title: "\(o.name) ····\(o.last4 ?? "")", selected: cardId == o.id, action: { cardId = o.id }) {
                                Circle().fill(Color(hexString: o.color)).frame(width: 12, height: 12).overlay(Circle().stroke(Theme.ink.opacity(0.3), lineWidth: 1))
                            }
                        }
                    } }.scrollIndicators(.hidden)
                }
            }
            .foregroundStyle(Theme.ink)
            .padding(14)

            VStack(alignment: .leading, spacing: 10) {
                if editing { nameEditor } else { categoryPicker }
                if !error.isEmpty { ErrorText(error) }
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Theme.surface2)
        }
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Theme.line, lineWidth: Theme.lineWidth))
    }

    private var categoryPicker: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(suggested.map { "Sugerida: \($0.name)" } ?? "¿En qué categoría va?").font(DipperFont.label(13)).foregroundStyle(Theme.muted)
            FlowLayout(spacing: 8) {
                ForEach(sortedCategories) { c in
                    CategoryChip(category: c, selected: categoryId == c.id) { categoryId = c.id }
                        .overlay(c.id == item.suggestedCategoryId && categoryId != c.id
                                 ? Capsule().stroke(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [3, 3])) : nil)
                }
            }
            Toggle(isOn: $remember) { Text("Recordar este comercio").font(DipperFont.label(15)).foregroundStyle(Theme.ink) }.tint(Theme.lima)
            Button { Task { await confirm() } } label: { Text("Confirmar") }.buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(!ready)
        }
    }

    private var nameEditor: some View {
        VStack(alignment: .leading, spacing: 8) {
            LabeledField(label: "Nombre del comercio", text: $name, placeholder: "Comercio")
            let mine = response.merchants.prefix(12)
            if !mine.isEmpty {
                SectionLabel("Tus comercios")
                FlowLayout(spacing: 8) {
                    ForEach(Array(mine), id: \.name) { m in
                        Chip(title: m.name, selected: name == m.name, action: {
                            name = m.name
                            if let k = m.categoryId, categoryId == nil { categoryId = k }
                        }) { EmptyView() }
                    }
                }
            }
            Button("Listo") { editing = false }.buttonStyle(WideButtonStyle(.white))
        }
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
