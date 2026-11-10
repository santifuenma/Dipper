import SwiftUI
import DipperKit

/// Nuevo gasto (a mano): sube desde abajo, se cierra con ✕.
struct NuevoGastoView: View {
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss

    @State private var info: MonthResponse?
    @State private var input = AmountInput()
    @State private var merchant = ""
    @State private var concept = ""
    @State private var categoryId: Int?
    @State private var cardId: Int?
    @State private var dateChoice = DateChoice.today
    @State private var otherDate = Date()
    @State private var busy = false
    @State private var error = ""
    @State private var saved: Saved?

    enum DateChoice: String, CaseIterable { case today = "Hoy", yesterday = "Ayer", other = "Otra fecha" }
    struct Saved { let category: DipperKit.Category?; let cents: Int; let card: String; let when: String }

    var body: some View {
        Screen {
            if let saved { success(saved) }
            else if let info { form(info) }
            else { ProgressView().frame(maxHeight: .infinity) }
        }
        .task {
            if let m = data.cached() { prepare(m) }
            if let m = try? await data.loadMonth() { prepare(m) }
        }
    }

    private func prepare(_ m: MonthResponse) {
        info = m
        if categoryId == nil { categoryId = m.categories.first?.id }
        if cardId == nil, !didPickCard { cardId = m.cards.first?.id; didPickCard = true }
    }
    @State private var didPickCard = false

    private var dateMs: Double? {
        let now = Date()
        switch dateChoice {
        case .today: return nil
        case .yesterday: return now.addingTimeInterval(-86400).timeIntervalSince1970 * 1000
        case .other:
            var cal = Calendar(identifier: .gregorian); cal.timeZone = Format.tz
            let d = cal.date(bySettingHour: 12, minute: 0, second: 0, of: otherDate) ?? otherDate
            return d.timeIntervalSince1970 * 1000
        }
    }

    private func form(_ m: MonthResponse) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack { Spacer(); RoundButton(.close) { dismiss() } }.frame(height: 44)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(input.display).font(.system(size: 64, weight: .heavy)).tracking(-2).foregroundStyle(input.text.isEmpty ? Theme.faint : Theme.ink)
                    .minimumScaleFactor(0.5).lineLimit(1)
                Text("€").font(.system(size: 30, weight: .bold)).foregroundStyle(Theme.ink)
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    DipperField(icon: .store, placeholder: "¿Dónde? Mercadona, gasolina…", text: $merchant)
                    DipperField(icon: .edit, placeholder: "Concepto (opcional)", text: $concept)
                        .onChange(of: concept) { if concept.count > 80 { concept = String(concept.prefix(80)) } }
                    SectionLabel("Categoría")
                    ScrollView(.horizontal) { HStack(spacing: 8) {
                        ForEach(m.categories) { c in CategoryChip(category: c, selected: categoryId == c.id) { categoryId = c.id } }
                    } }.scrollIndicators(.hidden)
                    SectionLabel("Tarjeta")
                    CardChips(cards: m.cards, selected: $cardId)
                    SectionLabel("Fecha")
                    HStack(spacing: 8) {
                        ForEach(DateChoice.allCases, id: \.self) { c in Chip(title: c.rawValue, selected: dateChoice == c, action: { dateChoice = c }) { EmptyView() } }
                    }
                    if dateChoice == .other {
                        DatePicker("", selection: $otherDate, in: Date().addingTimeInterval(-400 * 86400)...Date().addingTimeInterval(86400), displayedComponents: .date)
                            .labelsHidden().environment(\.timeZone, Format.tz).environment(\.locale, Locale(identifier: "es_ES"))
                    }
                    if !error.isEmpty { ErrorText(error) }
                }
            }
            .scrollIndicators(.hidden)
            AmountKeypad(input: $input)
            Button { Task { await save(m) } } label: { Text("Guardar gasto") }
                .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(input.cents <= 0 || categoryId == nil)
        }
    }

    private func save(_ m: MonthResponse) async {
        guard let categoryId else { return }
        busy = true; defer { busy = false }
        do {
            try await data.createCharge(amountCents: input.cents, merchant: merchant.trimmingCharacters(in: .whitespaces),
                                        concept: concept.trimmingCharacters(in: .whitespaces), categoryId: categoryId, cardId: cardId, dateMs: dateMs)
            saved = Saved(category: m.category(categoryId), cents: input.cents, card: m.card(cardId)?.name ?? "Efectivo",
                          when: dateChoice == .other ? Format.dayFull(dateMs ?? 0) : dateChoice.rawValue.lowercased())
        } catch { self.error = error.localizedDescription }
    }

    private func success(_ s: Saved) -> some View {
        VStack(spacing: 14) {
            Spacer()
            LiquidBox(color: Color(hexString: s.category?.color ?? "#CDF56B"), fraction: 1, radius: 28, borderColor: Theme.line) {
                IconView(.check, size: 56).foregroundStyle(Theme.ink)
            }
            .frame(width: 140, height: 140)
            Text("Pegado en \(s.category?.name ?? "tu categoría")").font(DipperFont.title(28)).foregroundStyle(Theme.ink)
            Text("\(Format.euros(s.cents)) · \(s.card) · \(s.when)").font(DipperFont.body(16)).foregroundStyle(Theme.muted)
            Spacer()
            Button("Añadir otro") { input = AmountInput(); merchant = ""; concept = ""; saved = nil; Task { if let m = try? await data.loadMonth() { prepare(m) } } }
                .buttonStyle(WideButtonStyle(.white))
            Button("Volver al inicio") { dismiss() }.buttonStyle(WideButtonStyle(.lima))
        }
    }
}
