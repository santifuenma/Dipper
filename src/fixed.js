// Gastos fijos (alquiler, recibos, suscripciones): se crean desde Nuevo gasto con "Cada mes" y se apuntan solos en su día.
// No hace falta ninguna tarea programada: al pedir un mes se apuntan los que ya tocaban.
import { activeIn, categoriesStmt, choosable } from "./categories.js";
import { normalize } from "./merchants.js";
import { dateKey, isFuture, json, monthKey, readJson, shiftMonth, validShared } from "./util.js";

const MAX_MONTHS = 120; // lo más lejos que se puede poner el último cobro
const MAX_BACK = 12; // si no se abre la app en más de un año, no se apuntan los más antiguos

// El día del mes en que toca; el 31 cae en el último día de los meses más cortos. A mediodía, para que sea ese día en Madrid.
export function dueDate(month, day) {
  const [y, m] = month.split("-").map(Number);
  return Date.UTC(y, m - 1, Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate()), 11);
}

// Meses que ya tocaban y no se han apuntado, sin pasar del último en que se cobra (null = sin límite).
export function dueMonths(lastMonth, day, now = Date.now(), endMonth = null) {
  const current = monthKey(now);
  const today = dateKey(now);
  const out = [];
  const stop = endMonth && endMonth < current ? endMonth : current;
  for (let m = shiftMonth(lastMonth, 1); m <= stop; m = shiftMonth(m, 1)) {
    if (dateKey(dueDate(m, day)) <= today) out.push(m);
  }
  return out.slice(-MAX_BACK);
}

export const dueStmt = (env, userId) =>
  env.DB.prepare("SELECT * FROM fixed_expenses WHERE user_id = ? AND last_month < ? AND (end_month IS NULL OR end_month > last_month)").bind(userId, monthKey(Date.now()));

// Los que siguen en marcha: ni borrados ni con el último cobro ya apuntado.
export const activeStmt = (env, userId) =>
  env.DB.prepare("SELECT * FROM fixed_expenses WHERE user_id = ? AND (end_month IS NULL OR end_month > last_month) ORDER BY day, id").bind(userId);

// Los de ese mes que aún no se han cobrado, con la forma de un pago pero sin id: no están apuntados, solo se enseñan.
export function upcomingFixed(rows, month, categories, now = Date.now()) {
  return rows
    .filter((f) => f.last_month < month && (!f.end_month || month <= f.end_month) && isFuture(dueDate(month, f.day), now))
    .map((f) => {
      const cat = categories.find((c) => c.id === f.category_id && activeIn(c, month));
      return {
        id: null,
        fixedId: f.id,
        amountCents: f.amount_cents,
        sharedCents: f.shared_cents,
        merchant: f.name,
        noMerchant: f.merchant_key === "" ? 1 : 0,
        concept: f.concept,
        cardId: f.card_id,
        categoryId: cat ? cat.id : null,
        status: cat ? "done" : "pending",
        occurredAt: dueDate(month, f.day),
        fixed: 1,
      };
    });
}

// El primer cobro de uno creado con fecha futura ya está apuntado, pero aún no ha llegado su día. Por gasto fijo: su mes.
async function waitingMonths(env, userId) {
  const { results } = await env.DB.prepare("SELECT ingest_key AS k, occurred_at AS at FROM charges WHERE user_id = ? AND ingest_key LIKE 'fijo:%' AND occurred_at > ?").bind(userId, Date.now()).all();
  const out = new Map();
  for (const r of results) {
    const [, id, month] = r.k.split(":");
    if (isFuture(r.at) && !(out.get(Number(id)) <= month)) out.set(Number(id), month);
  }
  return out;
}
// El pago de este mes, si ya se ha cobrado (y no se ha borrado). Por gasto fijo: el id de su pago.
async function chargedNow(env, userId) {
  const month = monthKey(Date.now());
  const { results } = await env.DB.prepare("SELECT id, ingest_key AS k, occurred_at AS at FROM charges WHERE user_id = ? AND ingest_key LIKE 'fijo:%:' || ?").bind(userId, month).all();
  return new Map(results.filter((r) => !isFuture(r.at)).map((r) => [Number(r.k.split(":")[1]), r.id]));
}
const dropWaiting = (env, userId, id, month) => env.DB.prepare("DELETE FROM charges WHERE user_id = ? AND ingest_key = ?").bind(userId, `fijo:${id}:${month}`);

// Último mes en que se cobra: null = sin límite. Devuelve si vale, contando desde el mes del próximo cobro.
export const validEnd = (end, from) => end === null || (typeof end === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(end) && end >= from && end <= shiftMonth(from, MAX_MONTHS));

// Apunta los que tocan. La clave "fijo:id:mes" es única: dos dispositivos a la vez no lo apuntan dos veces, y si se borra
// un mes no vuelve a aparecer. Devuelve si ha apuntado algo.
export async function applyFixed(env, userId, rows) {
  const stmts = [];
  // Si su categoría ha terminado, el gasto se apunta igual pero espera en Por revisar a que se le ponga otra.
  const cats = rows.length ? (await categoriesStmt(env, userId).all()).results : [];
  const catIn = (f, m) => (cats.some((c) => c.id === f.category_id && activeIn(c, m)) ? f.category_id : null);
  for (const f of rows) {
    const months = dueMonths(f.last_month, f.day, Date.now(), f.end_month);
    if (!months.length) continue;
    for (const m of months) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO charges (user_id, amount_cents, merchant_raw, merchant_key, merchant_name, card_id, category_id, status, source, occurred_at, created_at, concept, ingest_key, shared_cents)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?) ON CONFLICT(user_id, ingest_key) DO NOTHING`
        ).bind(userId, f.amount_cents, f.name, f.merchant_key, f.name, f.card_id, catIn(f, m), catIn(f, m) ? "done" : "pending", dueDate(m, f.day), Date.now(), f.concept, `fijo:${f.id}:${m}`, f.shared_cents)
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
    `INSERT INTO fixed_expenses (user_id, name, merchant_key, concept, amount_cents, category_id, card_id, day, last_month, created_at, client_key, end_month, shared_cents)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(userId, c.name, c.key, c.concept, c.amount, c.categoryId, c.cardId, Number(dateKey(c.when).slice(8)), month > before ? month : before, Date.now(), c.clientKey, c.endMonth, c.shared)
    .run();
  return res.meta.last_row_id;
}

// Crear uno sin apuntar antes un gasto (la bienvenida): { name, amountCents, categoryId, day, clientKey }. Cuenta desde este mes: si
// su día ya ha pasado se apunta al abrir el mes, y si no, espera. Reenviarlo con la misma clave no lo duplica.
async function create(request, env, user) {
  const b = await readJson(request);
  const name = String(b.name || "").trim().slice(0, 80);
  const amount = Math.round(Number(b.amountCents));
  if (!name) return json({ error: "Ponle un nombre al gasto." }, 400);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) return json({ error: "Escribe un importe." }, 400);
  if (!Number.isInteger(b.day) || b.day < 1 || b.day > 31) return json({ error: "Elige el día del mes." }, 400);
  if (typeof b.clientKey !== "string" || !/^[\w-]{8,64}$/.test(b.clientKey)) return json({ error: "Falta la clave del gasto." }, 400);
  const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?").bind(Number.isInteger(b.categoryId) ? b.categoryId : -1, user.id).first();
  if (!cat) return json({ error: "Elige una categoría." }, 400);
  const key = "fijo:" + b.clientKey;
  const old = await env.DB.prepare("SELECT id FROM fixed_expenses WHERE user_id = ? AND client_key = ?").bind(user.id, key).first();
  if (old) return json({ id: old.id, already: true });
  const now = Date.now();
  const res = await env.DB.prepare(
    `INSERT INTO fixed_expenses (user_id, name, merchant_key, concept, amount_cents, category_id, card_id, day, last_month, created_at, client_key, end_month)
     VALUES (?, ?, ?, NULL, ?, ?, NULL, ?, ?, ?, ?, NULL)`
  ).bind(user.id, name, normalize(name), amount, cat.id, b.day, shiftMonth(monthKey(now), -1), now, key).run();
  return json({ id: res.meta.last_row_id }, 201);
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
      `SELECT id, name, merchant_key = '' AS noMerchant, concept, amount_cents AS amountCents, shared_cents AS sharedCents, category_id AS categoryId, card_id AS cardId, day, last_month AS lastMonth, end_month AS endMonth
       FROM fixed_expenses WHERE user_id = ? AND (end_month IS NULL OR end_month > last_month) ORDER BY day, id`
    ).bind(user.id),
    categoriesStmt(env, user.id),
    env.DB.prepare("SELECT id, name, last4, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
  ]);
  const calendar = calendarOf(Date.now());
  const [waiting, charged] = await Promise.all([waitingMonths(env, user.id), chargedNow(env, user.id)]);
  // monthDay: el día en que cae este mes (el 31 puede ser el 30 o el 28).
  // charged: el de este mes ya se ha cobrado. nextMonth: el del próximo cobro; endMonth: el del último, o null si no tiene límite.
  const items = rowsRes.results.map(({ lastMonth, ...f }) => {
    const nextMonth = waiting.get(f.id) || shiftMonth(lastMonth, 1);
    return { ...f, monthDay: Math.min(f.day, calendar.days), charged: charged.has(f.id), nextMonth, nextAt: dueDate(nextMonth, f.day) };
  });
  return json({ items, calendar, totalCents: items.reduce((a, f) => a + f.amountCents, 0), categories: choosable(catsRes.results), cards: cardsRes.results });
}

// Cambiar uno vale para los próximos cobros; lo ya cobrado no se toca, salvo el pago de este mes si llega
// thisMonth: true (su fecha se queda). Sin endMonth en lo que llega, el límite se queda igual.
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
  const old = await env.DB.prepare("SELECT last_month, end_month, shared_cents FROM fixed_expenses WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!old) return json({ error: "Ese gasto fijo ya no existe." }, 404);
  const shared = b.sharedCents === undefined ? (amount > 0 ? old.shared_cents : 0) : b.sharedCents;
  if (!validShared(shared, amount)) return json({ error: "Lo que te devuelven tiene que ser menos de lo que pagaste." }, 400);
  const wait = (await waitingMonths(env, user.id)).get(id);
  const last = wait ? shiftMonth(wait, -1) : old.last_month;
  const end = b.endMonth === undefined ? old.end_month : b.endMonth;
  if (b.endMonth !== undefined && !validEnd(end, shiftMonth(last, 1))) return json({ error: "Elige hasta qué mes se cobra." }, 400);
  const paid = b.thisMonth === true ? (await chargedNow(env, user.id)).get(id) : null;
  await env.DB.batch([
    ...(paid
      ? [
          env.DB.prepare(
            "UPDATE charges SET merchant_raw = ?1, merchant_name = ?1, merchant_key = ?2, concept = ?3, amount_cents = ?4, category_id = ?5, card_id = ?6, shared_cents = ?9, status = 'done' WHERE id = ?7 AND user_id = ?8"
          ).bind(typed || cat.name, normalize(typed), concept, amount, cat.id, cardId, paid, user.id, shared),
        ]
      : []),
    // El que esperaba a su día se quita y vuelve a salir con los datos nuevos.
    ...(wait ? [dropWaiting(env, user.id, id, wait)] : []),
    env.DB.prepare(
      "UPDATE fixed_expenses SET name = ?, merchant_key = ?, concept = ?, amount_cents = ?, category_id = ?, card_id = ?, day = ?, last_month = ?, end_month = ?, shared_cents = ? WHERE id = ? AND user_id = ?"
    ).bind(typed || cat.name, normalize(typed), concept, amount, cat.id, cardId, b.day, last, end, shared, id, user.id),
  ]);
  return json({ ok: true });
}

// Lo ya cobrado se queda; el que esperaba a su día se va con él. undo: recién creado por error (en la bienvenida): se va también
// el pago de este mes.
async function remove(request, env, user, id) {
  const { undo } = await readJson(request);
  const wait = (await waitingMonths(env, user.id)).get(id);
  const res = await env.DB.prepare("DELETE FROM fixed_expenses WHERE id = ? AND user_id = ?").bind(id, user.id).run();
  if (res.meta.changes && wait) await dropWaiting(env, user.id, id, wait).run();
  if (res.meta.changes && undo === true) await dropWaiting(env, user.id, id, monthKey(Date.now())).run();
  return res.meta.changes ? json({ ok: true }) : json({ error: "Ese gasto fijo ya no existe." }, 404);
}

export async function handleFixed(request, env, url, user) {
  if (url.pathname === "/api/fixed" && request.method === "GET") return list(env, user);
  if (url.pathname === "/api/fixed" && request.method === "POST") return create(request, env, user);
  const match = url.pathname.match(/^\/api\/fixed\/(\d+)(\/delete)?$/);
  if (!match || request.method !== "POST") return null;
  return match[2] ? remove(request, env, user, Number(match[1])) : update(request, env, user, Number(match[1]));
}
