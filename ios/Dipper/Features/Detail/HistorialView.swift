import SwiftUI
import DipperKit

/// Pastilla del mes (13/700, 33 de alto, blanca con borde).
struct MonthPill: View {
    let text: String
    var body: some View {
        Text(text).font(DipperFont.label(13)).foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 33)
            .background(Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }
}

/// Solo los pagos de una tarjeta o de una categoría. 0 = los que no tienen.
enum HistorialFilter: Hashable {
    case card(Int), category(Int)
    var card: Int? { if case .card(let id) = self { id } else { nil } }
    var category: Int? { if case .category(let id) = self { id } else { nil } }
}

/// Historial: los pagos del mes, con buscador (en todos los meses) y filtros. Con `only` se abre desde una tarjeta o categoría, como
/// pantalla de detalle, y enseña solo los suyos (public/js/views/historial.js).
struct HistorialView: View {
    let only: HistorialFilter?
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(ExpenseQueue.self) private var gastos
    @Environment(\.abrirGasto) private var abrirGasto
    @Environment(\.dismiss) private var dismiss
    @State private var searching = false
    @State private var text = ""
    @State private var found: Found?
    @State private var error = ""

    private struct Found { let text: String, result: SearchResponse }
    private var query: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        let month = selection.month, filter = only ?? selection.filter
        VStack(alignment: .leading, spacing: 0) {
            if let only { DetailBar(title: title(only, month), onBack: { dismiss() }) { EmptyView() }.padding(.horizontal, 20) }
            Loadable(cached: { data.cached(month: month, card: filter?.card, category: filter?.category) },
                     load: { try await load(month, filter) }, id: Key(month: month, filter: filter)) { m in
                if only != nil {
                    ScrollView { page(m, filter) }.scrollIndicators(.hidden).ignoresSafeArea(.container, edges: .bottom)
                } else {
                    VStack(alignment: .leading, spacing: 0) {
                        topBar(m).padding(.horizontal, 20)
                        SeccionScroll(restart: [AnyHashable(filter), AnyHashable(m.month), AnyHashable(query)]) { page(m, filter) }
                            .scrollIndicators(.hidden).scrollDismissesKeyboard(.immediately)
                    }
                    // El último sin categoría ya la tiene: se vuelve a ver todo.
                    .onChange(of: m.noCategoryCount) { _, n in if n == 0, selection.filter == .category(0) { selection.filter = nil } }
                }
            }
        }
        .frame(maxWidth: 480, maxHeight: .infinity).frame(maxWidth: .infinity)
        .background(Theme.bg.ignoresSafeArea())
        // Se espera a que se deje de escribir; también se repite si cambia algún pago.
        .task(id: Key(text: query, generation: data.generation)) { await search() }
    }

    private struct Key: Hashable { var month: String?, filter: HistorialFilter?, text = "", generation = 0 }

    private func load(_ month: String?, _ filter: HistorialFilter?) async throws -> MonthResponse {
        if only != nil { return try await data.loadMonth(month, card: filter?.card, category: filter?.category) }
        do {
            let m = try await selection.load(data, month: month, filter: filter)
            if query.isEmpty { error = "" }
            return m
        } catch {
            // Si se ha vuelto a lo de antes, se dice por qué.
            if !Task.isCancelled, selection.month != month || selection.filter != filter { self.error = error.localizedDescription }
            throw error
        }
    }

    private func title(_ only: HistorialFilter, _ month: String?) -> String? {
        let m = data.cached(month: month, card: only.card, category: only.category) ?? data.cached(month: month)
        switch only {
        case .card(let id): return id == 0 ? "Sin tarjeta" : m?.card(id)?.name
        case .category(let id): return id == 0 ? "Por revisar" : m?.category(id)?.name
        }
    }

    private func search() async {
        error = ""
        let q = query
        guard !q.isEmpty else { found = nil; return }
        try? await Task.sleep(for: .milliseconds(250))
        guard !Task.isCancelled else { return }
        do {
            let r = try await data.search(q)
            if !Task.isCancelled { found = Found(text: q, result: r) }
        } catch { if !Task.isCancelled { self.error = error.localizedDescription } }
    }

    // MARK: Barra

    @ViewBuilder private func topBar(_ m: MonthResponse) -> some View {
        if searching {
            // La lupa cambia el mes por el campo de buscar; Quitar lo deja como estaba.
            SearchField(text: $text) { text = ""; found = nil; searching = false }
        } else {
            HStack(spacing: 10) {
                MonthNav(month: m.month, latest: m.latest) { selection.step(from: m.month, by: $0, current: m.current) }
                Spacer(minLength: 0)
                RoundButton(.search) { searching = true }.accessibilityLabel("Buscar en todos los meses")
            }
            .frame(height: 44)
        }
    }

    // MARK: Total, filtros y lista

    private func page(_ m: MonthResponse, _ filter: HistorialFilter?) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if !error.isEmpty { ErrorText(error).padding(.top, 10) }
            if let found, !query.isEmpty {
                let r = found.result
                if r.charges.isEmpty {
                    EmptyNote("No hay pagos con «\(found.text)».").padding(.top, 16)
                } else {
                    Total(cents: r.totalCents, text: MonthResponse.count(r.count) + " en todos los meses")
                    // La lista se corta en 200: el total de un día podría faltar.
                    ChargeList(r.charges, categories: r.categories, cards: r.cards, mode: .category) { path.append(.pago($0.id)) }.padding(.top, 6)
                }
            } else {
                monthPage(m, filter)
            }
        }
        .padding(.horizontal, 20).padding(.bottom, only == nil ? 12 : 12 + max(16, Pantalla.insets.bottom))
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private func monthPage(_ m: MonthResponse, _ filter: HistorialFilter?) -> some View {
        // Lo que falta por cobrarse va aparte: no está en el total.
        let upcoming = m.upcoming ?? [], n = m.charges.count
        let missing = upcoming.isEmpty ? "" : "Faltan por cobrarse \(Format.euros(m.upcomingTotalCents ?? 0))"
        if n > 0 || !upcoming.isEmpty {
            Total(cents: m.chargesTotalCents, text: (only == nil ? "" : Format.monthLabel(m.month) + " · ") + (n > 0 ? MonthResponse.count(n) : missing),
                  notes: [n > 0 ? missing : "", filter == nil ? m.compareText() : ""].filter { !$0.isEmpty })
        }
        if only == nil { Filters(m: m) }
        VStack(alignment: .leading, spacing: 0) {
            // Apuntados sin conexión: arriba, hasta que salgan. Al tocar uno se puede corregir o borrar.
            if only == nil, !gastos.items.isEmpty {
                DashedList("Pendiente de enviar", rows: gastos.items.map { x in
                    let c = m.category(x.body.categoryId), b = x.body
                    return .init(category: c, name: [b.concept, b.merchant, c?.name ?? "Gasto"].first { !$0.isEmpty } ?? "Gasto",
                                 sub: "Se enviará al volver la conexión", error: x.error, cents: b.amountCents) { abrirGasto(x.id) }
                })
            }
            if !upcoming.isEmpty { UpcomingList(upcoming, categories: m.categories) { path.append(.pago($0)) } }
            if n > 0 {
                let ofCategory = only?.category.map { $0 != 0 } ?? false
                ChargeList(m.charges, categories: m.categories, cards: m.cards, mode: ofCategory ? .card : .category, totals: true) { path.append(.pago($0.id)) }
            } else if upcoming.isEmpty {
                EmptyNote("No hay pagos en \(Format.monthLabel(m.month)).").padding(.top, 10)
            }
        }
        .padding(.top, 6)
    }
}

/// El total en grande y, debajo, de cuántos pagos es y cómo va respecto al mes anterior.
private struct Total: View {
    let cents: Int
    let text: String
    var notes: [String] = []

    var body: some View {
        // Con sus céntimos; las cifras largas, más pequeñas.
        let amount = cents == 0 ? "0,00" : String(Format.euros(cents).dropLast(2))
        let k: CGFloat = amount.count <= 6 ? 1 : amount.count <= 7 ? 0.88 : amount.count <= 9 ? 0.7 : 0.56
        let size = k * min(58, Pantalla.dvh(8), Pantalla.ancho * 0.145)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: size * 0.1) {
                Text(amount).font(.dipper(size, .heavy)).tracking(-size * 0.045)
                Text("€").font(.dipper(size * 0.5, .bold))
            }
            .foregroundStyle(Theme.ink).lineLimit(1).frame(height: size).accessibilityElement(children: .combine)
            Text(text).font(DipperFont.label(15)).foregroundStyle(Theme.ink).padding(.top, 6)
            if !notes.isEmpty {
                Text(notes.joined(separator: "\n")).font(DipperFont.body(14)).foregroundStyle(Theme.muted).padding(.top, 1)
            }
        }
        .padding(.top, 10)
    }
}

/// Dos filtros: una tarjeta (se elige en una hoja) y los que están sin categoría. Se usa uno u otro.
private struct Filters: View {
    let m: MonthResponse
    @Environment(MonthSelection.self) private var selection
    @State private var choosing = false

    private struct Option: Identifiable { let id: Int?, name: String, cents: Int, color: String? }
    private var cards: [Option] {
        var out = m.cards.filter { ($0.spentCents ?? 0) != 0 || selection.filter == .card($0.id) }.map { Option(id: $0.id, name: $0.name, cents: $0.spentCents ?? 0, color: $0.color) }
        if (m.noCardCents ?? 0) != 0 || selection.filter == .card(0) { out.append(Option(id: 0, name: "Sin tarjeta", cents: m.noCardCents ?? 0, color: nil)) }
        return out
    }

    var body: some View {
        let cards = cards
        let mine = selection.filter?.card.flatMap { id in cards.first { $0.id == id } }
        let pending = m.noCategoryCount ?? 0, onlyPending = selection.filter == .category(0)
        let pickable = cards.count > 1 || mine != nil      // con una sola no hay nada que elegir
        if pickable || pending > 0 {
            HStack(spacing: 8) {
                if pickable {
                    FilterChip(on: mine != nil) { choosing = true } label: {
                        if let mine {
                            Circle().fill(mine.color.map { Color(hexString: $0) } ?? Theme.surface).frame(width: 12, height: 12).overlay(Circle().strokeBorder(Theme.line, lineWidth: 1))
                        } else { IconView(.card, size: 18) }
                        Text(mine?.name ?? "Todas las tarjetas").lineLimit(1)
                    }
                }
                if pending > 0 {
                    FilterChip(on: onlyPending, dashed: true) { selection.filter = onlyPending ? nil : .category(0) } label: {
                        Text("Por revisar · \(pending)").fixedSize()
                    }
                    .layoutPriority(1).accessibilityAddTraits(onlyPending ? .isSelected : [])
                }
            }
            .padding(.top, 14)
            .dipperSheet(isPresented: $choosing) { close in
                let options = [Option(id: nil, name: "Todas", cents: m.totalCents, color: nil)] + cards
                let height = CGFloat((options.count + 1) / 2) * 68, most = Pantalla.dvh(46)
                VStack(alignment: .leading, spacing: 6) {
                    SheetTitle("¿Qué tarjeta?")
                    Group {
                        if height > most { ScrollView { grid(options, mine?.id, close) }.scrollIndicators(.hidden).frame(height: most) } else { grid(options, mine?.id, close) }
                    }
                    .padding(.horizontal, -6)
                }
            }
        }
    }

    private func grid(_ options: [Option], _ selected: Int?, _ close: @escaping () -> Void) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            ForEach(options) { o in
                CardChoice(name: o.name, detail: Format.euros(o.cents), color: o.color, selected: o.id == selected, wide: true) {
                    selection.filter = o.id.map { .card($0) }
                    close()
                }
            }
        }
        .padding(6)
    }
}

/// Ficha de 44; encendida, en lima con borde de tinta.
private struct FilterChip<Label: View>: View {
    let on: Bool
    var dashed = false
    let action: () -> Void
    @ViewBuilder let label: Label
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) { label }
                .font(DipperFont.label(14)).foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 44)
                .background(on ? Theme.lima : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(on ? Theme.ink : dashed ? Theme.lineDash : Theme.line,
                                                style: StrokeStyle(lineWidth: Theme.lineWidth, dash: dashed && !on ? [4, 4] : [])))
                .papel(on)
        }
        .buttonStyle(PressStyle())
    }
}

/// Campo de buscar en la barra, con Quitar. Al salir, el teclado ya está abierto.
private struct SearchField: View {
    @Binding var text: String
    let onClear: () -> Void
    @FocusState private var focused: Bool
    var body: some View {
        HStack(spacing: 10) {
            IconView(.search).foregroundStyle(Theme.muted)
            TextField("", text: $text, prompt: Text("Buscar en cualquier mes").foregroundColor(Theme.faint))
                .font(DipperFont.body(17)).foregroundStyle(Theme.ink).focused($focused).submitLabel(.search).autocorrectionDisabled()
                .onSubmit { focused = false }
                .onChange(of: text) { if text.count > 60 { text = String(text.prefix(60)) } }
                .accessibilityLabel("Buscar en todos los meses")
            Button(action: onClear) { Text("Quitar").font(DipperFont.label(14)).foregroundStyle(Theme.ink).padding(.horizontal, 12).frame(height: 44).contentShape(Rectangle()) }
                .buttonStyle(PressStyle())
        }
        .padding(.leading, 16).padding(.trailing, 8).frame(height: 44)
        .background(Theme.surface, in: Capsule())
        .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        .overlay(Capsule().strokeBorder(Theme.ink, lineWidth: 2).opacity(focused ? 1 : 0))
        .onAppear { focused = true }
    }
}
