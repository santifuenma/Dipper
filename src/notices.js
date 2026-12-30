// Avisos que salen solos, sin que llegue un pago. Una tarea programada (ver [triggers] en wrangler.toml) los prepara a las
// 10 de la mañana de Madrid para quien tiene los avisos activados:
//   · Pagos parados: hace más tiempo del normal en esa persona que no llega nada de Apple Pay, o el atajo está fallando.
//   · Día de cobro: lo que toca apartar para ahorro, si tiene día.
//   · Mes nuevo: el día 1, revisar el presupuesto (y apartar el ahorro, si no tiene día de cobro).
//   · Resumen de la semana: los lunes, de lunes a domingo. Se puede quitar en Ajustes.
import { eurosInt, leftShown, wholeEuros, monthLabel } from "../public/js/format.js";
import { applyBudgets, budgetsStmt, monthStarts } from "./budget.js";
import { applyFixed, dueStmt } from "./fixed.js";
import { categoriesStmt } from "./categories.js";
import { purgeDeletedStmt } from "./charges.js";
import { availableOf, savedStmt, savingsTurn } from "./savings.js";
import { connection } from "./payments.js";
import { notifyUser } from "./push.js";
import { dateKey, isFuture, monthKey } from "./util.js";

const HOUR = 10;
const DAY = 86400000;
const TTL = 12 * 3600; // si el iPhone está apagado, el aviso espera hasta la noche

const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" });
const shiftDay = (key, n) => new Date(Date.parse(key) + n * DAY).toISOString().slice(0, 10);
const weekday = (key) => (new Date(key).getUTCDay() + 6) % 7; // 0 = lunes

// Lo gastado en la última semana completa y en la anterior. Los gastos fijos no cuentan: el alquiler taparía lo demás.
export function weekTotals(rows, today) {
  const end = shiftDay(today, -weekday(today)); // el lunes de esta semana: la anterior acaba justo antes
  const start = shiftDay(end, -7);
  const before = shiftDay(end, -14);
  const out = { start, cents: 0, beforeCents: 0, anyBefore: false, fixed: false };
  for (const r of rows) {
    const day = dateKey(r.at);
    if (day < before || day >= end) continue;
    if (r.fixed) out.fixed = true;
    else if (day >= start) out.cents += r.cents;
    else {
      out.beforeCents += r.cents;
      out.anyBefore = true;
    }
  }
  return out;
}

export function weekText(w, leftCents, month) {
  const parts = [];
  if (w.anyBefore) {
    const diff = wholeEuros(w.cents) - wholeEuros(w.beforeCents);
    parts.push(diff ? `${eurosInt(Math.abs(diff) * 100)} € ${diff > 0 ? "más" : "menos"} que la anterior` : "Igual que la anterior");
  }
  if (w.fixed) parts.push(parts.length ? "sin contar los gastos fijos" : "Sin contar los gastos fijos");
  const first = parts.length ? parts.join(", ") + ". " : "";
  const name = monthLabel(month);
  const left = leftCents > 0 ? `Te quedan ${eurosInt(leftCents)} € en ${name}.` : leftCents < 0 ? `En ${name} te has pasado ${eurosInt(-leftCents)} €.` : `Ya no te queda presupuesto en ${name}.`;
  return { title: `Tu semana: ${eurosInt(w.cents)} €`, body: first + left, path: "/" };
}

export async function weekNotice(env, userId, now) {
  const due = (await dueStmt(env, userId).all()).results;
  if (due.length) await applyFixed(env, userId, due); // para que lo que queda del mes sea verdad
  const month = monthKey(now);
  const [rowsRes, budgetsRes, userRes, catsRes, savedRes] = await env.DB.batch([
    env.DB.prepare(
      "SELECT occurred_at AS at, amount_cents AS cents, COALESCE(ingest_key LIKE 'fijo:%', 0) AS fixed FROM charges WHERE user_id = ? AND occurred_at >= ? AND occurred_at < ?"
    ).bind(userId, now - 33 * DAY, now + 33 * DAY),
    budgetsStmt(env, userId, month),
    env.DB.prepare("SELECT monthly_budget_cents AS b FROM users WHERE id = ?").bind(userId),
    categoriesStmt(env, userId),
    savedStmt(env, userId),
  ]);
  const rows = rowsRes.results;
  const w = weekTotals(rows, dateKey(now));
  if (w.cents <= 0) return null; // una semana sin gastos no tiene nada que contar
  const spent = rows.filter((r) => monthKey(r.at) === month && !isFuture(r.at, now)).reduce((a, r) => a + r.cents, 0);
  const available = availableOf(applyBudgets(budgetsRes.results, catsRes.results, userRes.results[0].b, month), savedRes.results, month);
  return { kind: "semana", ref: w.start, ...weekText(w, leftShown(available, spent), month) };
}

// El día de cobro, lo que toca apartar para ahorro.
export async function savingsNotice(env, u, now) {
  const [rows, cats, saved, user] = await env.DB.batch([
    env.DB.prepare("SELECT category_id AS id, cents, from_month AS month FROM budgets WHERE user_id = ? ORDER BY from_month").bind(u.id),
    categoriesStmt(env, u.id),
    savedStmt(env, u.id),
    env.DB.prepare("SELECT monthly_budget_cents AS b, payday FROM users WHERE id = ?").bind(u.id),
  ]);
  const { b, payday } = user.results[0];
  const turn = savingsTurn(payday, saved.results, (k) => applyBudgets(rows.results.filter((r) => r.month <= k), cats.results, b, k), now);
  if (!turn || !turn.today) return null;
  return { kind: "cobro", ref: turn.month, title: `¡Hoy cobras! Aparta ${eurosInt(turn.cents)} €`, body: `Te quedan ${eurosInt(turn.leftCents)} € para vivir ${monthLabel(turn.month).split(" ")[0]}.`, path: "/" };
}

// El día 1: "Empieza enero". Con el ahorro sin día de cobro, también lo recuerda.
export async function monthNotice(env, u, now) {
  const today = dateKey(now);
  if (!today.endsWith("-01")) return null;
  const month = today.slice(0, 7);
  const [rows, cats, saved, user] = await env.DB.batch([
    budgetsStmt(env, u.id, month),
    categoriesStmt(env, u.id),
    savedStmt(env, u.id),
    env.DB.prepare("SELECT monthly_budget_cents AS b, payday, created_at AS since, month_checked AS checked FROM users WHERE id = ?").bind(u.id),
  ]);
  const { b, payday, since, checked } = user.results[0];
  const budget = applyBudgets(rows.results, cats.results, b, month);
  if (!monthStarts({ checked, since, income: budget.incomeCents }, now)) return null;
  const turn = payday ? null : savingsTurn(payday, saved.results, () => budget, now);
  const body = turn ? `Aparta ${eurosInt(turn.cents)} € para ahorro y revisa tu presupuesto.` : `¿Tienes ${eurosInt(budget.incomeCents)} €, como el mes pasado? Revisa tu presupuesto.`;
  return { kind: "mes", ref: month, title: `Empieza ${monthLabel(month).split(" ")[0]}`, body, path: "/" };
}

// Uno por parón (ref = último pago) o por fallo (ref = día en que empezó a fallar tras ese pago).
export function connectionNotice(c) {
  const path = "/conectar-apple-pay";
  if (c.state === "quiet") {
    return {
      kind: "parado",
      ref: String(c.lastPaymentAt),
      title: `Hace ${c.quietDays} días que no llega ningún pago`,
      body: "Si has pagado con Apple Pay, el atajo puede haberse parado. Tócalo para revisarlo.",
      path,
    };
  }
  // Un pago con el importe ilegible sí entra (en Por revisar) y ya tuvo su aviso.
  if (c.state === "error" && !(c.lastPaymentAt > c.lastAttemptAt - 60000)) {
    return { kind: "fallo", ref: String(c.lastPaymentAt || 0), title: "El atajo de Apple Pay está fallando", body: c.problem, path };
  }
  return null;
}

// Guarda el aviso y lo envía. Devuelve a cuántos dispositivos ha llegado, o null si ya se había mandado.
export async function sendNotice(env, userId, n) {
  const res = await env.DB.prepare(
    "INSERT INTO notices (user_id, kind, ref, title, body, path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING"
  )
    .bind(userId, n.kind, n.ref, n.title, n.body, n.path, Date.now())
    .run();
  return res.meta.changes ? notifyUser(env, userId, env.APP_URL, TTL) : null;
}

// Como mucho un aviso por persona y día; por orden: pagos parados, día de cobro, mes nuevo y resumen.
async function noticeFor(env, u, now) {
  const c = connectionNotice(await connection(env, u, now));
  if (c && (await sendNotice(env, u.id, c)) !== null) return;
  const s = await savingsNotice(env, u, now);
  if (s && (await sendNotice(env, u.id, s)) !== null) return;
  const m = await monthNotice(env, u, now);
  if (m && (await sendNotice(env, u.id, m)) !== null) return;
  if (weekday(dateKey(now)) !== 0 || u.weekly_off) return;
  const w = await weekNotice(env, u.id, now);
  if (w) await sendNotice(env, u.id, w);
}

export async function runNotices(env, now = Date.now()) {
  await purgeDeletedStmt(env, now).run(); // pagos borrados hace más de 30 días
  // La tarea va en hora universal y se lanza dos veces: solo vale la que cae a las 10 en Madrid, sea verano o invierno.
  if (Number(hourFmt.format(now)) !== HOUR) return;
  const { results } = await env.DB.prepare("SELECT id, weekly_off FROM users WHERE id IN (SELECT user_id FROM push_subscriptions)").all();
  for (const u of results) {
    try {
      await noticeFor(env, u, now);
    } catch (err) {
      console.error("aviso", String(err)); // el fallo de uno no deja sin aviso a los demás
    }
  }
  await env.DB.prepare("DELETE FROM notices WHERE created_at < ?").bind(now - 120 * DAY).run();
}
