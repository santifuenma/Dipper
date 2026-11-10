import SwiftUI

// Piezas reutilizables de docs/componentes.md. Una sola vez aquí, nunca copiadas en pantallas.
// Fuente: por ahora la del sistema (la PWA usa Bricolage Grotesque; falta incluirla en la app).

public enum DipperFont {
    public static func title(_ size: CGFloat = 20) -> Font { .system(size: size, weight: .heavy) }   // 800
    public static func label(_ size: CGFloat = 13) -> Font { .system(size: size, weight: .bold) }     // 700
    public static func body(_ size: CGFloat = 16) -> Font { .system(size: size, weight: .semibold) }  // 600
    public static func text(_ size: CGFloat = 16) -> Font { .system(size: size, weight: .medium) }    // 500
}

/// Todo lo tocable se encoge a 0,96 al pulsar y rebota al soltar.
public struct PressStyle: ButtonStyle {
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.spring(response: 0.4, dampingFraction: 0.55), value: configuration.isPressed)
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
        let fill: Color = !enabled ? Theme.ink.opacity(0.08) : kind == .lima ? Theme.lima : kind == .white ? Theme.surface : Theme.ink
        let text: Color = !enabled ? Theme.ink.opacity(0.4) : kind == .dark ? .white : Theme.ink
        configuration.label
            .font(DipperFont.title(18))
            .foregroundStyle(text)
            .frame(maxWidth: .infinity)
            .frame(height: Theme.Size.wideButton)
            .background(fill, in: RoundedRectangle(cornerRadius: 28))
            .overlay(RoundedRectangle(cornerRadius: 28).stroke(Theme.line, lineWidth: Theme.lineWidth))
            .opacity(busy ? 0.6 : 1)
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.spring(response: 0.4, dampingFraction: 0.55), value: configuration.isPressed)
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
                .background(danger ? Theme.danger : Theme.surface, in: Circle())
                .overlay(Circle().stroke(dashed ? (danger ? Theme.dangerDash : Theme.lineDash) : Theme.line,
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
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(Theme.ink)
            if secure {
                Button(revealed ? "Ocultar" : "Mostrar") { revealed.toggle() }
                    .font(DipperFont.label(14)).foregroundStyle(Theme.muted)
            }
        }
        .padding(.horizontal, 16)
        .frame(height: 54)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.small))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).stroke(Theme.line, lineWidth: Theme.lineWidth))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small).stroke(Theme.ink, lineWidth: 2).opacity(focused ? 1 : 0))
    }

    private var prompt: Text { Text(placeholder).foregroundColor(Theme.faint) }
}

/// Enlace subrayado ("Olvidé mi contraseña", "Crear cuenta").
public struct LinkU: View {
    let title: String
    var size: CGFloat = 14
    let action: () -> Void
    public init(_ title: String, size: CGFloat = 14, action: @escaping () -> Void) { self.title = title; self.size = size; self.action = action }
    public var body: some View {
        Button(action: action) { Text(title).font(DipperFont.title(size)).underline().foregroundStyle(Theme.ink) }
            .buttonStyle(PressStyle())
    }
}

/// Tres bolitas de color.
public struct Dots: View {
    var size: CGFloat = 20
    public init(size: CGFloat = 20) { self.size = size }
    public var body: some View {
        HStack(spacing: -8) {
            ForEach([0xFFC93C, 0xFFA8D2, 0x98EBC6], id: \.self) { c in
                Circle().fill(Color(hex: UInt32(c))).frame(width: size, height: size)
                    .overlay(Circle().stroke(Theme.ink.opacity(0.3), lineWidth: 1))
            }
        }
        .accessibilityHidden(true)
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
            HStack(spacing: 6) {
                ForEach(0..<4, id: \.self) { i in
                    Capsule().fill(i < sc ? PasswordStrength.colors[max(0, sc - 1)] : Theme.ink.opacity(0.14)).frame(height: 6)
                }
            }
            Text(password.isEmpty ? "" : PasswordStrength.labels[sc])
                .font(DipperFont.body(13)).foregroundStyle(Theme.muted).frame(minHeight: 16, alignment: .leading)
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
