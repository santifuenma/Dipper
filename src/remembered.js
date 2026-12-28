// Comercios recordados: los que se colocan solos en una categoría. Ver la lista, cambiar su categoría u olvidarlos.
import { categoriesStmt } from "./categories.js";
import { merchantInfo } from "./merchants.js";
import { json, readJson } from "./util.js";

async function list(env, user) {
  const [rulesRes, catsRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT r.merchant_key AS key, r.category_id AS categoryId,
              (SELECT COUNT(*) FROM charges ch WHERE ch.user_id = r.user_id AND ch.merchant_key = r.merchant_key) AS payments,
              COALESCE(n.name, (SELECT ch.merchant_name FROM charges ch WHERE ch.user_id = r.user_id AND ch.merchant_key = r.merchant_key
                                ORDER BY ch.occurred_at DESC LIMIT 1)) AS name
       FROM merchant_rules r LEFT JOIN merchant_names n ON n.user_id = r.user_id AND n.merchant_key = r.merchant_key
       WHERE r.user_id = ?`
    ).bind(user.id),
    categoriesStmt(env, user.id),
  ]);
  // Sin pagos ni nombre propio (se borraron todos), el nombre sale de la clave.
  const merchants = rulesRes.results.map((r) => ({ ...r, name: r.name || merchantInfo(r.key).name }));
  merchants.sort((a, b) => a.name.localeCompare(b.name, "es"));
  return json({ merchants, categories: catsRes.results });
}

// { key, categoryId }: los próximos pagos van a esa categoría. categoryId null = olvidarlo (volverá a preguntar).
// Los pagos que ya están colocados no se mueven.
async function save(request, env, user) {
  const { key, categoryId } = await readJson(request);
  const gone = json({ error: "Ese comercio ya no está recordado." }, 404);
  if (typeof key !== "string") return gone;
  if (categoryId === null) {
    const res = await env.DB.prepare("DELETE FROM merchant_rules WHERE user_id = ? AND merchant_key = ?").bind(user.id, key).run();
    return res.meta.changes ? json({ ok: true }) : gone;
  }
  const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?").bind(Number.isInteger(categoryId) ? categoryId : -1, user.id).first();
  if (!cat) return json({ error: "Elige una categoría." }, 400);
  const res = await env.DB.prepare("UPDATE merchant_rules SET category_id = ? WHERE user_id = ? AND merchant_key = ?").bind(cat.id, user.id, key).run();
  return res.meta.changes ? json({ ok: true }) : gone;
}

export async function handleRemembered(request, env, url, user) {
  if (url.pathname !== "/api/remembered") return null;
  if (request.method === "GET") return list(env, user);
  if (request.method === "POST") return save(request, env, user);
  return null;
}
