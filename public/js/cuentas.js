// Cuentas al escribir un importe: "27×25÷30" vale 22,50. Primero × y ÷, luego + y −, como siempre. Sin DOM, para poder probarlo
// y pasarlo tal cual a Swift.
const OPS = /[+−×÷]/;
const LAST = /[+−×÷]$/;
export const isSum = (text) => OPS.test(text);

// Lo escrito, en céntimos. El signo del final todavía no cuenta ("60÷" vale 60) y dividir entre cero da 0.
export function calcCents(text) {
  const t = text.replace(LAST, "").split(/([+−×÷])/);
  const num = (s) => parseFloat(s.replace(",", ".")) || 0;
  const sums = [num(t[0])];
  for (let i = 1; i < t.length; i += 2) {
    const n = num(t[i + 1]);
    if (t[i] === "×") sums.push(sums.pop() * n);
    else if (t[i] === "÷") sums.push(sums.pop() / n);
    else sums.push(t[i] === "−" ? -n : n);
  }
  const cents = sums.reduce((a, b) => a + b, 0) * 100;
  return Number.isFinite(cents) ? Math.round(Number(cents.toFixed(4))) || 0 : 0; // toFixed: 0,1 + 0,2 no es exacto en binario
}

// La cuenta, para leerla: "1234,5×2" -> "1.234,5 × 2"
export const sumShown = (text) =>
  text
    .split(/([+−×÷])/)
    .map((p) => (OPS.test(p) ? ` ${p} ` : p.replace(/^\d+/, (n) => n.replace(/\B(?=(\d{3})+(?!\d))/g, "."))))
    .join("")
    .trim();

// Lo que queda escrito tras pulsar una tecla: cifra, ",", "del" o un signo (cambia el que hubiera al final).
export function pressKey(text, k, maxLength = 6) {
  if (k === "del") return text.slice(0, -1);
  if (OPS.test(k)) return text === "" || (text.length > 22 && !LAST.test(text)) ? text : text.replace(/[+−×÷,]$/, "") + k;
  const n = text.match(/[^+−×÷]*$/)[0]; // el número que se está escribiendo
  const before = text.slice(0, text.length - n.length);
  if (text.length > 24) return text;
  if (k === ",") return n.includes(",") ? text : before + (n || "0") + ",";
  const i = n.indexOf(",");
  if (i >= 0 ? n.length - i > 2 : n !== "0" && n.length >= maxLength) return text;
  return before + (n === "0" ? k : n + k);
}
