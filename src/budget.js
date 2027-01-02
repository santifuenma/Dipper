// Presupuesto: total del mes y reparto por categoría. Cada mes puede tener el suyo (only) o valer también para los
// siguientes. Un mes sin tocar copia el último anterior; los pasados conservan el que tenían.
// Todo parte del dinero para el mes (sueldo, paga o lo que se quiera gastar): menos el ahorro, es lo que se reparte.
import { activeIn, categoriesStmt } from "./categories.js";
import { activeStmt } from "./fixed.js";
import { LAST_WORKDAY } from "./payday.js";
import { json, justStarted, monthKey, readJson, shiftMonth } from "./util.js";

const MAX = 100000000; // 1.000.000 €
const TOTAL = 0; // category_id del total del mes
const INCOME = -1; // category_id del dinero para el mes. 0 = nunca se ha guardado así: vale el total y no hay ahorro
const SAVINGS = -2; // category_id del ahorro que se aparta al cobrar
const EXTRA = -3; // category_id de lo que sobró del mes anterior y se ha sumado a este (solo vale en ese mes)
const BASE = "0000-00"; // lo que valía antes del primer cambio

const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

// Lo guardado hasta ese mes, en orden: la última fila de cada categoría es la que vale.
export const budgetsStmt = (env, userId, month) =>
  env.DB.prepare("SELECT category_id AS id, cents FROM budgets WHERE user_id = ? AND from_month <= ? ORDER BY from_month").bind(userId, month);

// Pone a cada categoría (y al total) el presupuesto de ese mes; sin nada guardado, el de la propia categoría. Una terminada, 0.
export function applyBudgets(rows, categories, monthly, month) {
  const saved = new Map(rows.map((r) => [r.id, r.cents]));
  const mine = categories.map((c) => ({ ...c, budgetCents: month && !activeIn(c, month) ? 0 : saved.get(c.id) ?? c.budgetCents }));
  const income = saved.get(INCOME) || 0;
  const assigned = sum(mine, (c) => c.budgetCents);
  // Quien no ha elegido cuánto ahorrar (antes era lo que no se repartía) sigue ahorrando ese resto.
  const extra = saved.get(EXTRA) || 0;
  const chosen = saved.has(SAVINGS);
  const savings = chosen ? Math.min(saved.get(SAVINGS), income) : Math.max(0, income - assigned);
  return {
    monthly: (income ? (chosen ? income - savings : assigned) : (saved.get(TOTAL) ?? monthly)) + extra,
    extraCents: extra,
    plain: !income,
    incomeCents: income || (saved.get(TOTAL) ?? monthly),
    savingsCents: income ? savings : 0,
    // Lo que queda sin repartir después del ahorro. Negativo: se ha repartido de más.
    unassignedCents: (income ? income - savings : (saved.get(TOTAL) ?? monthly)) - assigned + extra,
    categories: mine,
  };
}

// Lleva el reparto a un total, en proporción a lo que tiene cada categoría y en euros enteros que suman justo.
// Las que están a 0 siguen a 0; si todas lo están, a partes iguales. minCents: lo que ya tiene comprometido una categoría (sus
// gastos fijos), de lo que no baja mientras quepa. step: de cuántos en cuántos euros se redondea.
export function fitBudget(categories, targetCents, step = 1) {
  const target = Math.max(0, Math.floor(targetCents / 100));
  let rest = target;
  const base = categories.map((c) => {
    const min = Math.min(rest, Math.ceil((c.minCents || 0) / 100 / step) * step);
    rest -= min;
    return { id: c.id, min, over: Math.max(0, c.budgetCents / 100 - min), now: c.budgetCents };
  });
  const over = sum(base, (b) => b.over);
  const now = sum(base, (b) => b.now);
  const weight = (b) => (over ? b.over / over : now ? b.now / now : 1 / base.length);
  const parts = base.map((b) => ({ ...b, exact: rest * weight(b), euros: Math.floor((rest * weight(b)) / step + 1e-6) * step }));
  let loose = rest - sum(parts, (p) => p.euros);
  // Los euros sueltos del redondeo, a las que más perdieron; si no llega a un paso entero, a la más grande.
  const live = parts.filter((x) => x.exact > 0);
  for (const p of [...live].sort((a, b) => b.exact - b.euros - (a.exact - a.euros))) if (loose >= step) ((p.euros += step), (loose -= step));
  if (loose && live.length) live.reduce((a, b) => (b.exact > a.exact ? b : a)).euros += loose;
  return parts.map((p) => ({ id: p.id, budgetCents: (p.min + p.euros) * 100 }));
}

// Suma a un mes lo que sobró del anterior (0 = nada). El siguiente vuelve a 0: no se arrastra.
export const extraStmts = (env, userId, month, cents) => [
  env.DB.prepare("INSERT OR REPLACE INTO budgets (user_id, category_id, from_month, cents) VALUES (?, ?, ?, ?)").bind(userId, EXTRA, month, cents),
  env.DB.prepare("INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents) VALUES (?, ?, ?, 0)").bind(userId, EXTRA, shiftMonth(month, 1)),
];

const monthCheckedStmt = (env, userId, month) => env.DB.prepare("UPDATE users SET month_checked = ? WHERE id = ?").bind(month, userId);

// ¿Toca preguntar si este mes tiene el mismo dinero que el anterior? Los primeros días del mes, una vez, y nunca en el mes en que
// se creó la cuenta.
export function monthStarts({ checked, since, income }, now = Date.now()) {
  const month = monthKey(now);
  return income > 0 && !(checked >= month) && monthKey(since) < month && justStarted(now);
}

// { month }: "Sí, es el mismo".
async function sameMonth(request, env, user) {
  const { month } = await readJson(request);
  if (month !== monthKey(Date.now())) return json({ error: "Ese mes ya no es el actual." }, 400);
  await monthCheckedStmt(env, user.id, month).run();
  return json({ ok: true });
}

// start: el reparto de la bienvenida, en decenas y sin bajar a ninguna de lo que suman sus gastos fijos.
async function fit(request, env, user) {
  const { categories, targetCents, start } = await readJson(request);
  const ok = (n) => Number.isFinite(n) && n >= 0 && n <= MAX;
  if (!Array.isArray(categories) || !categories.length || categories.length > 200 || !ok(targetCents) || !categories.every((c) => c && Number.isInteger(c.id) && ok(c.budgetCents))) {
    return json({ error: "Algún importe no es válido." }, 400);
  }
  if (start !== true) return json({ categories: fitBudget(categories.map(({ id, budgetCents }) => ({ id, budgetCents })), targetCents) });
  const { results } = await activeStmt(env, user.id).all();
  const fixed = (id) => Math.max(0, sum(results.filter((f) => f.category_id === id), (f) => f.amount_cents));
  return json({ categories: fitBudget(categories.map((c) => ({ id: c.id, budgetCents: c.budgetCents, minCents: fixed(c.id) })), targetCents, 10) });
}

async function save(request, env, user) {
  const { monthlyBudgetCents, categories, month, only, incomeCents, savingsCents, payday } = await readJson(request);
  // incomeCents es opcional (la app nativa no lo manda): sin él, el dinero para el mes no se toca.
  const income = incomeCents === undefined ? null : Math.round(Number(incomeCents));
  if (income !== null && (!Number.isFinite(income) || income < 0 || income > MAX)) return json({ error: "Esa cantidad no es válida." }, 400);
  if (payday !== undefined && payday !== null && !(Number.isInteger(payday) && payday >= 1 && payday <= LAST_WORKDAY)) return json({ error: "Elige el día en que cobras." }, 400);
  // Sin mandar el ahorro, no se toca.
  const savings = income && savingsCents !== undefined ? Math.round(Number(savingsCents)) : null;
  if (savings !== null && !(savings >= 0 && savings <= income)) return json({ error: "El ahorro no puede ser más que tu dinero para el mes." }, 400);
  // El total sale del reparto; se guarda igual, por si se pone a 0.
  let monthly = income ? sum(Array.isArray(categories) ? categories : [], (c) => Math.round(Number(c && c.budgetCents))) : Math.round(Number(monthlyBudgetCents));
  if (!Number.isFinite(monthly) || monthly < 0 || monthly > MAX) return json({ error: "Ese total no es válido." }, 400);
  if (!Array.isArray(categories)) return json({ error: "Faltan las categorías." }, 400);
  const current = monthKey(Date.now());
  // Sin mes (app de iPhone), desde el actual.
  const from = month === undefined ? current : month;
  if (typeof from !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(from)) return json({ error: "Ese mes no es válido." }, 400);

  const set = only === true ? setOnly : setFrom;
  const stmts = [];
  // El total que llega es el que se ve, con lo que sobró del mes anterior: aquí se guarda sin ello, que es solo de ese mes.
  if (!income) {
    const row = await env.DB.prepare("SELECT cents FROM budgets WHERE user_id = ? AND category_id = ? AND from_month <= ? ORDER BY from_month DESC LIMIT 1").bind(user.id, EXTRA, from).first();
    const extra = Math.min(row ? row.cents : 0, monthly);
    if (row && extra < row.cents) stmts.push(...extraStmts(env, user.id, from, extra));
    monthly -= extra;
  }
  stmts.push(
    env.DB.prepare("INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents) SELECT id, ?, ?, monthly_budget_cents FROM users WHERE id = ?").bind(
      TOTAL,
      BASE,
      user.id
    ),
    ...set(env, user.id, TOTAL, from, monthly)
  );
  if (income !== null) {
    stmts.push(
      env.DB.prepare("INSERT OR IGNORE INTO budgets (user_id, category_id, from_month, cents) VALUES (?, ?, ?, 0)").bind(user.id, INCOME, BASE),
      ...set(env, user.id, INCOME, from, income)
    );
  }
  if (savings !== null) {
    stmts.push(
      ...(await savingsStmts(env, user.id, from, savings, only === true)),
      // Si el de ese mes ya estaba apartado, el cambio es lo que de verdad se ha apartado.
      env.DB.prepare(`UPDATE savings SET cents = ?, planned_cents = ? WHERE user_id = ? AND planned_cents >= 0 AND month ${only === true ? "=" : ">="} ?`).bind(savings, savings, user.id, from)
    );
  }
  if (payday !== undefined) stmts.push(env.DB.prepare("UPDATE users SET payday = ? WHERE id = ?").bind(payday, user.id));
  // La cifra de la cuenta y de cada categoría es la de hoy: un cambio para un mes futuro no la toca.
  const today = only === true ? from === current : from <= current;
  if (today) stmts.push(env.DB.prepare("UPDATE users SET monthly_budget_cents = ? WHERE id = ?").bind(monthly, user.id));
  // Quien ya ha guardado el de este mes no necesita que se le pregunte si es el mismo.
  if (from === current) stmts.push(monthCheckedStmt(env, user.id, current));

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

// El ahorro de un mes. Si es solo para ese y nunca se había elegido, el siguiente se queda con el resto que ahorraba.
export async function savingsStmts(env, userId, month, cents, only) {
  if (!only) return setFrom(env, userId, SAVINGS, month, cents);
  const next = shiftMonth(month, 1);
  const [rows, cats] = await env.DB.batch([budgetsStmt(env, userId, next), categoriesStmt(env, userId)]);
  const keep = rows.results.some((r) => r.id === SAVINGS)
    ? []
    : [env.DB.prepare("INSERT INTO budgets (user_id, category_id, from_month, cents) VALUES (?, ?, ?, ?)").bind(userId, SAVINGS, next, applyBudgets(rows.results, cats.results, 0, next).savingsCents || 0)];
  return [...keep, ...setOnly(env, userId, SAVINGS, month, cents)];
}

// Recorte del mes en marcha: lo que se pasa en unas categorías lo cubre primero lo que no estaba asignado y, después,
// las demás, en proporción a lo que les queda y en euros enteros. No se guarda: se calcula cada vez, así que una
// devolución o un cambio de presupuesto lo deshace solo. También cuenta lo gastado sin presupuesto (pagos por revisar y
// categorías a 0): sale de lo que no estaba asignado. unsavedCents: ahorro sin apartar; no evita el recorte (se intenta conservar), pero
// mientras cubra lo que falta el mes no está agotado. null si todo cabe y nadie se ha pasado, o sin presupuesto del mes.
export function cutPlan(categories, monthlyCents, pendingCents = 0, unsavedCents = 0) {
  if (!(monthlyCents > 0)) return null;
  const over = categories.filter((c) => c.budgetCents > 0).map((c) => ({ categoryId: c.id, cents: c.spentCents - c.budgetCents })).filter((x) => x.cents > 0);
  const overCents = sum(over, (x) => x.cents);
  // Con devoluciones puede salir negativo: entonces es dinero que vuelve y también cubre.
  const outside = pendingCents + sum(categories, (c) => (c.budgetCents > 0 ? 0 : c.spentCents));
  const outsideCents = Math.max(0, outside);
  const free = Math.max(0, monthlyCents - sum(categories, (c) => c.budgetCents)) + Math.max(0, -outside);
  const spareCents = Math.min(overCents + outsideCents, free);
  const need = Math.ceil((overCents + outsideCents - spareCents) / 100);
  if (!over.length && !need) return null;
  // Lo que queda en las demás, contando lo devuelto (una categoría puede tener más devuelto que gastado).
  const open = categories.filter((c) => c.budgetCents > 0 && c.budgetCents > c.spentCents);
  const room = open.map((c) => ({ categoryId: c.id, euros: Math.floor((c.budgetCents - c.spentCents) / 100) })).filter((r) => r.euros > 0);
  // Lo que falta de verdad, con céntimos: si aún queda algo del mes, no está agotado.
  const short = overCents + outsideCents - spareCents - sum(open, (c) => c.budgetCents - c.spentCents) - unsavedCents;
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
    uncoveredCents: Math.max(0, Math.ceil(short / 100)) * 100, // ya no hay de dónde recortar
    over,
    cuts: parts.filter((p) => p.cut).map((p) => ({ categoryId: p.categoryId, cents: p.cut * 100 })),
  };
}

export async function handleBudget(request, env, url, user) {
  if (url.pathname === "/api/budget/fit" && request.method === "POST") return fit(request, env, user);
  if (url.pathname === "/api/month/same" && request.method === "POST") return sameMonth(request, env, user);
  if (url.pathname === "/api/budget" && request.method === "POST") return save(request, env, user);
  return null;
}
