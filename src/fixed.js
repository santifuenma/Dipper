// Gastos fijos (alquiler, recibos, suscripciones): se crean desde Nuevo gasto con "Cada mes" y se apuntan solos en su día.
// No hace falta ninguna tarea programada: al pedir un mes se apuntan los que ya tocaban.
import { activeIn, categoriesStmt } from "./categories.js";
import { normalize } from "./merchants.js";
import { dateKey, json, monthKey, readJson, shiftMonth } from "./util.js";

const MAX_BACK = 12; // si no se abre la app en más de un año, no se apuntan los más antiguos

// El día del mes en que toca; el 31 cae en el último día de los meses más cortos. A mediodía, para que sea ese día en Madrid.
export function dueDate(month, day) {
  const [y, m] = month.split("-").map(Number);
  return Date.UTC(y, m - 1, Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate()), 11);
}

// Meses que ya tocaban y no se han apuntado.
export function dueMonths(lastMonth, day, now = Date.now()) {
  const current = monthKey(now);
  const today = dateKey(now);
  const out = [];
  for (let m = shiftMonth(lastMonth, 1); m <= current; m = shiftMonth(m, 1)) {
    if (dateKey(dueDate(m, day)) <= today) out.push(m);
  }
  return out.slice(-MAX_BACK);
}

export const dueStmt = (env, userId) =>
  env.DB.prepare("SELECT * FROM fixed_expenses WHERE user_id = ? AND last_month < ?").bind(userId, monthKey(Date.now()));

// Apunta los que tocan. La clave "fijo:id:mes" es única: dos dispositivos a la vez no lo apuntan dos veces, y si se borra
// un mes no vuelve a aparecer. Devuelve si ha apuntado algo.
export async function applyFixed(env, userId, rows) {
  const stmts = [];
  // Si su categoría ha terminado, el gasto se apunta igual pero espera en Por revisar a que se le ponga otra.
  const cats = rows.length ? (await categoriesStmt(env, userId).all()).results : [];
  const catIn = (f, m) => (cats.some((c) => c.id === f.category_id && activeIn(c, m)) ? f.category_id : null);
  for (const f of rows) {
    const months = dueMonths(f.last_month, f.day);
    if (!months.length) continue;
    for (const m of months) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO charges (user_id, amount_cents, merchant_raw, merchant_key, merchant_name, card_id, category_id, status, source, occurred_at, created_at, concept, ingest_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?) ON CONFLICT(user_id, ingest_key) DO NOTHING`
        ).bind(userId, f.amount_cents, f.name, f.merchant_key, f.name, f.card_id, catIn(f, m), catIn(f, m) ? "done" : "pending", dueDate(m, f.day), Date.now(), f.concept, `fijo:${f.id}:${m}`)
      );
    }
    stmts.push(env.DB.prepare("UPDATE fixed_expenses SET last_month = ? WHERE id = ? AND last_month < ?").bind(months[months.length - 1], f.id, months[months.length - 1]));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return stmts.length > 0;
}

// Al guardar un gasto con "Cada mes": se repite desde el mes siguiente (o desde este, si el gasto es de un mes anterior).
export async function createFixed(env, userId, c) {
  const before = shiftMonth(monthKey(Date.now()), -1);
  const month = monthKey(c.when);
  const res = await env.DB.prepare(
    `INSERT INTO fixed_expenses (user_id, name, merchant_key, concept, amount_cents, category_id, card_id, day, last_month, created_at, client_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(userId, c.name, c.key, c.concept, c.amount, c.categoryId, c.cardId, Number(dateKey(c.when).slice(8)), month > before ? month : before, Date.now(), c.clientKey)
    .run();
  return res.meta.last_row_id;
}

// El mes de ahora para dibujar su calendario. firstWeekday: en qué día de la semana cae el 1 (0 = lunes).
export function calendarOf(now) {
  const month = monthKey(now);
  const [y, m] = month.split("-").map(Number);
  return {
    month,
    days: new Date(Date.UTC(y, m, 0)).getUTCDate(),
    firstWeekday: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7,
    today: Number(dateKey(now).slice(8)),
  };
}

async function list(env, user) {
  const [rowsRes, catsRes, cardsRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT id, name, concept, amount_cents AS amountCents, category_id AS categoryId, card_id AS cardId, day, last_month AS lastMonth
       FROM fixed_expenses WHERE user_id = ? ORDER BY day, id`
    ).bind(user.id),
    categoriesStmt(env, user.id),
    env.DB.prepare("SELECT id, name, last4, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
  ]);
  const calendar = calendarOf(Date.now());
  // monthDay: el día en que cae este mes (el 31 puede ser el 30 o el 28).
  const items = rowsRes.results.map(({ lastMonth, ...f }) => ({ ...f, monthDay: Math.min(f.day, calendar.days), nextAt: dueDate(shiftMonth(lastMonth, 1), f.day) }));
  return json({ items, calendar, totalCents: items.reduce((a, f) => a + f.amountCents, 0), categories: catsRes.results, cards: cardsRes.results });
}

// Cambiar uno vale para los próximos meses; lo ya apuntado no se toca.
async function update(request, env, user, id) {
  const b = await readJson(request);
  const amount = Math.round(Number(b.amountCents));
  if (!Number.isFinite(amount) || !amount || Math.abs(amount) > 100000000) return json({ error: "Escribe un importe." }, 400);
  if (!Number.isInteger(b.day) || b.day < 1 || b.day > 31) return json({ error: "Elige el día del mes." }, 400);
  const cat = await env.DB.prepare("SELECT id, name FROM categories WHERE id = ? AND user_id = ?").bind(Number.isInteger(b.categoryId) ? b.categoryId : -1, user.id).first();
  if (!cat) return json({ error: "Elige una categoría." }, 400);
  let cardId = null;
  if (b.cardId) {
    const card = await env.DB.prepare("SELECT id FROM cards WHERE id = ? AND user_id = ?").bind(Number(b.cardId) || -1, user.id).first();
    if (!card) return json({ error: "Esa tarjeta ya no existe." }, 400);
    cardId = card.id;
  }
  const typed = String(b.merchant || "").trim().slice(0, 80);
  const concept = String(b.concept || "").trim().slice(0, 80) || null;
  const res = await env.DB.prepare(
    "UPDATE fixed_expenses SET name = ?, merchant_key = ?, concept = ?, amount_cents = ?, category_id = ?, card_id = ?, day = ? WHERE id = ? AND user_id = ?"
  )
    .bind(typed || cat.name, normalize(typed), concept, amount, cat.id, cardId, b.day, id, user.id)
    .run();
  return res.meta.changes ? json({ ok: true }) : json({ error: "Ese gasto fijo ya no existe." }, 404);
}

async function remove(env, user, id) {
  const res = await env.DB.prepare("DELETE FROM fixed_expenses WHERE id = ? AND user_id = ?").bind(id, user.id).run();
  return res.meta.changes ? json({ ok: true }) : json({ error: "Ese gasto fijo ya no existe." }, 404);
}

export async function handleFixed(request, env, url, user) {
  if (url.pathname === "/api/fixed" && request.method === "GET") return list(env, user);
  const match = url.pathname.match(/^\/api\/fixed\/(\d+)(\/delete)?$/);
  if (!match || request.method !== "POST") return null;
  return match[2] ? remove(env, user, Number(match[1])) : update(request, env, user, Number(match[1]));
}
