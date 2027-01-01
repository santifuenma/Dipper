import SwiftUI
import CoreText

// Piezas reutilizables de docs/componentes.md. Una sola vez aquí, nunca copiadas en pantallas.
// Fuente: por ahora la del sistema (la PWA usa Bricolage Grotesque; falta incluirla en la app).

public extension Font {
    /// Bricolage Grotesque (fuente variable de la PWA). Si no está registrada, SwiftUI cae a la del sistema.
    static func dipper(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .custom("Bricolage Grotesque", size: size).weight(weight)
    }
}

public enum DipperFont {
    public static func title(_ size: CGFloat = 20) -> Font { .dipper(size, .heavy) }   // 800
    public static func label(_ size: CGFloat = 13) -> Font { .dipper(size, .bold) }     // 700
    public static func body(_ size: CGFloat = 16) -> Font { .dipper(size, .semibold) }  // 600
    public static func text(_ size: CGFloat = 16) -> Font { .dipper(size, .medium) }    // 500

    /// Registra la fuente incluida en la app (llamar una vez al arrancar).
    public static func register(bundle: Bundle = .main) {
        guard let url = bundle.url(forResource: "BricolageGrotesque", withExtension: "ttf") else { return }
        CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
    }
}

/// Todo lo tocable se encoge a 0,96 al pulsar y rebota al soltar.
public struct PressStyle: ButtonStyle {
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.spring(response: 0.4, dampingFraction: 0.55), value: configuration.isPressed)
            .sensoryFeedback(.impact(weight: .light, intensity: 0.6), trigger: configuration.isPressed) { _, pressed in pressed }
    }
}

/// Botón ancho: 56 de alto, radio 28. Lima = principal, blanco = secundaria, oscuro = alternativa fuerte.
public struct WideButtonStyle: ButtonStyle {
    public enum Kind { case lima, white, dark }
    let kind: Kind
    var busy = false
    @Environment(\.isEnabled) private var enabled

    public init(_ kind: Kind = .lima, busy: Bool = false) { self.kind = kind; self.busy = busy }

    public func makeBody(configuration: Configuration) -> some View {
        let fill: Color = !enabled ? Theme.lineSoft : kind == .lima ? Theme.lima : kind == .white ? Theme.surface : Theme.ink
        let text: Color = !enabled ? Theme.faint : kind == .dark ? Theme.onInk : Theme.ink
        configuration.label
            .font(DipperFont.title(18))
            .foregroundStyle(text)
            .frame(maxWidth: .infinity)
            .frame(height: Theme.Size.wideButton)
            .background(fill, in: RoundedRectangle(cornerRadius: 28))
            .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(kind == .dark && enabled ? Theme.ink : Theme.line, lineWidth: Theme.lineWidth))
            .papel(kind == .lima && enabled)
            .opacity(busy ? 0.6 : 1)
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.spring(response: 0.4, dampingFraction: 0.55), value: configuration.isPressed)
            .sensoryFeedback(.impact(weight: .medium, intensity: 0.7), trigger: configuration.isPressed) { _, pressed in pressed && enabled }
            .allowsHitTesting(!busy)
    }
}

/// Botón redondo de 44 (o 30 junto a un texto), blanco con borde; `dashed` para Ajustes y papelera.
public struct RoundButton: View {
    let icon: Icon
    var small = false
    var dashed = false
    var danger = false
    let action: () -> Void

    public init(_ icon: Icon, small: Bool = false, dashed: Bool = false, danger: Bool = false, action: @escaping () -> Void) {
        self.icon = icon; self.small = small; self.dashed = dashed; self.danger = danger; self.action = action
    }

    public var body: some View {
        let d = small ? Theme.Size.roundButtonSmall : Theme.Size.roundButton
        Button(action: action) {
            IconView(icon, size: small ? 14 : 20)
                .foregroundStyle(danger ? .white : Theme.ink)
                .frame(width: d, height: d)
                .background(danger ? Theme.dangerFill : Theme.surface, in: Circle())
                .overlay(Circle().strokeBorder(dashed ? (danger ? Theme.dangerDash : Theme.lineDash) : Theme.line,
                                         style: StrokeStyle(lineWidth: Theme.lineWidth, dash: dashed ? [3, 3] : [])))
        }
        .buttonStyle(PressStyle())
    }
}

/// Barra superior: 44 de alto, volver a la izquierda, título centrado en la pantalla y hueco a la derecha.
public struct TopBar<Trailing: View>: View {
    let title: String
    let onBack: (() -> Void)?
    let trailing: Trailing

    public init(_ title: String, onBack: (() -> Void)? = nil, @ViewBuilder trailing: () -> Trailing) {
        self.title = title; self.onBack = onBack; self.trailing = trailing()
    }

    public var body: some View {
        ZStack {
            Text(title).font(DipperFont.title(20)).tracking(-0.3).foregroundStyle(Theme.ink)
            HStack {
                if let onBack {
                    Button(action: onBack) {
                        IconView(.back).foregroundStyle(Theme.ink).frame(width: 44, height: 44)
                    }
                    .buttonStyle(PressStyle())
                    .offset(x: -12)
                    .accessibilityLabel("Volver")
                }
                Spacer()
                trailing.frame(minWidth: 44, minHeight: 44)
            }
        }
        .frame(height: 44)
    }
}

public extension TopBar where Trailing == EmptyView {
    init(_ title: String, onBack: (() -> Void)? = nil) { self.init(title, onBack: onBack) { EmptyView() } }
}

/// Campo con icono: 54 de alto, radio 16. Con `secure`, botón "Mostrar/Ocultar" a la derecha.
public struct DipperField: View {
    let icon: Icon
    let placeholder: String
    @Binding var text: String
    var secure = false
    @State private var revealed = false
    @FocusState private var focused: Bool

    public init(icon: Icon, placeholder: String, text: Binding<String>, secure: Bool = false) {
        self.icon = icon; self.placeholder = placeholder; self._text = text; self.secure = secure
    }

    public var body: some View {
        HStack(spacing: 12) {
            IconView(icon).foregroundStyle(Theme.muted)
            Group {
                if secure && !revealed { SecureField("", text: $text, prompt: prompt) }
                else { TextField("", text: $text, prompt: prompt) }
            }
            .focused($focused)
            .font(.dipper(17, .semibold))
            .foregroundStyle(Theme.ink)
            if secure {
                Button(revealed ? "Ocultar" : "Mostrar") { revealed.toggle() }
                    .font(DipperFont.label(14)).foregroundStyle(Theme.muted)
            }
        }
        .padding(.horizontal, 16)
        .frame(height: 54)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).strokeBorder(Theme.ink, lineWidth: 2).opacity(focused ? 1 : 0))
    }

    private var prompt: Text { Text(placeholder).foregroundColor(Theme.faint) }
}

/// Enlace subrayado ("Olvidé mi contraseña", "Crear cuenta").
public struct LinkU: View {
    let title: String
    var size: CGFloat = 14
    var color: Color = Theme.ink
    let action: () -> Void
    public init(_ title: String, size: CGFloat = 14, color: Color = Theme.ink, action: @escaping () -> Void) { self.title = title; self.size = size; self.color = color; self.action = action }
    public var body: some View {
        Button(action: action) { Text(title).font(DipperFont.title(size)).underline().foregroundStyle(color) }
            .buttonStyle(PressStyle())
    }
}

/// Tres bolitas de color solapadas (−8) que suben y bajan 3 de forma desfasada (1,6 s), con un anillo de 2 del color de fondo.
/// En el Inicio el del centro es lila (`center`). Con "Reducir movimiento" no se mueven.
public struct Dots: View {
    var size: CGFloat
    var ring: Color
    var colors: [UInt32]
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(size: CGFloat = 20, ring: Color = Theme.surface, center: UInt32 = 0xFFA8D2) {
        self.size = size; self.ring = ring; self.colors = [0xFFC93C, center, 0x98EBC6]
    }

    public var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: reduceMotion)) { ctx in
            let t = ctx.date.timeIntervalSinceReferenceDate
            HStack(spacing: -8) {
                ForEach(0..<3, id: \.self) { i in
                    let phase = (t - Double(i) * 0.25) / 1.6
                    Circle().fill(Color(hex: colors[i])).frame(width: size, height: size)
                        .background(Circle().fill(ring).frame(width: size + 4, height: size + 4))
                        .offset(y: reduceMotion ? 0 : -3 * (1 - cos(phase * 2 * .pi)) / 2)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

/// Nota vacía: recuadro punteado de radio 20, padding 16, texto 15/600 `--muted` centrado.
public struct EmptyNote: View {
    let text: String
    public init(_ text: String) { self.text = text }
    public var body: some View {
        Text(text).font(DipperFont.body(15)).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            .frame(maxWidth: .infinity).padding(16)
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.lineDash, style: StrokeStyle(lineWidth: Theme.lineWidth, dash: [4, 4])))
    }
}

/// Fuerza de la contraseña (solo ayuda visual; el servidor exige 8 caracteres).
public enum PasswordStrength {
    public static let labels = [
        "Mínimo 8 caracteres", "Débil: añade un número y una mayúscula",
        "Va bien: añade un número o una mayúscula", "Buena contraseña", "Muy buena contraseña",
    ]
    // Tomate, mostaza, menta, lima. Pendiente D4: ¿el tomate pasa a ser token de aviso?
    public static let colors: [Color] = [0xFF6B4A, 0xFFC93C, 0x98EBC6, 0xCDF56B].map { Color(hex: $0) }

    public static func score(_ pw: String) -> Int {
        var s = 0
        if pw.count >= 8 { s += 1 }
        if pw.contains(where: \.isNumber) { s += 1 }
        if pw.contains(where: { $0.isUppercase }) { s += 1 }
        if pw.count >= 12 { s += 1 }
        return s
    }
}

public struct PasswordStrengthView: View {
    let password: String
    public init(_ password: String) { self.password = password }
    public var body: some View {
        let sc = PasswordStrength.score(password)
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 4) {
                ForEach(0..<4, id: \.self) { i in
                    RoundedRectangle(cornerRadius: 4).fill(i < sc ? PasswordStrength.colors[max(0, sc - 1)] : Theme.track).frame(height: 8)
                }
            }
            Text(password.isEmpty ? "" : PasswordStrength.labels[sc])
                .font(DipperFont.text(13)).foregroundStyle(Theme.muted).frame(minHeight: 16, alignment: .leading)
        }
    }
}

/// Aviso de error de un formulario.
public struct ErrorText: View {
    let message: String
    public init(_ message: String) { self.message = message }
    public var body: some View {
        Text(message).font(DipperFont.body(14)).foregroundStyle(Theme.danger)
            .frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true)
    }
}

public extension View {
    /// Teclado de correo (solo en iOS; en macOS, donde se prueban los paquetes, no hace nada).
    @ViewBuilder func emailInput() -> some View {
        #if os(iOS)
        self.keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().textContentType(.username)
        #else
        self
        #endif
    }
}


/// Título de sección (17/800 tinta): "Su parte de cada categoría", "Por tarjeta", "Movimientos".
public struct SectionTitle: View {
    let text: String
    public init(_ text: String) { self.text = text }
    public var body: some View { Text(text).font(DipperFont.title(17)).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, alignment: .leading) }
}

/// Interruptor de la guía: pista vacía con borde; encendido, en lima con la bolita de tinta (44×26, bolita de 18).
public struct LimaSwitch: View {
    @Binding var isOn: Bool
    public init(isOn: Binding<Bool>) { self._isOn = isOn }
    public var body: some View {
        Button { withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { isOn.toggle() } } label: {
            Capsule().fill(isOn ? Theme.lima : Color.clear).frame(width: 44, height: 26).contentShape(Capsule())
                .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                .overlay(alignment: isOn ? .trailing : .leading) {
                    Circle().fill(isOn ? Color(Theme.Tokens.ink.light) : Theme.lineDash).frame(width: 18, height: 18).padding(.horizontal, 4)
                }
        }
        .buttonStyle(.plain).accessibilityLabel(isOn ? "Activado" : "Desactivado")
    }
}

/// Ficha de elección: 38 de alto, 14/700, sin icono (categoría de Pago y de Por revisar). Elegida = lima; sugerida = punteada.
public struct ChoiceChip: View {
    let title: String
    let selected: Bool
    var suggested = false
    let action: () -> Void
    public init(_ title: String, selected: Bool, suggested: Bool = false, action: @escaping () -> Void) {
        self.title = title; self.selected = selected; self.suggested = suggested; self.action = action
    }
    public var body: some View {
        Button(action: action) {
            Text(title).font(DipperFont.label(14)).foregroundStyle(Theme.ink).lineLimit(1)
                .frame(maxWidth: .infinity).frame(height: 38)
                .background(selected ? Theme.lima : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(suggested && !selected ? Theme.lineDash : Theme.line,
                                          style: StrokeStyle(lineWidth: Theme.lineWidth, dash: suggested && !selected ? [3, 3] : [])))
                .papel(selected)
        }
        .buttonStyle(PressStyle())
        .bounceOnChange(selected)
        .sensoryFeedback(.selection, trigger: selected)
    }
}

/// Rejilla de dos columnas (hueco 8) para fichas de elección.
public struct ChipGrid<Content: View>: View {
    @ViewBuilder let content: Content
    public init(@ViewBuilder content: () -> Content) { self.content = content() }
    public var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) { content }
    }
}

/// Ficha de tarjeta: 128×56, radio 16, del color de la tarjeta, con nombre 15/800 y "···· 1234" 12/600 (Efectivo: blanca).
public struct CardChoice: View {
    let name: String
    let detail: String
    let color: String?
    let selected: Bool
    /// Ocupa el ancho que le den, para elegirla en una hoja (de dos en dos).
    let wide: Bool
    let action: () -> Void
    public init(name: String, detail: String, color: String?, selected: Bool, wide: Bool = false, action: @escaping () -> Void) {
        self.name = name; self.detail = detail; self.color = color; self.selected = selected; self.wide = wide; self.action = action
    }
    public var body: some View {
        let fg = color.map { CardStyle.fg($0) } ?? Theme.ink
        Button(action: action) {
            VStack(alignment: .leading, spacing: 1) {
                Text(name).font(DipperFont.title(15)).lineLimit(1)
                Text(detail).font(.dipper(12, .semibold)).tracking(1.2).lineLimit(1)
            }
            .foregroundStyle(fg).padding(.horizontal, wide ? 13.5 : 14)
            .frame(maxWidth: wide ? .infinity : 128, alignment: .leading).frame(width: wide ? nil : 128, height: 56, alignment: .leading)
            .background(color.map { Color.tinte($0) } ?? Theme.surface, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(selected && !wide ? Theme.ink : (color.map { CardStyle.border($0) } ?? Theme.line), lineWidth: selected && !wide ? 2.5 : Theme.lineWidth))
            .overlay { if selected && wide { RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.ink, lineWidth: 2).padding(-4) } }
        }
        .buttonStyle(PressStyle())
    }
}

/// Ficha con icono (Nuevo gasto): 44 de alto, 15/700.
public struct IconChip: View {
    let title: String
    let category: String
    let selected: Bool
    let action: () -> Void
    public init(_ title: String, category: String, selected: Bool, action: @escaping () -> Void) {
        self.title = title; self.category = category; self.selected = selected; self.action = action
    }
    public var body: some View {
        Button(action: action) {
            HStack(spacing: 8) { IconView(category: category, size: 20); Text(title).font(DipperFont.label(15)).lineLimit(1) }
                .foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(height: 44)
                .background(selected ? Theme.lima : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(Theme.line, lineWidth: Theme.lineWidth))
                .papel(selected)
        }
        .buttonStyle(PressStyle())
    }
}
