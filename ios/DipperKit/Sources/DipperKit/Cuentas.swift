import Foundation

/// Cuentas al escribir un importe: "27×25÷30" vale 22,50. Primero × y ÷, luego + y −, como siempre.
/// Son las mismas reglas que public/js/cuentas.js: si cambia una, cambia la otra.
public enum Cuentas {
    public static let signs: [Character] = ["+", "−", "×", "÷"]
    static func isSign(_ c: Character?) -> Bool { c.map(signs.contains) ?? false }

    /// ¿Hay algún signo escrito?
    public static func isSum(_ text: String) -> Bool { text.contains(where: signs.contains) }

    /// Números y signos por separado: "27×2" → ["27", "×", "2"].
    private static func parts(_ text: String) -> [String] {
        var out = [""]
        for c in text {
            if isSign(c) { out += [String(c), ""] } else { out[out.count - 1].append(c) }
        }
        return out
    }

    /// Lo escrito, en céntimos. El signo del final todavía no cuenta ("60÷" vale 60) y dividir entre cero da 0.
    public static func cents(_ text: String) -> Int {
        let t = parts(isSign(text.last) ? String(text.dropLast()) : text)
        func num(_ s: String) -> Double { Double((s.hasSuffix(",") ? String(s.dropLast()) : s).replacingOccurrences(of: ",", with: ".")) ?? 0 }
        var sums = [num(t[0])]
        for i in stride(from: 1, to: t.count, by: 2) {
            let n = num(t[i + 1])
            switch t[i] {
            case "×": sums[sums.count - 1] *= n
            case "÷": sums[sums.count - 1] /= n
            case "−": sums.append(-n)
            default: sums.append(n)
            }
        }
        let cents = sums.reduce(0, +) * 100
        // Dos redondeos: 0,1 + 0,2 no es exacto en binario. El tope evita salirse de Int con cuentas enormes.
        guard cents.isFinite, abs(cents) < 1e15 else { return 0 }
        return Int(((cents * 10000).rounded() / 10000 + 0.5).rounded(.down))
    }

    /// La cuenta, para leerla: "1234,5×2" → "1.234,5 × 2"
    public static func shown(_ text: String) -> String {
        parts(text).map { isSign($0.first) ? " \($0) " : grouped($0) }.joined().trimmingCharacters(in: .whitespaces)
    }

    /// Un número a medio escribir, con punto de miles: "1234," → "1.234,"
    static func grouped(_ number: String) -> String {
        let p = number.split(separator: ",", omittingEmptySubsequences: false)
        guard let whole = p.first, let n = Int(whole) else { return number }
        return Format.thousands(n) + (p.count > 1 ? "," + p[1] : "")
    }

    /// Lo que queda escrito tras pulsar una cifra, "," o un signo (cambia el que hubiera al final).
    public static func press(_ text: String, _ key: Character, maxLength: Int = 6) -> String {
        if isSign(key) {
            if text.isEmpty || (text.count > 22 && !isSign(text.last)) { return text }
            return (isSign(text.last) || text.last == "," ? String(text.dropLast()) : text) + String(key)
        }
        if text.count > 24 { return text }
        let n = parts(text).last ?? ""   // el número que se está escribiendo
        if key == "," { return n.contains(",") ? text : text + (n.isEmpty ? "0," : ",") }
        if let comma = n.firstIndex(of: ",") {
            if n.distance(from: comma, to: n.endIndex) > 2 { return text }
        } else if n != "0", n.count >= maxLength { return text }
        return (n == "0" ? String(text.dropLast()) : text) + String(key)
    }
}
