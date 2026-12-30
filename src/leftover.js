// Lo que sobra de un mes: al empezar el siguiente se pregunta si va al ahorro, se suma a ese mes o se deja así.
// Dipper no mueve dinero: solo apunta lo que se elige.
import { applyBudgets, extraStmts } from "./budget.js";
import { categoriesStmt } from "./categories.js";
import { availableOf, savedStmt } from "./savings.js";
import { json, monthKey, readJson, shiftMonth } from "./util.js";

export const leftoversStmt = (env, userId) => env.DB.prepare("SELECT month, choice, cents FROM leftovers WHERE user_id = ?").bind(userId);

export const leftoverSaved = (rows) => rows.reduce((a, r) => a + (r.choice === "ahorro" ? r.cents : 0), 0);

// Lo que sobró del mes anterior al actual, en euros enteros, o null si no hay nada que preguntar: ya se ha elegido, no sobró,
// no tenía presupuesto ni pagos, o la cuenta se creó con el mes empezado (faltarían pagos y saldría de más).
// rows: pagos de ese mes y alrededores { at, cents, status }; budget: lo que se podía gastar, en céntimos (ver availableOf): el
// ahorro que no se llegó a apartar también sobró.
export function leftoverOf({ month, rows, budget, chosen, since }) {
  if (chosen.some((c) => c.month === month) || monthKey(since) >= month) return null;
  const mine = rows.filter((r) => monthKey(r.at) === month);
  const left = Math.floor((budget - mine.reduce((a, r) => a + r.cents, 0)) / 100) * 100;
  if (!mine.length || !(budget > 0) || left <= 0) return null;
  return { month, cents: left, pendingCount: mine.filter((r) => r.status === "pending").length };
}

// { month, choice }. La cifra la pone el servidor, por si ha llegado algún pago mientras se elegía.
async function choose(request, env, user) {
  const { month, choice } = await readJson(request);
  if (!["ahorro", "sumar", "nada"].includes(choice)) return json({ error: "Elige qué hacer con lo que sobró." }, 400);
  const current = monthKey(Date.now());
  if (month !== shiftMonth(current, -1)) return json({ error: "Ese mes ya no se puede elegir." }, 400);
  const [y, m] = month.split("-").map(Number);
  const [rows, budgets, cats, u, chosen, saved] = await env.DB.batch([
    env.DB.prepare("SELECT occurred_at AS at, amount_cents AS cents, status FROM charges WHERE user_id = ? AND occurred_at >= ? AND occurred_at < ?").bind(
      user.id,
      Date.UTC(y, m - 1, 1) - 86400000,
      Date.UTC(y, m, 1) + 86400000
    ),
    env.DB.prepare("SELECT category_id AS id, cents FROM budgets WHERE user_id = ? AND from_month <= ? ORDER BY from_month").bind(user.id, month),
    categoriesStmt(env, user.id),
    env.DB.prepare("SELECT monthly_budget_cents AS b, created_at AS since FROM users WHERE id = ?").bind(user.id),
    leftoversStmt(env, user.id),
    savedStmt(env, user.id),
  ]);
  const { b, since } = u.results[0];
  const left = leftoverOf({ month, rows: rows.results, budget: availableOf(applyBudgets(budgets.results, cats.results, b, month), saved.results, month), chosen: chosen.results, since });
  if (!left) return json({ error: "Ya no hay nada que elegir de ese mes." }, 409);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO leftovers (user_id, month, choice, cents, created_at) VALUES (?, ?, ?, ?, ?)").bind(user.id, month, choice, left.cents, Date.now()),
    ...(choice === "sumar" ? extraStmts(env, user.id, current, left.cents) : []),
  ]);
  return json({ ok: true, cents: left.cents });
}

// Deshacer: se vuelve a preguntar.
async function undo(request, env, user) {
  const month = String((await readJson(request)).month);
  const row = await env.DB.prepare("SELECT choice FROM leftovers WHERE user_id = ? AND month = ?").bind(user.id, month).first();
  if (!row) return json({ error: "De ese mes no se ha elegido nada." }, 404);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM leftovers WHERE user_id = ? AND month = ?").bind(user.id, month),
    ...(row.choice === "sumar" ? extraStmts(env, user.id, shiftMonth(month, 1), 0) : []),
  ]);
  return json({ ok: true });
}

export async function handleLeftover(request, env, url, user) {
  if (request.method !== "POST") return null;
  if (url.pathname === "/api/leftover") return choose(request, env, user);
  if (url.pathname === "/api/leftover/undo") return undo(request, env, user);
  return null;
}
