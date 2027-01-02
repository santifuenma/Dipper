import SwiftUI
import DipperKit

/// El mes de un vistazo (public/js/views/inicio.js). Todo cabe sin scroll: las categorías ocupan el alto que queda.
struct InicioView: View {
    @Binding var path: [Route]
    let go: (Seccion) -> Void
    @Environment(DataStore.self) private var data
    @Environment(MonthSelection.self) private var selection

    var body: some View {
        let month = selection.month
        Loadable(cached: { data.cached(month: month) }, load: { try await selection.load(data, month: month, filter: nil) }, id: month ?? "now") { m in
            InicioContent(m: m, path: $path, go: go)
        }
        .frame(maxHeight: .infinity)
        .background(Theme.bg.ignoresSafeArea())
        .detrasDeLasOlas()
    }
}

/// ‹ mes ›: el de otro año, "oct 2025"; el siguiente se apaga en el último mes que se puede ver.
struct MonthNav: View {
    let month: String
    let latest: String
    let onStep: (Int) -> Void
    var body: some View {
        HStack(spacing: 2) {
            Button { onStep(-1) } label: { IconView(.back).frame(width: 44, height: 44) }.padding(.leading, -12).accessibilityLabel("Mes anterior")
            Text(Format.monthTitle(month)).font(DipperFont.title(20)).tracking(-0.3).lineLimit(1).fixedSize()
            Button { onStep(1) } label: { IconView(.forward).frame(width: 44, height: 44) }
                .disabled(month >= latest).opacity(month >= latest ? 0.25 : 1).accessibilityLabel("Mes siguiente")
        }
        .foregroundStyle(Theme.ink).buttonStyle(PressStyle())
    }
}

private struct SideWidthKey: PreferenceKey {
    static var defaultValue: CGFloat { 0 }
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = max(value, nextValue()) }
}

private struct InicioContent: View {
    let m: MonthResponse
    @Binding var path: [Route]
    let go: (Seccion) -> Void
    @Environment(MonthSelection.self) private var selection
    @Environment(DataStore.self) private var data
    @Environment(SessionStore.self) private var session
    @Environment(ExpenseQueue.self) private var gastos
    @Environment(\.abrirGasto) private var abrirGasto
    @State private var fanOpen = false
    @State private var tilesOpen = false
    /// Hacia dónde se acaba de pasar de mes: el contenido entra desde ese lado.
    @State private var turned: CGFloat = 1
    @State private var sideWidth: CGFloat = 0
    @State private var showPlan = false
    @State private var error = ""
    @State private var quiet: ApplePayStatus?
    @AppStorage("dipper_parado") private var quietSeen = 0.0
    @AppStorage("dipper_recorte") private var planSeen = ""

    private var gap: CGFloat { Pantalla.alto <= 720 ? 2 : 8 }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                MonthNav(month: m.month, latest: m.latest) { n in
                    fold()
                    turned = CGFloat(n)
                    selection.step(from: m.month, by: n, current: m.current)
                }
                Spacer(minLength: 0)
                RoundButton(.gear, dashed: true) { fold(); path.append(.ajustes) }.accessibilityLabel("Ajustes")
            }
            .frame(height: 44)
            Text(m.label()).font(DipperFont.body(15)).foregroundStyle(Theme.muted).lineLimit(1)
                .frame(height: 32).padding(.top, -8).cambioDeMes(m.month, turned, 0)
            total.cambioDeMes(m.month, turned, 1)
            summary.padding(.top, 4)
            SegmentBar(fraction: Double(m.segments) / 20, turn: m.month).padding(.top, 10)
            Abanico(m: m, open: $fanOpen, unfolding: { tilesOpen = false }, path: $path)
                .padding(.horizontal, -20).padding(.top, gap).cambioDeMes(m.month, turned, 2)
            strip
            Recuadros(m: m, open: $tilesOpen, unfolding: { fanOpen = false }, error: $error, path: $path)
                .padding(.top, 4 + gap).cambioDeMes(m.month, turned, 3)
            if !error.isEmpty { ErrorText(error).frame(maxWidth: .infinity) }
        }
        .padding(.horizontal, 20).frame(maxWidth: 480).frame(maxWidth: .infinity)
        // Tocar fuera de las tarjetas o las categorías abiertas las vuelve a plegar.
        .contentShape(Rectangle()).onTapGesture { fold() }
        .onAppear { selection.shown = m.bigCents }
        .onChange(of: m.bigCents) { _, new in selection.shown = new }
        .dipperSheet(isPresented: $showPlan) { close in PlanSheet(m: m, close: close) { close(); go(.presupuesto) } }
        .task(id: m.pendingCount) { if m.isCurrent { await Notifier.setBadge(m.pendingCount) } }
        .task {
            if let s = try? await data.loadApplePayStatus(), s.state == "quiet" { quiet = s }
        }
        .task(id: planKey) { await announcePlan() }
    }

    private func fold() { fanOpen = false; tilesOpen = false }

    // MARK: Cifra grande y lo de al lado

    /// Lo que queda. La etiqueta del recorte va justo encima del enlace de la derecha y con su mismo ancho; si la cifra la tocara, se encoge.
    private var total: some View {
        let size = min(92, Pantalla.dvh(10.8)), value = m.bigCents
        return HStack(alignment: .bottom, spacing: 8) {
            Button { fold(); go(.historial) } label: {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    // Por el camino, euros enteros; el valor justo, al llegar.
                    CountUp(value, from: selection.shown, duration: 0.65) { c in Format.eurosInt(c == value ? c : c / 100 * 100) }
                        .font(.dipper(size, .heavy)).tracking(-size * 0.038).lineLimit(1).minimumScaleFactor(0.5)
                    Text("€").font(.dipper(38, .bold))
                }
                .foregroundStyle(Theme.ink).frame(height: size * 0.9)
            }
            .buttonStyle(PressStyle()).accessibilityHint("Ver los pagos del mes")
            Spacer(minLength: 0)
            if let label = m.planLabel {
                Button { showPlan = true } label: {
                    ViewThatFits(in: .horizontal) {
                        planPill(label, icon: true)
                        planPill(label, icon: false)
                    }
                    .frame(width: sideWidth > 0 ? sideWidth : nil, alignment: .trailing).frame(height: 36).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).offset(y: 3)
            }
        }
    }

    private func planPill(_ text: String, icon: Bool) -> some View {
        HStack(spacing: 4) {
            if icon { IconView(.alert, size: 14) }
            Text(text).font(DipperFont.label(13)).fixedSize()
        }
        .foregroundStyle(Theme.ink).padding(.horizontal, 8).padding(.vertical, 4)
        .frame(minWidth: sideWidth)
        .background(Color(hex: 0xFFC2A1), in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).papel()
    }

    private var summary: some View {
        ViewThatFits(in: .horizontal) { summaryRow(m.sideText); summaryRow(m.sideShort) }
            .frame(minHeight: 22).onPreferenceChange(SideWidthKey.self) { sideWidth = $0 }
    }

    private func summaryRow(_ side: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(m.spentText).font(DipperFont.label(17)).foregroundStyle(Theme.ink).fixedSize()
            Spacer(minLength: 0)
            Button { fold(); go(m.sideIsSavings ? .presupuesto : .comparar) } label: {
                HStack(spacing: 2) { Text(side).font(DipperFont.body(13)); IconView(.chevron, size: 14) }
                    .foregroundStyle(Theme.muted).fixedSize()
                    .background(GeometryReader { Color.clear.preference(key: SideWidthKey.self, value: $0.size.width) })
                    .padding(.vertical, 12).contentShape(Rectangle()).padding(.vertical, -12)
            }
            .buttonStyle(PressStyle())
        }
    }

    // MARK: Una sola franja entre las tarjetas y las categorías: gastos por enviar, sin conexión, por revisar o que no llegan pagos

    @ViewBuilder private var strip: some View {
        let waiting = gastos.items
        if let failed = gastos.failed {
            Franja(icon: .info, text: "Un gasto no se ha podido enviar", action: { fold(); abrirGasto(failed.id) }).padding(.top, 6)
        } else if !waiting.isEmpty {
            Franja(icon: .info, text: "\(waiting.count == 1 ? "1 gasto" : "\(waiting.count) gastos") por enviar · \(Format.euros(waiting.reduce(0) { $0 + $1.body.amountCents }))",
                   action: { fold(); go(.historial) }).padding(.top, 6)
        } else if data.offline {
            Franja(icon: .info, text: "Sin conexión" + (data.dataAt.map { " · datos de \(Format.when($0.timeIntervalSince1970 * 1000))" } ?? "")).padding(.top, 6)
        } else if m.pendingCount > 0 {
            review.padding(.top, 6)
        } else if let quiet, quiet.lastPaymentAt != quietSeen {
            Franja(icon: .info, text: "Hace \(quiet.quietDays ?? 0) días que no llega ningún pago", action: { fold(); path.append(.conectarApplePay) },
                   off: { quietSeen = quiet.lastPaymentAt ?? 0 }).padding(.top, 6)
        }
    }

    private var review: some View {
        Button { fold(); path.append(.porRevisar) } label: {
            HStack(spacing: 10) {
                IconView(.alert)
                Text("\(MonthResponse.count(m.pendingCount)) por revisar").font(DipperFont.title(15)).lineLimit(1)
                Spacer(minLength: 0)
                if let cents = m.pendingCents, cents != 0 { Text("\(Format.eurosInt(cents)) €").font(DipperFont.label(14)).foregroundStyle(Theme.muted) }
                IconView(.chevron, size: 16).foregroundStyle(Theme.muted)
            }
            .foregroundStyle(Theme.ink).padding(.leading, 14).padding(.trailing, 12).frame(height: min(48, max(44, Pantalla.dvh(6.05))))
            .franja()
        }
        .buttonStyle(PressStyle())
    }

    // MARK: El recorte se explica solo la primera vez que una categoría se pasa en el mes

    private var planKey: String {
        guard let plan = m.activePlan else { return "" }
        return ([m.month] + plan.over.map(\.categoryId).sorted().map(String.init)).joined(separator: ":")
    }

    private func announcePlan() async {
        let key = planKey
        guard !key.isEmpty else { return }
        let seen = planSeen.split(separator: ":").map(String.init), now = key.split(separator: ":").map(String.init)
        if seen.first == now.first, now.allSatisfy(seen.contains) { return }
        try? await Task.sleep(for: .seconds(0.7))
        guard !Task.isCancelled, path.isEmpty, !session.shouldOfferFaceId else { return }
        planSeen = key
        showPlan = true
    }
}

/// Franja punteada de 48: un aviso que se puede tocar y, si se deja, quitar.
private struct Franja: View {
    let icon: Icon
    let text: String
    var action: (() -> Void)?
    var off: (() -> Void)?
    var body: some View {
        HStack(spacing: 0) {
            Button { action?() } label: {
                HStack(spacing: 10) {
                    IconView(icon)
                    Text(text).font(DipperFont.label(14)).lineLimit(1)
                    Spacer(minLength: 0)
                }
                .foregroundStyle(Theme.ink).padding(.leading, 14).padding(.trailing, 6).frame(maxHeight: .infinity).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).allowsHitTesting(action != nil)
            if let off { RoundButton(.close, small: true, action: off).padding(.trailing, 6).accessibilityLabel("Quitar este recordatorio") }
        }
        .frame(height: 48).franja()
    }
}

private extension View {
    func franja() -> some View {
        overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
            .contentShape(Rectangle())
    }
    /// Al pasar de mes, esta parte entra desde ese lado (la `i` marca el turno). Al abrir la pantalla no hace nada.
    func cambioDeMes(_ month: String, _ side: CGFloat, _ i: Int) -> some View { modifier(CambioDeMes(month: month, side: side, index: i)) }
}

private struct CambioDeMes: ViewModifier {
    struct Pose { var x: CGFloat = 0, opacity = 1.0 }
    let month: String, side: CGFloat, index: Int
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        if reduce { content } else {
            content.keyframeAnimator(initialValue: Pose(), trigger: month) { view, p in view.offset(x: p.x).opacity(p.opacity) } keyframes: { _ in
                let curve = UnitCurve.bezier(startControlPoint: UnitPoint(x: 0.2, y: 0.9), endControlPoint: UnitPoint(x: 0.3, y: 1))
                let wait = Double(index) * 0.04 + 0.001
                KeyframeTrack(\.x) { MoveKeyframe(side * 48); LinearKeyframe(side * 48, duration: wait); LinearKeyframe(0, duration: 0.42, timingCurve: curve) }
                KeyframeTrack(\.opacity) { MoveKeyframe(0); LinearKeyframe(0, duration: wait); LinearKeyframe(1, duration: 0.42, timingCurve: curve) }
            }
        }
    }
}

/// "Gasta menos este mes": de qué categorías sale lo que se ha pasado (`planSheet`).
private struct PlanSheet: View {
    let m: MonthResponse
    let close: () -> Void
    let toBudget: () -> Void

    var body: some View {
        let late = (m.plan?.uncoveredCents ?? 0) > 0
        let cuts = m.plan?.cuts ?? []
        VStack(alignment: .leading, spacing: 0) {
            SheetTitle(m.planTitle, text: m.planText)
            if !late {
                if !cuts.isEmpty {
                    let height = CGFloat(cuts.count) * (56 + Theme.lineWidth) + Theme.lineWidth, most = Pantalla.dvh(38)
                    Group {
                        if height > most { ScrollView { list(cuts) }.scrollIndicators(.hidden).frame(height: most) } else { list(cuts) }
                    }
                    .background(Theme.surface).clipShape(RoundedRectangle(cornerRadius: 24))
                    .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(Theme.line, lineWidth: Theme.lineWidth)).padding(.top, 16)
                }
                Text("Solo es para este mes. Tu presupuesto no cambia.").font(DipperFont.body(14)).foregroundStyle(Theme.muted)
                    .fixedSize(horizontal: false, vertical: true).padding(.top, 12)
            }
            Button("Entendido", action: close).buttonStyle(WideButtonStyle(.lima)).padding(.top, 16)
            Button("Cambiar el presupuesto", action: toBudget).buttonStyle(WideButtonStyle(.white)).padding(.top, 8)
        }
    }

    private func list(_ cuts: [CutPlan.Part]) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(cuts.enumerated()), id: \.element.categoryId) { i, x in
                if let c = m.category(x.categoryId) {
                    if i > 0 { Theme.lineSoft.frame(height: Theme.lineWidth) }
                    HStack(spacing: 12) {
                        CategoryCircle(c, size: 36)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(c.name).font(DipperFont.label(16)).foregroundStyle(Theme.ink)
                            Text("puedes gastar \(Format.eurosInt(max(0, Format.leftShown(c.limitCents ?? c.budgetCents, c.spent)))) €").font(DipperFont.text(13)).foregroundStyle(Theme.muted)
                        }
                        .lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                        Text("\(Format.eurosInt(-x.cents)) €").font(DipperFont.title(17)).foregroundStyle(Theme.ink).fixedSize()
                    }
                    .padding(.horizontal, 14).frame(height: 56)
                }
            }
        }
        .padding(.vertical, Theme.lineWidth / 2)
    }
}
