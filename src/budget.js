// Presupuesto: total del mes y reparto por categoría. Se guarda con el mes desde el que vale: los siguientes lo
// copian y los anteriores conservan el que tenían.
import { json, monthKey, readJson } from "./util.js";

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
  const { monthlyBudgetCents, categories, month } = await readJson(request);
  const monthly = Math.round(Number(monthlyBudgetCents));
  if (!Number.isFinite(monthly) || monthly < 0 || monthly > MAX) return json({ error: "Ese total no es válido." }, 400);
  if (!Array.isArray(categories)) return json({ error: "Faltan las categorías." }, 400);
  const current = monthKey(Date.now());
  // Sin mes (app de iPhone), desde el actual.
  const from = month === undefined ? current : month;
  if (typeof from !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(from)) return json({ error: "Ese mes no es válido." }, 400);

  const stmts = [
    env.DB.prepare("INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents) SELECT id, ?, ?, monthly_budget_cents FROM users WHERE id = ?").bind(
      TOTAL,
      BASE,
      user.id
    ),
    ...setFrom(env, user.id, TOTAL, from, monthly),
  ];
  // La cifra de la cuenta y de cada categoría es la de hoy: un cambio para un mes futuro no la toca.
  const today = from <= current;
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
      ...setFrom(env, user.id, c.id, from, cents)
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

export async function handleBudget(request, env, url, user) {
  if (url.pathname === "/api/budget" && request.method === "POST") return save(request, env, user);
  return null;
}
