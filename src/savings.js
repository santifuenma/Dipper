// Ahorro: una cantidad fija que se aparta al cobrar o, sin día de cobro, al empezar el mes. Dipper no mueve dinero: solo apunta lo que la persona dice que ha apartado.
import { applyBudgets, budgetsStmt, savingsStmts } from "./budget.js";
import { categoriesStmt } from "./categories.js";
import { firstOfMonth, lastPay } from "./payday.js";
import { json, monthKey, readJson, shiftMonth } from "./util.js";

export const savedStmt = (env, userId) => env.DB.prepare("SELECT month, cents FROM savings WHERE user_id = ?").bind(userId);

// Lo que se puede gastar ese mes: el ahorro solo se resta cuando la persona dice que lo ha apartado. saved: filas de savedStmt.
export const unsavedOf = (budget, saved, month) => (saved.some((s) => s.month === month) ? 0 : budget.savingsCents);
export const availableOf = (budget, saved, month) => budget.monthly + unsavedOf(budget, saved, month);

// Lo que toca apartar del último cobro, o null si ya está, no hay ahorro o ha pasado más de una semana.
// budgetOf(mes) da el presupuesto de ese mes (ver applyBudgets).
export function savingsTurn(payday, saved, budgetOf, now = Date.now()) {
  const pay = payday ? lastPay(payday, now) : firstOfMonth(now);
  if (!pay || !pay.recent || saved.some((s) => s.month === pay.month)) return null;
  const { savingsCents, monthly } = budgetOf(pay.month);
  return savingsCents > 0 ? { month: pay.month, cents: savingsCents, leftCents: monthly, today: pay.today } : null;
}

async function budgetAt(env, userId, month) {
  const [rows, cats, u] = await env.DB.batch([budgetsStmt(env, userId, month), categoriesStmt(env, userId), env.DB.prepare("SELECT monthly_budget_cents AS b FROM users WHERE id = ?").bind(userId)]);
  return applyBudgets(rows.results, cats.results, u.results[0].b, month);
}

// { month, cents }: "Ya los he apartado". Otra cantidad vale solo para ese mes: cambia lo que queda para gastar en él.
async function confirm(request, env, user) {
  const { month, cents } = await readJson(request);
  const current = monthKey(Date.now());
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > shiftMonth(current, 1) || month < shiftMonth(current, -12)) return json({ error: "Ese mes no es válido." }, 400);
  const { plain, incomeCents, savingsCents } = await budgetAt(env, user.id, month);
  if (plain) return json({ error: "Elige antes tu ahorro en Presupuesto." }, 400);
  if (!Number.isInteger(cents) || cents < 0 || cents > incomeCents) return json({ error: "El ahorro no puede ser más que tu dinero para el mes." }, 400);
  await env.DB.batch([
    ...(await savingsStmts(env, user.id, month, cents, true)),
    env.DB.prepare(
      "INSERT INTO savings (user_id, month, cents, planned_cents, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET cents = excluded.cents"
    ).bind(user.id, month, cents, savingsCents, Date.now()),
  ]);
  return json({ ok: true });
}

// Deshacer: vuelve a estar por apartar, con la cantidad que estaba prevista.
async function undo(request, env, user) {
  const { month } = await readJson(request);
  const row = await env.DB.prepare("SELECT planned_cents AS cents FROM savings WHERE user_id = ? AND month = ?").bind(user.id, String(month)).first();
  if (!row) return json({ error: "Ese ahorro no está apuntado." }, 404);
  await env.DB.batch([
    ...(await savingsStmts(env, user.id, month, row.cents, true)),
    env.DB.prepare("DELETE FROM savings WHERE user_id = ? AND month = ?").bind(user.id, month),
  ]);
  return json({ ok: true });
}

export async function handleSavings(request, env, url, user) {
  if (request.method !== "POST") return null;
  if (url.pathname === "/api/savings") return confirm(request, env, user);
  if (url.pathname === "/api/savings/undo") return undo(request, env, user);
  return null;
}
