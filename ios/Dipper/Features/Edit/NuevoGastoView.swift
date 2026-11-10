import SwiftUI
import DipperKit

/// Nuevo gasto (a mano): sube desde abajo, se cierra con ✕ (a la izquierda, como en la PWA).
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
    @State private var didPickCard = false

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
        if !didPickCard { cardId = m.cards.first?.id; didPickCard = true }
    }

    private var dateMs: Double? {
        switch dateChoice {
        case .today: return nil
        case .yesterday: return Date().addingTimeInterval(-86400).timeIntervalSince1970 * 1000
        case .other:
            var cal = Calendar(identifier: .gregorian); cal.timeZone = Format.tz
            return (cal.date(bySettingHour: 12, minute: 0, second: 0, of: otherDate) ?? otherDate).timeIntervalSince1970 * 1000
        }
    }

    private func field(_ icon: Icon, _ placeholder: String, _ text: Binding<String>) -> some View {
        HStack(spacing: 12) {
            IconView(icon).foregroundStyle(Theme.muted)
            TextField("", text: text, prompt: Text(placeholder).foregroundColor(Theme.faint)).font(.dipper(16, .semibold)).foregroundStyle(Theme.ink)
        }
        .padding(.horizontal, 18).frame(height: 42)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
    }

    private func form(_ m: MonthResponse) -> some View {
        GeometryReader { geo in
            // El teclado reparte el alto que queda (69 por tecla a 874 de alto; mínimo 44).
            let fixed: CGFloat = 44 + 17 + 72 + 10 + (42 + 8 + 42) + 10 + (16 + 7 + 44) + 12 + (16 + 7 + 56) + 12 + (16 + 7 + 40) + 14 + 56 + 24
            let keyH = min(69, max(44, (geo.size.height - fixed - 24) / 4))
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Nuevo gasto") { Color.clear.frame(width: 44, height: 44) }
                    .overlay(alignment: .leading) {
                        Button { dismiss() } label: { IconView(.close).foregroundStyle(Theme.ink).frame(width: 44, height: 44) }
                            .buttonStyle(PressStyle()).offset(x: -12).accessibilityLabel("Cerrar")
                    }
                Text("importe").font(DipperFont.body(14)).foregroundStyle(Theme.muted)
                HStack(alignment: .lastTextBaseline, spacing: 2) {
                    Text(input.text.isEmpty ? "0" : input.display).font(.dipper(72, .heavy)).tracking(-3)
                        .foregroundStyle(Theme.ink).minimumScaleFactor(0.5).lineLimit(1)
                    BlinkingCaret().padding(.leading, 2)
                    Text("€").font(.dipper(34, .bold)).foregroundStyle(Theme.ink).padding(.leading, 4)
                }
                .frame(height: 72, alignment: .bottom)
                VStack(spacing: 8) {
                    field(.store, "¿Dónde? Mercadona, gasolina…", $merchant)
                    field(.edit, "Concepto (opcional)", $concept)
                        .onChange(of: concept) { if concept.count > 80 { concept = String(concept.prefix(80)) } }
                }
                .padding(.top, 10)
                SectionLabel("Categoría").padding(.top, 10)
                ScrollView(.horizontal) { HStack(spacing: 8) {
                    ForEach(m.categories) { c in IconChip(c.name, category: c.icon, selected: categoryId == c.id) { categoryId = c.id } }
                } }.scrollIndicators(.hidden).edgeToEdgeRow().padding(.top, 7)
                SectionLabel("Tarjeta").padding(.top, 12)
                CardChips(cards: m.cards, selected: $cardId).padding(.top, 4)
                SectionLabel("Fecha").padding(.top, 12)
                HStack(spacing: 8) {
                    ForEach(DateChoice.allCases, id: \.self) { c in
                        Button { dateChoice = c } label: {
                            HStack(spacing: 8) {
                                if c == .other { IconView(.calendar, size: 16) }
                                Text(c.rawValue).font(DipperFont.label(14))
                            }
                            .foregroundStyle(dateChoice == c ? Color.white : Theme.ink).padding(.horizontal, 16).frame(height: 40)
                            .background(dateChoice == c ? Theme.ink : Theme.surface, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                        }.buttonStyle(PressStyle())
                    }
                    if dateChoice == .other {
                        DatePicker("", selection: $otherDate, in: Date().addingTimeInterval(-400 * 86400)...Date().addingTimeInterval(86400), displayedComponents: .date)
                            .labelsHidden().environment(\.timeZone, Format.tz).environment(\.locale, Locale(identifier: "es_ES"))
                    }
                }
                .padding(.top, 7)
                if !error.isEmpty { ErrorText(error).padding(.top, 6) }
                Spacer(minLength: 8)
                AmountKeypad(input: $input, keyHeight: keyH)
                Button { Task { await save(m) } } label: { Text("Guardar gasto") }
                    .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(input.cents <= 0 || categoryId == nil).padding(.top, 14)
            }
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

/// Cursor parpadeante tras el importe (4×60, radio 2, tinta).
private struct BlinkingCaret: View {
    @State private var on = true
    var body: some View {
        RoundedRectangle(cornerRadius: 2, style: .continuous).fill(Theme.ink).frame(width: 4, height: 60).opacity(on ? 1 : 0)
            .task { while !Task.isCancelled { try? await Task.sleep(for: .milliseconds(530)); on.toggle() } }
            .accessibilityHidden(true)
    }
}
