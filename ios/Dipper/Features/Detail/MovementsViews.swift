import SwiftUI
import DipperKit

struct MovimientosView: View {
    let card: Int?
    let category: Int?
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let month = selection.month
        Screen {
            VStack(alignment: .leading, spacing: 12) {
                Loadable(cached: { data.cached(month: month, card: card, category: category) },
                         load: { try await data.loadMonth(month, card: card, category: category) }, id: "\(month ?? "")\(card ?? 0)\(category ?? 0)") { m in
                    let title = card.flatMap { m.card($0)?.name } ?? category.flatMap { m.category($0)?.name } ?? "Todos"
                    VStack(alignment: .leading, spacing: 12) {
                        TopBar("Movimientos", onBack: { dismiss() }) { Pill(Format.monthLabel(m.month)) }
                        HStack {
                            Text("\(title) · \(m.charges.count) \(m.charges.count == 1 ? "pago" : "pagos")").font(DipperFont.label(13)).foregroundStyle(Theme.muted)
                            Spacer()
                            Text(Format.euros(m.chargesTotalCents)).font(DipperFont.title(17)).foregroundStyle(Theme.ink)
                        }
                        ScrollView {
                            if m.charges.isEmpty {
                                Text("No hay pagos este mes.").font(DipperFont.body(15)).foregroundStyle(Theme.muted).padding(.top, 40)
                            } else {
                                ChargeList(m.charges) { c in
                                    Button { path.append(.pago(c.id)) } label: {
                                        ChargeRow(c, category: m.category(c.categoryId), card: m.card(c.cardId), mode: category != nil ? .card : .category)
                                    }.buttonStyle(.plain)
                                }
                            }
                        }
                        .scrollIndicators(.hidden)
                    }
                }
            }
        }
    }
}

struct HistorialView: View {
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 12) {
                TopBar("Historial", onBack: { dismiss() })
                Loadable(cached: { data.history }, load: { try await data.loadHistory() }) { h in
                    ScrollView {
                        if h.charges.isEmpty {
                            Text("Aún no hay pagos registrados.").font(DipperFont.body(15)).foregroundStyle(Theme.muted).padding(.top, 40)
                        } else {
                            ChargeList(h.charges, key: { $0.createdAt }) { c in
                                Button { path.append(.pago(c.id)) } label: {
                                    ChargeRow(c, category: h.categories.first { $0.id == c.categoryId }, card: h.cards.first { $0.id == c.cardId }, mode: .history)
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
            }
        }
    }
}

/// Pago, solo lectura (la edición llega en la Fase 3).
struct PagoView: View {
    let id: Int
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 16) {
                TopBar("Pago", onBack: { dismiss() })
                Loadable(cached: { nil }, load: { try await data.loadCharge(id) }) { d in
                    let c = d.charge
                    let cat = d.categories.first { $0.id == c.categoryId }
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            VStack(alignment: .leading, spacing: 6) {
                                Text(Format.euros(c.amountCents)).font(.system(size: 52, weight: .heavy)).tracking(-1.5).minimumScaleFactor(0.6).lineLimit(1)
                                Text(c.merchant).font(DipperFont.title(22)).lineLimit(2)
                                if c.isApplePay, let raw = c.merchantRaw { Text("Apple Pay: \(raw)").font(DipperFont.body(13)).foregroundStyle(Theme.faint) }
                                Text("\(Format.when(c.occurredAt))\(d.card.map { " · \($0.name) ···· \($0.last4 ?? "")" } ?? " · Efectivo")")
                                    .font(DipperFont.body(15)).foregroundStyle(Theme.muted)
                            }
                            .foregroundStyle(Theme.ink)
                            .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
                            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).stroke(Theme.line, lineWidth: Theme.lineWidth))

                            if let concept = c.concept, !concept.isEmpty { SectionLabel("Concepto"); Text(concept).font(DipperFont.body(16)).foregroundStyle(Theme.ink) }
                            SectionLabel("Categoría")
                            HStack(spacing: 10) { CategoryCircle(cat, size: 36); Text(cat?.name ?? "Sin categoría").font(DipperFont.title(16)).foregroundStyle(Theme.ink) }
                            if c.isPending { Pill("Por revisar") }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
            }
        }
    }
}
