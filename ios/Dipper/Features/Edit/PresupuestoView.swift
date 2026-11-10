import SwiftUI
import DipperKit

struct PresupuestoView: View {
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let month = selection.month
        Screen {
            Loadable(cached: { data.cached(month: month) }, load: { try await data.loadMonth(month) }, id: month ?? "now") { m in
                PresupuestoForm(m: m, onBack: { dismiss() })
            }
        }
    }
}

private struct PresupuestoForm: View {
    let m: MonthResponse
    let onBack: () -> Void
    @Environment(DataStore.self) private var data
    @State private var total: Int
    @State private var perCategory: [Int: Int]
    @State private var sheet: Target?
    @State private var busy = false
    @State private var error = ""

    enum Target: Identifiable { case total, category(Int); var id: String { switch self { case .total: "t"; case .category(let i): "c\(i)" } } }

    init(m: MonthResponse, onBack: @escaping () -> Void) {
        self.m = m; self.onBack = onBack
        _total = State(initialValue: m.monthlyBudgetCents)
        _perCategory = State(initialValue: Dictionary(uniqueKeysWithValues: m.categories.map { ($0.id, $0.budgetCents) }))
    }

    private var assigned: Int { perCategory.values.reduce(0, +) }
    private var dirty: Bool { total != m.monthlyBudgetCents || m.categories.contains { perCategory[$0.id] != $0.budgetCents } }
    private let max = 100_000_000

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            TopBar("Presupuesto", onBack: onBack) { MonthPill(text: Format.monthLabel(m.month)) }
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    totalBox
                    HStack(spacing: 4) { Text("Por categoría").font(DipperFont.title(17)).foregroundStyle(Theme.ink); Text("· de 10 en 10 €").font(DipperFont.body(13)).foregroundStyle(Theme.muted); Spacer() }.padding(.top, 6)
                    ForEach(m.categories) { c in row(c) }
                    Text("Los meses siguientes copian este reparto.").font(DipperFont.text(13)).foregroundStyle(Theme.muted)
                    if !error.isEmpty { ErrorText(error) }
                }
            }
            .scrollIndicators(.hidden)
            Button { Task { await save() } } label: { Text("Guardar presupuesto") }
                .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(!dirty)
        }
        .dipperSheet(isPresented: Binding(get: { sheet != nil }, set: { if !$0 { sheet = nil } })) { close in
            switch sheet {
            case .total: AmountSheet(title: "Total del mes", close: close) { if let v = $0 { total = Swift.min(v, max) } }
            case .category(let id):
                AmountSheet(title: m.category(id)?.name ?? "Categoría", icon: m.category(id), close: close) { if let v = $0 { perCategory[id] = Swift.min(v, max) } }
            case nil: EmptyView()
            }
        }
    }

    private var totalBox: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Total del mes").font(DipperFont.body(14)).foregroundStyle(Theme.muted)
            HStack {
                counterButton(.minus) { total = Swift.max(0, total - 5000) }
                Spacer()
                Button { sheet = .total } label: {
                    HStack(alignment: .lastTextBaseline, spacing: 4) { Text(Format.eurosInt(total)).font(.dipper(56, .heavy)).tracking(-2.2).contentTransition(.numericText()).animation(.snappy, value: total); Text("€").font(.dipper(26, .bold)) }.foregroundStyle(Theme.ink).minimumScaleFactor(0.6).lineLimit(1)
                }
                Spacer()
                counterButton(.plus) { total = Swift.min(max, total + 5000) }
            }
            SegmentBar(fraction: total > 0 ? Double(assigned) / Double(total) : 0).padding(.top, 16)
            Text(assigned > total ? "Te pasas \(Format.eurosInt(assigned - total)) € del total"
                 : assigned == total ? "Todo asignado" : "\(Format.eurosInt(total - assigned)) € sin asignar")
                .font(DipperFont.title(15)).foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 31)
                .background(Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                .frame(maxWidth: .infinity).padding(.top, 10)
        }
        .padding(.horizontal, 18).padding(.top, 14).padding(.bottom, 14)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    private func row(_ c: DipperKit.Category) -> some View {
        let value = perCategory[c.id] ?? 0
        return HStack(spacing: 10) {
            CategoryCircle(c, size: 38)
            VStack(alignment: .leading, spacing: 1) {
                Text(c.name).font(DipperFont.label(16)).foregroundStyle(Theme.ink)
                let over = (c.spentCents ?? 0) > value
                Text("gastado \(Format.eurosInt(c.spentCents ?? 0)) €").font(over ? DipperFont.label(13) : DipperFont.text(13)).foregroundStyle(over ? Theme.danger : Theme.muted)
            }
            Spacer()
            counterButton(.minus, size: 38) { perCategory[c.id] = Swift.max(0, value - 1000) }
            Button { sheet = .category(c.id) } label: {
                Text(Format.eurosInt(value)).font(DipperFont.title(17)).foregroundStyle(Theme.ink).frame(minWidth: 52)
                    .contentTransition(.numericText()).animation(.snappy, value: value)
            }
            counterButton(.plus, size: 38) { perCategory[c.id] = Swift.min(max, value + 1000) }
        }
        .padding(.leading, 12).padding(.trailing, 10).padding(.vertical, 8)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    /// Contador − / + (no es una acción: fondo --bg).
    private func counterButton(_ icon: Icon, size: CGFloat = 48, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            IconView(icon, size: 20).foregroundStyle(Theme.ink).frame(width: size, height: size).background(Theme.bg, in: Circle())
        }
        .buttonStyle(PressStyle())
    }

    private func save() async {
        busy = true; defer { busy = false }
        do { try await data.saveBudget(monthlyCents: total, perCategory: m.categories.map { ($0.id, perCategory[$0.id] ?? 0) }); onBack() }
        catch { self.error = error.localizedDescription }
    }
}
