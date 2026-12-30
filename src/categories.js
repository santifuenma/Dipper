// Categorías: las 6 por defecto del diseño, editables y borrables, y las que cree el usuario.
import { json, monthKey, readJson, shiftMonth } from "./util.js";

export const DEFAULT_CATEGORIES = [
  { icon: "sup", name: "Súper", color: "#CDF56B", budget_cents: 38000 },
  { icon: "com", name: "Comida fuera", color: "#FFC2A1", budget_cents: 24000 },
  { icon: "tra", name: "Transporte", color: "#A9D8FF", budget_cents: 18000 },
  { icon: "oci", name: "Ocio", color: "#FFA8D2", budget_cents: 15000 },
  { icon: "rop", name: "Ropa", color: "#CDB6FF", budget_cents: 25000 },
  { icon: "sus", name: "Suscripciones", color: "#98EBC6", budget_cents: 20000 },
];

// Iconos que se pueden elegir (los 6 de partida y los demás). Los dibujos están en public/js/icons.js: deben coincidir.
export const ICONS = [
  ...DEFAULT_CATEGORIES.map((c) => c.icon),
  "cas", "sal", "gim", "via", "reg", "mas", "edu", "caf", "gas", "mov", "fac", "aho", "mus", "cin", "jue", "bel", "trb", "fie", "tec", "coc",
];
// El color es cualquier #RRGGBB: la PWA ofrece una gama de pasteles (public/js/icons.js) pero el servidor no la impone, para no romper colores ya guardados.
const COLOR = /^#[0-9a-f]{6}$/i;

export function seedCategories(env, userId) {
  const now = Date.now();
  const stmt = env.DB.prepare(
    "INSERT INTO categories (user_id, icon, name, color, budget_cents, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  return env.DB.batch(DEFAULT_CATEGORIES.map((c, i) => stmt.bind(userId, c.icon, c.name, c.color, c.budget_cents, i, now)));
}

// La consulta suelta, para poder juntarla con otras en un solo viaje a la base (env.DB.batch).
export const categoriesStmt = (env, userId) =>
  env.DB.prepare(
    `SELECT c.id, c.icon, c.name, c.color, c.budget_cents AS budgetCents,
            (SELECT COUNT(*) FROM charges ch WHERE ch.category_id = c.id) AS charges,
            (SELECT json_group_array(json_array(b.from_month, b.to_month)) FROM category_breaks b WHERE b.category_id = c.id) AS breaks
     FROM categories c WHERE c.user_id = ? ORDER BY c.position, c.id`
  ).bind(userId);

// Los meses en que descansa, tal como los da la consulta: [[desde, hasta que vuelve o null], …].
const breaksOf = (c) => (typeof c.breaks === "string" ? JSON.parse(c.breaks) : c.breaks || []);
// ¿Se usa en ese mes? Una que terminó en diciembre no se usa en enero, pero en diciembre sigue igual.
export const activeIn = (c, month) => !breaksOf(c).some(([from, to]) => from <= month && (!to || month < to));
// Para elegir: todas, con sus meses de descanso (breaks). La pantalla enseña las del mes del gasto, que puede cambiar sin volver
// a preguntar al servidor (inMonth en format.js, la misma regla que activeIn).
export const choosable = (cats) => cats.map((c) => ({ ...c, breaks: breaksOf(c) }));

// Ajustes › Categorías: todas, también las terminadas. lastMonth: último mes en que se usa (o se usó), con lo gastado en él.
export async function listCategories(env, userId, now = Date.now()) {
  const { results } = await categoriesStmt(env, userId).all();
  const current = monthKey(now);
  const out = results.map(({ breaks, ...c }) => {
    const open = breaksOf({ breaks }).find(([, to]) => !to);
    return { ...c, ended: !activeIn({ breaks }, current), lastMonth: open ? shiftMonth(open[0], -1) : null };
  });
  const from = shiftMonth(current, -1);
  const { results: rows } = await env.DB.prepare("SELECT category_id AS id, occurred_at AS at, amount_cents AS cents FROM charges WHERE user_id = ? AND category_id IS NOT NULL AND occurred_at >= ?")
    .bind(userId, Math.min(...[...out.map((c) => c.lastMonth).filter(Boolean), from].map((m) => Date.parse(m + "-01"))) - 86400000)
    .all();
  const spent = (id, month) => rows.filter((r) => r.id === id && monthKey(r.at) === month);
  return out.map((c) => ({
    ...c,
    usedThisMonth: spent(c.id, current).length > 0,
    lastSpentCents: c.lastMonth ? spent(c.id, c.lastMonth).reduce((a, r) => a + r.cents, 0) : null,
  }));
}

// Termina: deja de salir desde ese mes (el que viene, o este si no se dice otro). Sus pagos y presupuestos de antes no se tocan.
async function end(request, env, user, id) {
  const { from } = await readJson(request);
  const current = monthKey(Date.now());
  const next = shiftMonth(current, 1);
  const month = from === undefined ? next : from;
  if (month !== current && month !== next) return json({ error: "Ese mes no es válido." }, 400);
  const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!cat) return json({ error: "Esa categoría ya no existe." }, 404);
  const open = await env.DB.prepare("SELECT 1 FROM category_breaks WHERE category_id = ? AND to_month IS NULL").bind(id).first();
  if (open) return json({ error: "Esa categoría ya está terminada." }, 400);
  // Si volvió este mismo mes, es el mismo descanso que sigue.
  await env.DB.prepare("INSERT INTO category_breaks (category_id, from_month) VALUES (?, ?) ON CONFLICT DO UPDATE SET to_month = NULL").bind(id, month).run();
  return json({ ok: true, lastMonth: shiftMonth(month, -1) });
}

// Vuelve desde este mes, con su nombre, su color y su último presupuesto. Si aún no había terminado, es como si nada.
async function restore(env, user, id) {
  const current = monthKey(Date.now());
  const open = await env.DB.prepare(
    "SELECT b.from_month AS month FROM category_breaks b JOIN categories c ON c.id = b.category_id WHERE c.id = ? AND c.user_id = ? AND b.to_month IS NULL"
  ).bind(id, user.id).first();
  if (!open) return json({ error: "Esa categoría no está terminada." }, 404);
  await (open.month >= current
    ? env.DB.prepare("DELETE FROM category_breaks WHERE category_id = ? AND from_month = ?").bind(id, open.month)
    : env.DB.prepare("UPDATE category_breaks SET to_month = ? WHERE category_id = ? AND from_month = ?").bind(current, id, open.month)
  ).run();
  return json({ ok: true });
}

function validate(body) {
  const name = String(body.name || "").trim().slice(0, 24);
  if (!name) return { error: "Ponle un nombre a la categoría." };
  if (!ICONS.includes(body.icon)) return { error: "Elige un icono." };
  if (typeof body.color !== "string" || !COLOR.test(body.color)) return { error: "Elige un color." };
  return { name, icon: body.icon, color: body.color.toUpperCase() };
}

async function create(request, env, user) {
  const v = validate(await readJson(request));
  if (v.error) return json({ error: v.error }, 400);
  const { pos } = await env.DB.prepare("SELECT COALESCE(MAX(position), -1) + 1 AS pos FROM categories WHERE user_id = ?")
    .bind(user.id)
    .first();
  const res = await env.DB.prepare(
    "INSERT INTO categories (user_id, icon, name, color, budget_cents, position, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)"
  )
    .bind(user.id, v.icon, v.name, v.color, pos, Date.now())
    .run();
  return json({ category: { id: res.meta.last_row_id, ...v } }, 201);
}

async function update(request, env, user, id) {
  const v = validate(await readJson(request));
  if (v.error) return json({ error: v.error }, 400);
  const res = await env.DB.prepare("UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?")
    .bind(v.name, v.icon, v.color, id, user.id)
    .run();
  if (!res.meta.changes) return json({ error: "Esa categoría ya no existe." }, 404);
  return json({ category: { id, ...v } });
}

// Sus pagos vuelven a "Por revisar" y se olvidan los comercios recordados en ella.
async function remove(env, user, id) {
  const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!cat) return json({ error: "Esa categoría ya no existe." }, 404);
  const [moved] = await env.DB.batch([
    env.DB.prepare("UPDATE charges SET status = 'pending', category_id = NULL WHERE category_id = ? AND user_id = ?").bind(id, user.id),
    env.DB.prepare("DELETE FROM merchant_rules WHERE category_id = ? AND user_id = ?").bind(id, user.id),
    env.DB.prepare("DELETE FROM budgets WHERE category_id = ? AND user_id = ?").bind(id, user.id),
    // Sus gastos fijos siguen, pero llegarán a Por revisar hasta que se les ponga otra.
    env.DB.prepare("UPDATE fixed_expenses SET category_id = NULL WHERE category_id = ? AND user_id = ?").bind(id, user.id),
    env.DB.prepare("DELETE FROM category_breaks WHERE category_id = ?").bind(id),
    env.DB.prepare("DELETE FROM categories WHERE id = ? AND user_id = ?").bind(id, user.id),
  ]);
  return json({ ok: true, movedToPending: moved.meta.changes });
}

// Nuevo orden (arrastrando en el Inicio): los ids de sus categorías, en orden; las terminadas pueden faltar y van al final.
// Es el orden en toda la app: Inicio, Ajustes, Por revisar, Pago, Presupuesto y Nuevo gasto.
async function reorder(request, env, user) {
  const { ids } = await readJson(request);
  const { results } = await categoriesStmt(env, user.id).all();
  const mine = new Set(results.map((r) => r.id));
  const list = Array.isArray(ids) ? ids : [];
  const missing = results.filter((c) => !list.includes(c.id));
  const valid = list.length && new Set(list).size === list.length && list.every((id) => mine.has(id)) && missing.every((c) => breaksOf(c).length);
  if (!valid) return json({ error: "No se ha podido guardar el orden. Inténtalo de nuevo." }, 400);
  await env.DB.batch([...list, ...missing.map((c) => c.id)].map((id, i) => env.DB.prepare("UPDATE categories SET position = ? WHERE id = ? AND user_id = ?").bind(i, id, user.id)));
  return json({ ok: true });
}

export async function handleCategories(request, env, url, user) {
  const p = url.pathname;
  const m = request.method;
  if (p === "/api/categories" && m === "GET") return json({ categories: await listCategories(env, user.id) });
  if (p === "/api/categories" && m === "POST") return create(request, env, user);
  if (p === "/api/categories/order" && m === "POST") return reorder(request, env, user);
  const match = p.match(/^\/api\/categories\/(\d+)(?:\/(delete|end|restore))?$/);
  if (match && m === "POST") {
    const id = Number(match[1]);
    if (match[2] === "end") return end(request, env, user, id);
    if (match[2] === "restore") return restore(env, user, id);
    return match[2] ? remove(env, user, id) : update(request, env, user, id);
  }
  return null;
}
