// Presupuesto: total del mes y reparto por categoría. Cada mes puede tener el suyo (only) o valer también para los
// siguientes. Un mes sin tocar copia el último anterior; los pasados conservan el que tenían.
import { json, monthKey, readJson, shiftMonth } from "./util.js";

const MAX = 100000000; // 1.000.000 €
const TOTAL = 0; // category_id del total del mes
const BASE = "0000-00"; // lo que valía antes del primer cambio

// Lo guardado hasta ese mes, en orden: la última fila de cada categoría es la que vale.
export const budgetsStmt = (env, userId, month) =>
  env.DB.prepare("SELECT category_id AS id, cents FROM budgets WHERE user_id = ? AND from_month <= ? ORDER BY from_month").bind(userId, month);

// Pone a cada categoría (y al total) el presupuesto de ese mes; sin nada guardado, el de la propia categoría.
export function applyBudgets(rows, categories, monthly) {
  const saved = new Map(rows.map((r) => [r.id, r.cents]));
  return {
    monthly: saved.get(TOTAL) ?? monthly,
    categories: categories.map((c) => ({ ...c, budgetCents: saved.get(c.id) ?? c.budgetCents })),
  };
}

async function save(request, env, user) {
  const { monthlyBudgetCents, categories, month, only } = await readJson(request);
  const monthly = Math.round(Number(monthlyBudgetCents));
  if (!Number.isFinite(monthly) || monthly < 0 || monthly > MAX) return json({ error: "Ese total no es válido." }, 400);
  if (!Array.isArray(categories)) return json({ error: "Faltan las categorías." }, 400);
  const current = monthKey(Date.now());
  // Sin mes (app de iPhone), desde el actual.
  const from = month === undefined ? current : month;
  if (typeof from !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(from)) return json({ error: "Ese mes no es válido." }, 400);

  const set = only === true ? setOnly : setFrom;
  const stmts = [
    env.DB.prepare("INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents) SELECT id, ?, ?, monthly_budget_cents FROM users WHERE id = ?").bind(
      TOTAL,
      BASE,
      user.id
    ),
    ...set(env, user.id, TOTAL, from, monthly),
  ];
  // La cifra de la cuenta y de cada categoría es la de hoy: un cambio para un mes futuro no la toca.
  const today = only === true ? from === current : from <= current;
  if (today) stmts.push(env.DB.prepare("UPDATE users SET monthly_budget_cents = ? WHERE id = ?").bind(monthly, user.id));

  const { results } = await env.DB.prepare("SELECT id FROM categories WHERE user_id = ?").bind(user.id).all();
  const mine = new Set(results.map((r) => r.id));
  for (const c of categories) {
    const cents = Math.round(Number(c.budgetCents));
    if (!Number.isInteger(c.id) || !Number.isFinite(cents) || cents < 0 || cents > MAX) {
      return json({ error: "Algún importe no es válido." }, 400);
    }
    if (!mine.has(c.id)) continue; // borrada mientras tanto en otro dispositivo
    stmts.push(
      env.DB.prepare("INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents) SELECT user_id, id, ?, budget_cents FROM categories WHERE id = ?").bind(
        BASE,
        c.id
      ),
      ...set(env, user.id, c.id, from, cents)
    );
    if (today) stmts.push(env.DB.prepare("UPDATE categories SET budget_cents = ? WHERE id = ?").bind(cents, c.id));
  }
  await env.DB.batch(stmts);
  return json({ ok: true });
}

// Vale desde ese mes y para los siguientes: lo que hubiera guardado de ahí en adelante se sustituye.
function setFrom(env, userId, categoryId, from, cents) {
  return [
    env.DB.prepare("DELETE FROM budgets WHERE user_id = ? AND category_id = ? AND from_month >= ?").bind(userId, categoryId, from),
    env.DB.prepare("INSERT INTO budgets (user_id, category_id, from_month, cents) VALUES (?, ?, ?, ?)").bind(userId, categoryId, from, cents),
  ];
}

// Solo ese mes: antes de cambiarlo, el siguiente se queda con lo que ya valía (si no tenía uno propio).
function setOnly(env, userId, categoryId, month, cents) {
  const next = shiftMonth(month, 1);
  return [
    env.DB.prepare(
      `INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents)
       SELECT user_id, category_id, ?, cents FROM budgets WHERE user_id = ? AND category_id = ? AND from_month <= ? ORDER BY from_month DESC LIMIT 1`
    ).bind(next, userId, categoryId, next),
    env.DB.prepare("INSERT OR REPLACE INTO budgets (user_id, category_id, from_month, cents) VALUES (?, ?, ?, ?)").bind(userId, categoryId, month, cents),
  ];
}

const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

// Recorte del mes en marcha: lo que se pasa en unas categorías lo cubre primero lo que no estaba asignado y, después,
// las demás, en proporción a lo que les queda y en euros enteros. No se guarda: se calcula cada vez, así que una
// devolución o un cambio de presupuesto lo deshace solo. También cuenta lo gastado sin presupuesto (pagos por revisar y
// categorías a 0): sale de lo que no estaba asignado. null si todo cabe y nadie se ha pasado, o sin presupuesto del mes.
export function cutPlan(categories, monthlyCents, pendingCents = 0) {
  if (!(monthlyCents > 0)) return null;
  const over = categories.filter((c) => c.budgetCents > 0).map((c) => ({ categoryId: c.id, cents: c.spentCents - c.budgetCents })).filter((x) => x.cents > 0);
  const overCents = sum(over, (x) => x.cents);
  const outsideCents = Math.max(0, pendingCents) + sum(categories, (c) => (c.budgetCents > 0 ? 0 : Math.max(0, c.spentCents)));
  const free = Math.max(0, monthlyCents - sum(categories, (c) => c.budgetCents));
  const spareCents = Math.min(overCents + outsideCents, free);
  const need = Math.ceil((overCents + outsideCents - spareCents) / 100);
  if (!over.length && !need) return null;
  const room = categories
    .map((c) => ({ categoryId: c.id, euros: Math.floor((c.budgetCents - Math.max(0, c.spentCents)) / 100) }))
    .filter((r) => r.euros > 0);
  const total = sum(room, (r) => r.euros);
  const cut = Math.min(need, total);
  const parts = room.map((r) => ({ ...r, exact: (cut * r.euros) / total, cut: Math.floor((cut * r.euros) / total) }));
  // Los euros sueltos del redondeo, a las que más decimales perdieron.
  let loose = cut - sum(parts, (p) => p.cut);
  for (const p of [...parts].sort((a, b) => b.exact - b.cut - (a.exact - a.cut))) if (loose > 0 && p.cut < p.euros) (p.cut++, loose--);
  return {
    overCents,
    outsideCents, // gastado sin categoría o en categorías sin presupuesto
    spareCents, // lo que cubre el dinero sin asignar
    cutCents: cut * 100,
    uncoveredCents: (need - cut) * 100, // ya no hay de dónde recortar
    over,
    cuts: parts.filter((p) => p.cut).map((p) => ({ categoryId: p.categoryId, cents: p.cut * 100 })),
  };
}

export async function handleBudget(request, env, url, user) {
  if (url.pathname === "/api/budget" && request.method === "POST") return save(request, env, user);
  return null;
}
