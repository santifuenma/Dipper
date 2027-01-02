export const enc = new TextEncoder();

export function json(data, status = 200, headers) {
  const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  if (headers) for (const [k, v] of headers) h.append(k, v);
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
}

export function randomToken(size = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(size)));
}

export async function sha256(text) {
  return b64url(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

export function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

// Mes de un instante en hora de Madrid: "2026-10"
const monthKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" });
export const monthKey = (ts) => monthKeyFmt.format(ts).slice(0, 7); // "2026-10"

// Día de un instante en hora de Madrid: "2026-10-05"
const dateKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
export const dateKey = (ts) => dateKeyFmt.format(ts);

// Los días que aún no han llegado no cuentan como gastados.
// Lo que te devuelven de un pago compartido, en céntimos: entero, de 0 al tope, y solo en un gasto (importe positivo).
export const validShared = (shared, amount) => Number.isInteger(shared) && shared >= 0 && shared <= 100000000 && (shared === 0 || amount > 0);

export const isFuture = (ts, now = Date.now()) => dateKey(ts) > dateKey(now);

// Mes n meses después (o antes, si es negativo): "2026-12", 1 → "2027-01"
export function shiftMonth(month, n) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

// Los 7 primeros días del mes: cuando tiene sentido preguntar por el que empieza y por el que ha terminado.
export const justStarted = (now = Date.now()) => Number(dateKey(now).slice(8)) <= 7;
