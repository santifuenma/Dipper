// Cuándo se cobra y qué mes se vive con ese dinero.
import { dateKey, shiftMonth } from "./util.js";

export const LAST_WORKDAY = 32; // users.payday: 1-31 (el 31 vale por el último día de los meses más cortos) o el último hábil
const DAY = 86400000;
const REMIND_DAYS = 7; // si no se confirma el día de cobro, se sigue recordando una semana

const iso = (t) => new Date(t).toISOString().slice(0, 10);

// Domingo de Pascua (algoritmo de Meeus).
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const n = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

// Último día de lunes a viernes. De los festivos nacionales, solo el Viernes Santo puede caer en él; los autonómicos no se cuentan.
export function lastWorkday(month) {
  const [y, m] = month.split("-").map(Number);
  let t = Date.UTC(y, m, 0);
  while ([0, 6].includes(new Date(t).getUTCDay()) || t === easter(y) - 2 * DAY) t -= DAY;
  return iso(t);
}

// Día en que se cobra en ese mes: "2026-12-31"
export function payDate(month, payday) {
  if (payday === LAST_WORKDAY) return lastWorkday(month);
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(Math.min(payday, new Date(Date.UTC(y, m, 0)).getUTCDate())).padStart(2, "0")}`;
}

export const isPayday = (payday, now = Date.now()) => !!payday && payDate(dateKey(now).slice(0, 7), payday) === dateKey(now);

// Sin día de cobro, el ahorro se aparta el día 1. today: false, porque ese día no se cobra.
export function firstOfMonth(now = Date.now()) {
  const today = dateKey(now);
  return { month: today.slice(0, 7), today: false, recent: Number(today.slice(8)) <= REMIND_DAYS };
}

// El último cobro: qué mes se vive con él, si es hoy y si aún toca recordarlo. Lo que se cobra del 16 en adelante es para
// vivir el mes siguiente; antes, para el mismo.
export function lastPay(payday, now = Date.now()) {
  if (!payday) return null;
  const today = dateKey(now);
  let month = today.slice(0, 7);
  if (payDate(month, payday) > today) month = shiftMonth(month, -1);
  const date = payDate(month, payday);
  return { month: payday > 15 ? shiftMonth(month, 1) : month, today: date === today, recent: Date.parse(today) - Date.parse(date) < REMIND_DAYS * DAY };
}
