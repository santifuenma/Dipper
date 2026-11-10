import SwiftUI
import DipperKit

// MARK: - Tarjetas

struct TarjetasView: View {
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss
    @State private var cards: [Card]?
    @State private var openId: Int?
    @State private var error = ""

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Tarjetas", onBack: { dismiss() })
                ScrollView {
                    LazyVStack(spacing: 10) {
                        ForEach(Array((cards ?? []).enumerated()), id: \.element.id) { i, c in
                            SwipeRow(id: c.id, openId: $openId, onTap: { path.append(.tarjetaForm(c.id)) },
                                     onEdit: { path.append(.tarjetaForm(c.id)) }, onDelete: { Task { await remove(c.id) } }) {
                                CardListRow(card: c)
                            }
                            .staggerIn(i)
                            .transition(.asymmetric(insertion: .opacity, removal: .scale(scale: 0.9).combined(with: .opacity)))
                        }
                        addRow("Añadir tarjeta") { path.append(.tarjetaForm(nil)) }
                        if !error.isEmpty { ErrorText(error) }
                    }
                    .padding(.top, 8)
                }
                .scrollIndicators(.hidden).edgeToEdgeScroll()
            }
        }
        .task { await load() }
        .onAppear { Task { await load() } }
    }

    private func load() async { if let r = try? await data.loadCards() { cards = r.cards } }
    private func remove(_ id: Int) async {
        do { try await data.deleteCard(id); openId = nil; withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) { cards?.removeAll { $0.id == id } } } catch { self.error = error.localizedDescription }
    }
}

/// Fila de la lista de tarjetas: del color de la tarjeta, 96 de alto, nombre arriba y "···· 1234 · Nombre en Wallet" abajo.
struct CardListRow: View {
    let card: Card
    var body: some View {
        let fg = CardStyle.fg(card.color)
        VStack(alignment: .leading) {
            Text(card.name).font(.dipper(17, .heavy)).tracking(-0.2).foregroundStyle(fg)
            Spacer()
            Text("···· \(card.last4 ?? "")" + ((card.walletName ?? "").isEmpty ? "" : "  ·  \(card.walletName!)"))
                .font(.dipper(14, .semibold)).tracking(1.5).foregroundStyle(fg).lineLimit(1)
        }
        .padding(16).frame(maxWidth: .infinity, minHeight: 96, maxHeight: 96, alignment: .leading)
        .background(Color(hexString: card.color), in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(CardStyle.border(card.color), lineWidth: Theme.lineWidth))
    }
}

func addRow(_ title: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        HStack(spacing: 8) { IconView(.plus, size: 18); Text(title).font(DipperFont.title(16)) }
            .foregroundStyle(Theme.ink).frame(maxWidth: .infinity).frame(height: 64)
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
    }
    .buttonStyle(PressStyle())
}

struct TarjetaFormView: View {
    let id: Int?
    var wallet: String = ""
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var last4 = ""
    @State private var walletName = ""
    @State private var color = CardStyle.all[2].bg
    @State private var walletNames: [String] = []
    @State private var loaded = false
    @State private var busy = false
    @State private var error = ""

    private var valid: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && last4.count == 4 }

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 12) {
                TopBar(id == nil ? "Nueva tarjeta" : "Editar tarjeta", onBack: { dismiss() }) {
                    if let id { TrashButton(hint: "Toca otra vez la papelera para borrarla. Sus pagos se conservan.") { Task { await remove(id) } } }
                }
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        PaymentCard(Card(id: 0, name: name.isEmpty ? "Nombre de la tarjeta" : name, last4: last4, walletName: nil, color: color), large: true, height: 140,
                                    digits: "···· " + (last4.isEmpty ? "••••" : last4))
                        LabeledField(label: "Nombre", text: $name, placeholder: "Visa, Revolut…")
                            .onChange(of: name) { if name.count > 22 { name = String(name.prefix(22)) } }
                        LabeledField(label: "Últimos 4 dígitos", help: "Solo guardamos los 4 últimos. Nunca el número completo.", text: $last4, placeholder: "1234", numeric: true)
                            .onChange(of: last4) { last4 = String(last4.filter(\.isNumber).prefix(4)) }
                        LabeledField(label: "Nombre en Wallet", help: "Así reconocemos la tarjeta cuando llega un pago de Apple Pay.", text: $walletName, placeholder: "Opcional")
                        if !walletNames.isEmpty {
                            SectionLabel("Llegaron en tus pagos")
                            FlowLayout(spacing: 8) { ForEach(walletNames, id: \.self) { w in Chip(title: w, selected: walletName == w, action: { walletName = w }) { EmptyView() } } }
                        }
                        SectionLabel("Color")
                        FlowLayout(spacing: 10) {
                            ForEach(CardStyle.all, id: \.bg) { c in
                                Button { color = c.bg } label: {
                                    Circle().fill(Color(hexString: c.bg)).frame(width: 44, height: 44)
                                        .overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                                        .swatchSelected(color == c.bg)
                                }.buttonStyle(.plain).accessibilityLabel(c.name)
                            }
                        }
                        .padding(5)
                        if !error.isEmpty { ErrorText(error) }
                    }
                }
                .scrollIndicators(.hidden)
                Button { Task { await save() } } label: { Text("Guardar tarjeta") }.buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(!valid)
            }
        }
        .task {
            guard !loaded else { return }
            loaded = true
            if wallet != "" { walletName = wallet }
            if let r = try? await data.loadCards() {
                walletNames = r.walletNames ?? []
                if let id, let c = r.cards.first(where: { $0.id == id }) { name = c.name; last4 = c.last4 ?? ""; walletName = c.walletName ?? ""; color = c.color }
            }
        }
    }

    private func save() async {
        busy = true; defer { busy = false }
        do { try await data.saveCard(id: id, name: name.trimmingCharacters(in: .whitespaces), last4: last4, walletName: walletName.trimmingCharacters(in: .whitespaces), color: color); dismiss() }
        catch { self.error = error.localizedDescription }
    }
    private func remove(_ id: Int) async { do { try await data.deleteCard(id); dismiss() } catch { self.error = error.localizedDescription } }
}

// MARK: - Categorías

struct CategoriasView: View {
    @Binding var path: [Route]
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss
    @State private var categories: [DipperKit.Category]?
    @State private var openId: Int?
    @State private var error = ""

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Categorías", onBack: { dismiss() })
                ScrollView {
                    LazyVStack(spacing: 10) {
                        ForEach(Array((categories ?? []).enumerated()), id: \.element.id) { i, c in
                            SwipeRow(id: c.id, openId: $openId, onTap: { path.append(.categoriaForm(c.id)) },
                                     onEdit: { path.append(.categoriaForm(c.id)) }, onDelete: { Task { await remove(c.id) } }) {
                                HStack(spacing: 12) {
                                    CategoryCircle(c, size: 40)
                                    Text(c.name).font(DipperFont.label(16)).foregroundStyle(Theme.ink)
                                    Spacer()
                                    IconView(.chevron).foregroundStyle(Theme.ink)
                                }
                                .padding(.horizontal, 14).frame(height: 63)
                                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
                                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                            }
                            .staggerIn(i)
                            .transition(.asymmetric(insertion: .opacity, removal: .scale(scale: 0.9).combined(with: .opacity)))
                        }
                        addRow("Añadir categoría") { path.append(.categoriaForm(nil)) }
                        if !error.isEmpty { ErrorText(error) }
                    }
                    .padding(.top, 8)
                }
                .scrollIndicators(.hidden).edgeToEdgeScroll()
            }
        }
        .task { await load() }
        .onAppear { Task { await load() } }
    }

    private func load() async { if let c = try? await data.loadCategories() { categories = c } }
    private func remove(_ id: Int) async { do { try await data.deleteCategory(id); openId = nil; withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) { categories?.removeAll { $0.id == id } } } catch { self.error = error.localizedDescription } }
}

struct CategoriaFormView: View {
    let id: Int?
    @Environment(DataStore.self) private var data
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var icon = Choices.categoryIcons[0]
    @State private var color = Choices.categoryColors[0]
    @State private var count = 0
    @State private var loaded = false
    @State private var busy = false
    @State private var error = ""

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: 14) {
                TopBar(id == nil ? "Nueva categoría" : "Editar categoría", onBack: { dismiss() }) {
                    if let id { TrashButton(hint: "Toca otra vez la papelera para borrarla. Sus \(count) pagos volverán a Por revisar.") { Task { await remove(id) } } }
                }
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        LiquidBox(color: Color(hexString: color), fraction: 0.62, radius: 28, borderColor: Theme.line) {
                            VStack(alignment: .leading) {
                                IconView(category: icon, size: 34)
                                Spacer()
                                Text(name.isEmpty ? "Nombre" : name).font(DipperFont.title(30)).opacity(name.isEmpty ? 0.45 : 1).lineLimit(1)
                            }
                            .foregroundStyle(Theme.ink).padding(18).frame(maxWidth: .infinity, minHeight: 140, maxHeight: 140, alignment: .leading)
                        }
                        LabeledField(label: "Nombre", text: $name, placeholder: "Súper, Ocio…")
                            .onChange(of: name) { if name.count > 24 { name = String(name.prefix(24)) } }
                        SectionLabel("Icono")
                        FlowLayout(spacing: 10) {
                            ForEach(Choices.categoryIcons, id: \.self) { k in
                                Button { icon = k } label: {
                                    IconView(category: k, size: 22).foregroundStyle(Theme.ink).frame(width: 44, height: 44)
                                        .background(Theme.surface, in: Circle()).overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                                        .swatchSelected(icon == k)
                                }.buttonStyle(.plain)
                            }
                        }
                        .padding(5)
                        SectionLabel("Color")
                        FlowLayout(spacing: 10) {
                            ForEach(Choices.categoryColors, id: \.self) { c in
                                Button { color = c } label: {
                                    Circle().fill(Color(hexString: c)).frame(width: 44, height: 44).overlay(Circle().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                                        .swatchSelected(color == c)
                                }.buttonStyle(.plain)
                            }
                        }
                        .padding(5)
                        if !error.isEmpty { ErrorText(error) }
                    }
                }
                .scrollIndicators(.hidden)
                Button { Task { await save() } } label: { Text("Guardar categoría") }
                    .buttonStyle(WideButtonStyle(.lima, busy: busy)).disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
        .task {
            guard !loaded else { return }
            loaded = true
            if let id, let c = try? await data.loadCategories().first(where: { $0.id == id }) { name = c.name; icon = c.icon; color = c.color; count = c.charges ?? 0 }
        }
    }

    private func save() async {
        busy = true; defer { busy = false }
        do { try await data.saveCategory(id: id, name: name.trimmingCharacters(in: .whitespaces), icon: icon, color: color); dismiss() }
        catch { self.error = error.localizedDescription }
    }
    private func remove(_ id: Int) async { do { try await data.deleteCategory(id); dismiss() } catch { self.error = error.localizedDescription } }
}
