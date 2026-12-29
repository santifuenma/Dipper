// Leer un importe escrito como texto. Lo usan el servidor (pagos de Apple Pay) y la pantalla Pago: una sola regla.

// "12,50 €", "€12.50", "1.234,56", "1,234.56", "1.234 €", "-3" -> número
export function parseAmount(raw) {
  if (typeof raw === "number") return raw;
  // Atajos puede escribir el menos como "−" (U+2212) o con guion largo: se trata como un "-" normal.
  // Un punto o coma final es de la moneda ("12,50 kr."), no del número.
  let s = String(raw ?? "")
    .replace(/[−–—]/g, "-")
    .replace(/[^\d.,-]/g, "")
    .replace(/[.,]+$/, "");
  // La contabilidad también escribe las devoluciones con el menos detrás ("20,00-") o entre paréntesis.
  if (/^-?[\d.,]*\d[.,]?-$/.test(s) || /^\s*\(.*\d.*\)\s*$/.test(String(raw))) s = "-" + s.replace(/-/g, "").replace(/[.,]+$/, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    const dec = lastComma > lastDot ? "," : ".";
    const thou = dec === "," ? "." : ",";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (/^-?[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) {
    // Un solo tipo de separador y grupos de tres cifras: son miles ("1.234" = 1234), no decimales.
    s = s.replace(/[.,]/g, "");
  } else {
    s = s.replace(",", ".");
  }
  return parseFloat(s);
}

// El importe trae otra moneda ("$50.00", "50 USD"): Dipper va en euros y no sabe el cambio.
export function foreignCurrency(raw) {
  if (typeof raw !== "string" || /€|\beur(os?)?\b/i.test(raw)) return false;
  return /\p{Sc}|\p{L}{2,}/u.test(raw);
}
