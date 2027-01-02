const TZ = "Europe/Madrid";
const time = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const shortDay = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });

// Punto de miles siempre (Intl en español no agrupa números de 4 cifras).
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// 123450 -> "1.234,50 €"
export function euros(cents) {
  const abs = Math.abs(Math.round(cents));
  return (cents < 0 ? "−" : "") + thousands(Math.floor(abs / 100)) + "," + String(abs % 100).padStart(2, "0") + " €";
}

// 128450 -> "1.285" (euros redondeados, como en el diseño). Por debajo de 10 €, con sus céntimos: 50 -> "0,50".
export const eurosInt = (cents) => {
  const abs = Math.abs(Math.round(cents));
  const small = abs < 1000 && abs % 100;
  return (cents < 0 ? "−" : "") + (small ? (abs / 100).toFixed(2).replace(".", ",") : thousands(Math.round(abs / 100)));
};

// Lo que se va escribiendo en el teclado, con punto de miles: "1234,5" -> "1.234,5"
export const typedAmount = (text) => {
  const [int, dec] = text.replace("-", "").split(",");
  return (text.startsWith("-") ? "−" : "") + thousands(int) + (dec === undefined ? "" : "," + dec);
};

// Euros enteros, redondeando igual los negativos (devoluciones) que los positivos: Math.round(-12.5) da -12, no -13.
export const wholeEuros = (cents) => Math.sign(cents) * Math.round(Math.abs(cents) / 100) || 0;

// Lo que queda, restado de las cifras redondeadas que se ven: así gastado + queda siempre suma el presupuesto.
export const leftShown = (budgetCents, spentCents) => (wholeEuros(budgetCents) - wholeEuros(spentCents)) * 100;

export const dayKey = (ts) => dayKeyFmt.format(ts);
export const monthKey = (ts) => dayKey(ts).slice(0, 7);
// ¿Se usa la categoría ese mes? Una que terminó en diciembre no sale para un gasto de enero. breaks: [[desde, hasta que vuelve o null], …].
export const inMonth = (c, month) => !(c.breaks || []).some(([from, to]) => from <= month && (!to || month < to));
export const timeOf = (ts) => time.format(ts);

// "hoy", "ayer" o "lun 12 oct"
export function dayLabel(ts) {
  const d = dayKey(ts);
  if (d === dayKey(Date.now())) return "hoy";
  if (d === dayKey(Date.now() - 86400000)) return "ayer";
  return shortDay.format(ts).replace(/\./g, "").replace(",", "");
}

const upper = (text) => text[0].toUpperCase() + text.slice(1);

// "Hoy" / "Ayer" / "Lun 12 oct" para cabeceras de grupo
export const dayTitle = (ts) => upper(dayLabel(ts));

// "hoy · 18:42"
export const when = (ts) => dayLabel(ts) + " · " + timeOf(ts);

// Lo que nombra un gasto: su concepto y, si no tiene, el comercio. placeOf: el comercio, cuando va aparte y se ha puesto.
export const nameOf = (c) => c.concept || c.merchant;
export const placeOf = (c) => (c.concept && !c.noMerchant ? c.merchant : "");

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "2026-10" -> "octubre" (o "octubre 2025" si no es este año)
export function monthLabel(m) {
  const [y, mo] = m.split("-").map(Number);
  const thisYear = Number(monthKey(Date.now()).slice(0, 4));
  return MONTHS[mo - 1] + (y === thisYear ? "" : " " + y);
}

// El mes suelto, como etiqueta: "Octubre", "Octubre 2025". Dentro de una frase va en minúscula (monthLabel).
export const monthTitle = (m) => upper(monthLabel(m));

// "5 de marzo". Con un día que ese mes no tiene, el último.
export const dayOfMonth = (day, month) => {
  const [y, m] = month.split("-").map(Number);
  return `${Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate())} de ${MONTHS[m - 1]}`;
};
export const dateText = (ts) => dayOfMonth(Number(dayKey(ts).slice(8)), monthKey(ts));

// "120 € menos que en noviembre a estas alturas"; vacío si no hay mes anterior con el que comparar.
export function compareText(data, short = false) {
  const p = data.previous;
  if (!p) return "";
  const diff = wholeEuros(data.totalCents) - wholeEuros(p.totalCents);
  const month = MONTHS[Number(p.month.slice(5)) - 1];
  const than = short ? "que en " + month.slice(0, 3) : "que en " + month + (p.sameDay ? " a estas alturas" : "");
  if (!diff) return short ? "igual " + than : "Lo mismo " + than;
  return `${eurosInt(Math.abs(diff) * 100)} € ${diff > 0 ? "más" : "menos"} ${than}`;
}

// "230 € menos", "95 € más" o "" si es lo mismo, con las cifras redondeadas que se ven.
export function changeText(cents, beforeCents) {
  const diff = wholeEuros(cents) - wholeEuros(beforeCents);
  return { diff, text: diff ? `${eurosInt(Math.abs(diff) * 100)} € ${diff > 0 ? "más" : "menos"}` : "" };
}

// Lo mismo en dos trozos, para la pastilla de Historial y Comparar: { more, amount: "230 € menos", than: "que en noviembre a día 12" }.
// null si no hay con qué comparar o es pronto: los primeros días, un solo recibo que cambie de día da una diferencia que engaña.
export const COMPARE_FROM = 7;
export function compareParts({ totalCents, previous: p }) {
  if (!p || (p.sameDay && !(p.day >= COMPARE_FROM))) return null;
  const { diff, text } = changeText(totalCents, p.totalCents);
  return { more: diff > 0, amount: text || "Lo mismo", than: `que en ${MONTHS[Number(p.month.slice(5)) - 1]}${p.sameDay ? ` a día ${p.day}` : ""}` };
}

// La conclusión de Comparar. cats: [{ name, diff, text }] de changeText(). Devuelve { title, text, main }: cuánto más o menos, por qué
// y la categoría que más pesa en esa dirección (main, o null si no ha cambiado ninguna).
export function conclusion(parts, diff, cats) {
  const moved = cats.filter((c) => c.diff).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const main = moved.find((c) => diff && c.diff > 0 === diff > 0) || moved[0] || null;
  // "Sobre todo por" solo si explica al menos la mitad y no más que el total: si no, otras categorías lo han compensado.
  const share = main && diff ? main.diff / diff : 0;
  const verb = !main ? "" : !diff ? "cambia" : main.diff > 0 ? "sube" : "baja";
  const text = !main ? "Todas las categorías están igual." : `${share >= 0.5 && share <= 1 ? "Sobre todo por" : `Lo que más ${verb} es`} ${main.name}: ${main.text.replaceAll(" ", "\u00a0")}.`;
  return { title: `${parts.amount} ${parts.than}`.replace(/ a día (\d+)$/, "\u00a0a\u00a0día\u00a0$1"), text, main };
}

export function shiftMonth(m, delta) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + delta, 1));
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}
