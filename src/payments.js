// Pagos de Apple Pay: enlace personal, recepción desde Atajos y pantalla "Por revisar".
import { activeIn, categoriesStmt, choosable } from "./categories.js";
import { merchantInfo } from "./merchants.js";
import { notifyUser } from "./push.js";
import { dateKey, json, monthKey, randomToken, readJson, sha256, validShared } from "./util.js";
import { foreignCurrency, parseAmount } from "../public/js/importe.js";

export { parseAmount };

// Un salto de línea o tabulador sin escapar dentro de un texto (p. ej. un comercio con dos líneas)
// rompe el JSON entero y el pago se perdía en silencio: se escapan antes de leer.
export function escapeControls(t) {
  let out = "";
  let inStr = false;
  let esc = false;
  for (const ch of t) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      else if (ch === "\n") {
        out += "\\n";
        continue;
      } else if (ch === "\r") {
        out += "\\r";
        continue;
      } else if (ch === "\t") {
        out += "\\t";
        continue;
      }
    } else if (ch === '"') inStr = true;
    out += ch;
  }
  return out;
}

// Saca todos los objetos JSON de un texto: uno solo, una lista, o varios seguidos
// (así llegan los pagos que el atajo tenía guardados en el iPhone sin conexión).
export function parseObjects(text) {
  const t = escapeControls(String(text || "").trim());
  if (!t) return [];
  try {
    const v = JSON.parse(t);
    return (Array.isArray(v) ? v : [v]).filter((o) => o && typeof o === "object");
  } catch {}
  const out = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === "}" && depth > 0) {
      depth--;
      if (depth === 0) {
        try {
          out.push(JSON.parse(t.slice(start, i + 1)));
        } catch {}
      }
    }
  }
  return out;
}

// En SQL: la categoría se usa en ese mes (el mes va dos veces). Un comercio recordado en una terminada vuelve a preguntar.
const NOT_ENDED = (col) => `NOT EXISTS (SELECT 1 FROM category_breaks b WHERE b.category_id = ${col} AND b.from_month <= ? AND (b.to_month IS NULL OR ? < b.to_month))`;

async function readPayments(request) {
  const type = request.headers.get("content-type") || "";
  const objects = type.includes("form") ? [Object.fromEntries(await request.formData())] : parseObjects(await request.text());
  // La cola del iPhone puede venir como texto dentro de un JSON: {"cola": "{...}\n{...}"}
  const out = [];
  out.fromQueue = false;
  for (const o of objects) {
    const cola = pick(o, "cola", "queue");
    if (cola !== undefined) out.fromQueue = true;
    if (typeof cola === "string") out.push(...parseObjects(cola));
    else if (cola && typeof cola === "object") out.push(...(Array.isArray(cola) ? cola : [cola]));
    else out.push(o);
  }
  return out;
}

// Busca un campo sin importar mayúsculas ni espacios alrededor: Atajos puede mandar "Importe" o
// "cola " (el teclado del iPhone añade un espacio al aceptar una sugerencia).
function pick(body, ...names) {
  for (const key of Object.keys(body)) {
    if (names.includes(key.trim().toLowerCase())) return body[key];
  }
  return undefined;
}

// Tarjetas que encajan con el nombre que manda Wallet. Varias = tarjetas que se llaman igual:
// hay que preguntar con cuál se pagó.
function matchCards(cards, walletCard) {
  if (!walletCard) return [];
  const w = walletCard.toLowerCase();
  const byName = cards.filter((c) => c.wallet_name && c.wallet_name.toLowerCase() === w);
  if (byName.length) return byName;
  const byDigits = cards.find((c) => c.last4 && w.includes(c.last4));
  return byDigits ? [byDigits] : [];
}

// Entre varias tarjetas posibles, la que se usó la última vez en ese comercio.
async function guessCard(env, userId, merchantKey, candidates) {
  const ids = candidates.map((c) => c.id);
  const row = await env.DB.prepare(
    `SELECT card_id FROM charges WHERE user_id = ? AND merchant_key = ? AND card_id IN (${ids.map(() => "?").join(",")})
     ORDER BY occurred_at DESC LIMIT 1`
  )
    .bind(userId, merchantKey, ...ids)
    .first();
  return row ? row.card_id : null;
}

// Deja constancia de cada intento (sin importes ni comercios) para poder diagnosticar un atajo que no llega.
// Nunca puede romper la ingesta: si falla, solo se avisa en los registros.
async function logIngest(env, request, row) {
  try {
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO ingest_log (at, user_id, via, status, reason, objects, received, added, fields, content_type, user_agent, token_hint)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        now,
        row.userId ?? null,
        row.via,
        row.status,
        row.reason ?? null,
        row.objects ?? 0,
        row.received ?? 0,
        row.added ?? 0,
        row.fields ?? null,
        (request.headers.get("content-type") || "").slice(0, 80),
        (request.headers.get("user-agent") || "").slice(0, 120),
        row.tokenHint ?? null
      )
      .run();
    await env.DB.prepare("DELETE FROM ingest_log WHERE at < ?").bind(now - 60 * 86400000).run();
  } catch (err) {
    console.log("ingest_log", String(err));
  }
}

// Entrada de pagos con el enlace personal (atajo de la PWA, sin sesión).
export async function ingest(request, env, token, ctx) {
  const hint = String(token || "").slice(0, 8);
  if (request.method !== "POST") {
    await logIngest(env, request, { via: "enlace", status: 405, reason: "método " + request.method, tokenHint: hint });
    return json({ error: "Usa POST." }, 405);
  }
  if (!token || !token.startsWith("dpr_")) {
    await logIngest(env, request, { via: "enlace", status: 401, reason: "enlace sin dpr_", tokenHint: hint });
    return json({ error: "Enlace no válido." }, 401);
  }
  const user = await env.DB.prepare("SELECT id FROM users WHERE ingest_token = ?").bind(token).first();
  if (!user) {
    await logIngest(env, request, { via: "enlace", status: 401, reason: "enlace desconocido", tokenHint: hint });
    return json({ error: "Enlace no válido." }, 401);
  }
  return ingestFor(request, env, user, "enlace", ctx, new URL(request.url).origin);
}

// Lo mismo con la sesión del usuario: lo usará la acción de Atajos de la app nativa (App Intent).
async function ingestWithSession(request, env, user, ctx) {
  return ingestFor(request, env, user, "sesion", ctx, new URL(request.url).origin);
}

async function ingestFor(request, env, user, via, ctx, origin) {
  let all;
  try {
    all = await readPayments(request);
  } catch (err) {
    await logIngest(env, request, { userId: user.id, via, status: 400, reason: "cuerpo ilegible: " + String(err).slice(0, 80) });
    throw err;
  }
  const payments = all.slice(0, 200);
  console.log("ingest", { via, contentType: request.headers.get("content-type"), objetos: payments.length });
  const { results: cards } = await env.DB.prepare("SELECT id, wallet_name, last4 FROM cards WHERE user_id = ?").bind(user.id).all();
  let received = 0;
  let added = 0;
  let unread = 0; // guardados en Por revisar sin importe
  let failed = 0;
  const fieldNames = new Set();
  const badAmounts = [];
  const note = (status, reason) =>
    logIngest(env, request, {
      userId: user.id,
      via,
      status,
      reason,
      objects: payments.length,
      received,
      added,
      fields: [...fieldNames].slice(0, 20).join(","),
    });

  for (const body of payments) {
    for (const k of Object.keys(body)) fieldNames.add(k.slice(0, 30));
    const amountRaw = pick(body, "importe", "amount", "cantidad", "monto", "total", "precio", "price");
    const amount = parseAmount(amountRaw);
    const readable = Number.isFinite(amount) && amount !== 0;
    const raw = String(pick(body, "comercio", "merchant", "tienda", "establecimiento", "store") ?? "").trim().slice(0, 120) || "Desconocido";
    if (!readable) {
      // Queda en los registros qué llegó y por qué no valió (solo nombres de campo, sin datos del pago).
      console.log("ingest descartado", { via, campos: Object.keys(body), importe: typeof amountRaw === "string" ? amountRaw.slice(0, 30) : amountRaw });
      // Para el registro: cómo venía el importe que no se pudo leer (vacío, sin cifras…).
      if (badAmounts.length < 3) badAmounts.push(amountRaw === undefined ? "sin campo" : JSON.stringify(amountRaw).slice(0, 24));
      // Un cargo de 0 € no es un gasto, y sin importe ni comercio no hay pago que guardar.
      if (amount === 0 || raw === "Desconocido") continue;
    } else received++;
    // Importe ilegible o en otra moneda: el pago se guarda, pero espera en Por revisar a que se escriba en euros
    // (el atajo ya ha vaciado su cola: si no se guardara aquí, se perdería).
    const amountNote = !readable || foreignCurrency(amountRaw) ? String(amountRaw ?? "").trim().slice(0, 40) : null;

    const walletCard = String(pick(body, "tarjeta", "card", "card or pass", "tarjeta o pase") ?? "").trim().slice(0, 80);
    const fecha = pick(body, "fecha", "date", "current date", "fecha actual");
    let date = new Date(fecha || Date.now());
    if (Number.isNaN(date.getTime()) || date.getTime() > Date.now() + 86400000) date = new Date();
    // Con fecha, el mismo pago reenviado (p. ej. desde la cola sin conexión) no se duplica.
    const key = fecha ? await sha256([fecha, amountRaw, raw, walletCard].join("|")) : null;

    const m = merchantInfo(raw);
    const matches = matchCards(cards, walletCard);
    const cardCheck = matches.length > 1;
    const cardId = cardCheck ? await guessCard(env, user.id, m.key, matches) : matches.length ? matches[0].id : null;
    const rule = await env.DB.prepare("SELECT category_id FROM merchant_rules WHERE user_id = ? AND merchant_key = ? AND " + NOT_ENDED("merchant_rules.category_id"))
      .bind(user.id, m.key, monthKey(date.getTime()), monthKey(date.getTime()))
      .first();
    const own = await env.DB.prepare("SELECT name FROM merchant_names WHERE user_id = ? AND merchant_key = ?")
      .bind(user.id, m.key)
      .first();
    // Con dos tarjetas que se llaman igual, el pago no se coloca solo aunque el comercio esté recordado.
    const autoCat = rule && !cardCheck && amountNote === null ? rule.category_id : null;

    let res;
    try {
      // Solo el repetido se ignora; antes "OR IGNORE" tragaba cualquier otro error y el pago se perdía sin avisar.
      res = await env.DB.prepare(
        `INSERT INTO charges (user_id, amount_cents, merchant_raw, merchant_key, merchant_name, card_id, wallet_card,
           category_id, status, source, occurred_at, created_at, ingest_key, card_check, amount_raw)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'applepay', ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, ingest_key) DO NOTHING`
      )
        .bind(
          user.id,
          readable ? Math.round(amount * 100) : 0,
          raw,
          m.key,
          own ? own.name : m.name,
          cardId,
          walletCard || null,
          autoCat,
          autoCat ? "done" : "pending",
          date.getTime(),
          Date.now(),
          key,
          cardCheck ? 1 : 0,
          amountNote
        )
        .run();
    } catch (err) {
      failed++;
      console.error("ingest fallo al guardar", String(err));
      continue;
    }
    if (readable) added += res.meta.changes;
    else unread += res.meta.changes;
  }

  // Cada pago nuevo (categorizado solo o por revisar) avisa a los dispositivos con los avisos activados
  // (sin retrasar la respuesta).
  if (added || unread) {
    const job = notifyUser(env, user.id, origin).catch((err) => console.log("push", String(err)));
    if (ctx) ctx.waitUntil(job);
  }

  // Si no se pudo guardar nada, error visible en el atajo (no un "bien" falso).
  if (failed && !added && !unread) {
    await note(500, "no se pudo guardar");
    return json({ error: "No se pudo guardar el pago." }, 500);
  }
  // Una cola vacía (envío nocturno sin pagos pendientes) no es un error. Pero una cola con pagos
  // cuyo importe no se pudo leer sí: antes respondía "ok" y el pago se perdía sin aviso.
  if (!received && all.fromQueue && !payments.length) {
    await note(200, "cola vacía");
    return json({ ok: true, recibidos: 0, nuevos: 0 });
  }
  if (!received) {
    console.log("ingest sin importe", { via, objetos: payments.length });
    await note(400, payments.length ? "importe ilegible: " + badAmounts.join(" | ") : "sin objetos legibles");
    return json({ error: unread ? "No se pudo leer el importe. El pago está en Por revisar para escribirlo." : "Falta el importe." }, 400);
  }
  // Si parte de la cola no se pudo leer, queda constancia aunque el resto haya entrado.
  const lost = payments.length - received;
  await note(201, (added ? "ok" : "repetido") + (lost ? `; ${lost} con importe ilegible: ${badAmounts.join(" | ")}` : ""));
  return json({ ok: true, recibidos: received, nuevos: added, ...(unread ? { sinImporte: unread } : {}) }, 201);
}

// Nombre que escribe el usuario para un comercio: vacío o demasiado largo no vale.
export function cleanMerchantName(name) {
  const s = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  return s && s.length <= 60 ? s : null;
}

// Fichas "Tus comercios": los nombres que ya usa, con la categoría de su último pago.
export const merchantsStmt = (env, userId) =>
  env.DB.prepare(
    `SELECT merchant_name AS name, category_id AS categoryId, MAX(occurred_at) AS last, COUNT(*) AS n
     FROM charges WHERE user_id = ? AND status = 'done' GROUP BY merchant_name COLLATE NOCASE ORDER BY n DESC, last DESC LIMIT 60`
  ).bind(userId);
export const toMerchants = (results) => results.map((r) => ({ name: r.name, categoryId: r.categoryId }));

// Recuerda el nombre del comercio y se lo pone a todos sus pagos (los de antes y los que lleguen).
export function renameMerchantStmts(env, userId, merchantKey, name) {
  return [
    env.DB.prepare("INSERT OR REPLACE INTO merchant_names (user_id, merchant_key, name, created_at) VALUES (?, ?, ?, ?)").bind(
      userId,
      merchantKey,
      name,
      Date.now()
    ),
    env.DB.prepare("UPDATE charges SET merchant_name = ? WHERE user_id = ? AND merchant_key = ?").bind(name, userId, merchantKey),
  ];
}

async function applePayLink(env, url, user) {
  let row = await env.DB.prepare("SELECT ingest_token FROM users WHERE id = ?").bind(user.id).first();
  let token = row && row.ingest_token;
  if (!token) {
    token = "dpr_" + randomToken(18);
    await env.DB.prepare("UPDATE users SET ingest_token = ? WHERE id = ?").bind(token, user.id).run();
  }
  return json({ link: `${url.origin}/api/ingest/${token}`, token });
}

// Enlace nuevo: el anterior deja de valer al momento (por si se ha compartido sin querer).
async function renewLink(env, url, user) {
  await env.DB.prepare("UPDATE users SET ingest_token = ? WHERE id = ?").bind("dpr_" + randomToken(18), user.id).run();
  return applePayLink(env, url, user);
}

// Días que lleva sin llegar ningún pago, si son demasiados para esa persona; si no, 0. El margen es su racha más larga sin
// pagos más dos días, entre 4 y 14. Con menos de cinco días de pagos aún no se sabe cuál es su costumbre.
export function quietDays(times, now = Date.now()) {
  const days = [...new Set(times.map((t) => Date.parse(dateKey(t)) / 86400000))];
  if (days.length < 5) return 0;
  let longest = 0;
  for (let i = 1; i < days.length; i++) longest = Math.max(longest, days[i] - days[i - 1]);
  const since = Date.parse(dateKey(now)) / 86400000 - days[days.length - 1];
  return since >= Math.min(14, Math.max(4, longest + 2)) ? since : 0;
}

// Cómo va la conexión con el atajo, contado para el usuario: el último pago que entró y, si lo último que mandó
// el atajo no valió, qué arreglar. state: "ok" | "quiet" (hace demasiados días que no llega nada) | "error" |
// "empty" (llegó, pero sin pagos) | "none".
export async function connection(env, user, now = Date.now()) {
  const [paidRes, daysRes, logRes] = await env.DB.batch([
    env.DB.prepare("SELECT created_at AS at FROM charges WHERE user_id = ? AND source = 'applepay' ORDER BY created_at DESC LIMIT 1").bind(user.id),
    // Un renglón por cada día con pagos, de los últimos 90.
    env.DB.prepare(
      "SELECT MAX(created_at) AS at FROM charges WHERE user_id = ? AND source = 'applepay' AND created_at > ? GROUP BY created_at / 86400000 ORDER BY at"
    ).bind(user.id, now - 90 * 86400000),
    env.DB.prepare("SELECT at, status, reason FROM ingest_log WHERE user_id = ? ORDER BY at DESC, id DESC LIMIT 1").bind(user.id),
  ]);
  const paid = paidRes.results[0];
  const log = logRes.results[0];
  const out = { state: paid ? "ok" : "none", lastPaymentAt: paid ? paid.at : null, lastAttemptAt: log ? log.at : null, problem: null };
  const quiet = quietDays(daysRes.results.map((r) => r.at), now);
  if (quiet) {
    out.state = "quiet";
    out.quietDays = quiet;
  }
  if (!log) return out;
  const reason = log.reason || "";
  if (log.status >= 400) {
    out.state = "error";
    out.problem = reason.startsWith("importe ilegible")
      ? "Llegó un pago sin importe. En «Guarda cada pago», elige la variable Cantidad."
      : reason.startsWith("sin objetos") || reason.startsWith("cuerpo")
        ? "Llegó un pago que no se puede leer. Revisa el campo «cola» de DIPPER SEND."
        : "El último envío falló. Haz otro pago o vuelve a ejecutar DIPPER SEND.";
  } else if (reason === "cola vacía" && !paid) out.state = "empty";
  return out;
}

async function pending(env, user) {
  // Cinco consultas en un solo viaje a la base.
  const [catsRes, pendingRes, cardsRes, rulesRes, merchantsRes] = await env.DB.batch([
    categoriesStmt(env, user.id),
    env.DB.prepare(
      `SELECT ch.id, ch.amount_cents, ch.shared_cents, ch.merchant_raw, ch.merchant_key, ch.merchant_name, ch.wallet_card, ch.occurred_at, ch.amount_raw,
              ch.card_id, ch.card_check, ca.name AS card_name, ca.last4 AS card_last4, ca.color AS card_color
       FROM charges ch LEFT JOIN cards ca ON ca.id = ch.card_id
       WHERE ch.user_id = ? AND ch.status = 'pending'
       ORDER BY ch.occurred_at DESC`
    ).bind(user.id),
    env.DB.prepare("SELECT id, name, last4, color, wallet_name FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
    env.DB.prepare("SELECT merchant_key, category_id FROM merchant_rules WHERE user_id = ?").bind(user.id),
    merchantsStmt(env, user.id),
  ]);
  const results = pendingRes.results;
  // Cada pago enseña las de su mes: un regalo de diciembre revisado en enero aún puede ir a Navidad.
  const categories = choosable(catsRes.results);
  const cards = cardsRes.results;
  const rules = rulesRes.results;

  const items = results.map((r) => {
    // Comercio recordado (pago retenido solo por la tarjeta): su categoría; si no, la sugerida por el nombre.
    const rule = rules.find((x) => x.merchant_key === r.merchant_key);
    const slug = merchantInfo(r.merchant_raw).slug;
    const open = categories.filter((c) => activeIn(c, monthKey(r.occurred_at)));
    const sug = (rule && open.find((c) => c.id === rule.category_id)) || (slug && open.find((c) => c.icon === slug));
    const w = (r.wallet_card || "").toLowerCase();
    return {
      id: r.id,
      amountCents: r.amount_cents + r.shared_cents, // lo que se pagó
      sharedCents: r.shared_cents, // lo que te devuelven
      // Texto original si hay que escribir el importe en euros (otra moneda, o ilegible con amountCents = 0).
      amountRaw: r.amount_raw,
      merchantRaw: r.merchant_raw,
      merchant: r.merchant_name,
      occurredAt: r.occurred_at,
      card: r.card_name ? { name: r.card_name, last4: r.card_last4, color: r.card_color } : null,
      walletCard: r.wallet_card,
      suggestedCategoryId: sug ? sug.id : null,
      // Tarjetas que se llaman igual en Wallet: hay que elegir con cuál se pagó (cardId = la adivinada).
      cardCheck: !!r.card_check,
      cardId: r.card_id,
      cardOptions: r.card_check
        ? cards.filter((c) => c.wallet_name && c.wallet_name.toLowerCase() === w).map(({ id, name, last4, color }) => ({ id, name, last4, color }))
        : [],
    };
  });
  return json({ items, categories, merchants: toMerchants(merchantsRes.results) });
}

async function confirm(request, env, user, id) {
  const { categoryId, remember, name, cardId, sharedCents } = await readJson(request);
  const charge = await env.DB.prepare(
    "SELECT id, amount_cents, shared_cents, merchant_key, merchant_name, card_check FROM charges WHERE id = ? AND user_id = ? AND status = 'pending'"
  )
    .bind(id, user.id)
    .first();
  if (!charge) return json({ error: "Ese pago ya no está pendiente." }, 404);
  if (!charge.amount_cents) return json({ error: "Escribe antes el importe de este pago." }, 400);
  const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?").bind(Number.isInteger(categoryId) ? categoryId : -1, user.id).first();
  if (!cat) return json({ error: "Elige una categoría." }, 400);
  const newName = name === undefined ? null : cleanMerchantName(name);
  if (name !== undefined && !newName) return json({ error: "Escribe el nombre del comercio." }, 400);
  let card = null;
  if (charge.card_check) {
    card = await env.DB.prepare("SELECT id FROM cards WHERE id = ? AND user_id = ?").bind(Number.isInteger(cardId) ? cardId : -1, user.id).first();
    if (!card) return json({ error: "Elige con qué tarjeta pagaste." }, 400);
  }

  // Compartido: del importe se resta lo que te devuelven. Sin sharedCents se queda como estaba.
  const paid = charge.amount_cents + charge.shared_cents;
  const shared = sharedCents === undefined ? charge.shared_cents : sharedCents;
  if (!validShared(shared, paid - shared)) return json({ error: "Lo que te devuelven tiene que ser menos de lo que pagaste." }, 400);

  const stmts = [env.DB.prepare("UPDATE charges SET status = 'done', category_id = ?, amount_cents = ?, shared_cents = ? WHERE id = ?").bind(cat.id, paid - shared, shared, charge.id)];
  if (card) stmts.push(env.DB.prepare("UPDATE charges SET card_id = ? WHERE id = ?").bind(card.id, charge.id));
  if (newName && newName !== charge.merchant_name) {
    // Recordando el comercio, el nombre vale para todos sus pagos; si no, solo para este.
    if (remember) stmts.push(...renameMerchantStmts(env, user.id, charge.merchant_key, newName));
    else stmts.push(env.DB.prepare("UPDATE charges SET merchant_name = ? WHERE id = ?").bind(newName, charge.id));
  }
  await env.DB.batch(stmts);

  let appliedIds = [];
  if (remember) {
    await env.DB.prepare("INSERT OR REPLACE INTO merchant_rules (user_id, merchant_key, category_id, created_at) VALUES (?, ?, ?, ?)")
      .bind(user.id, charge.merchant_key, cat.id, Date.now())
      .run();
    // Los otros pagos pendientes del mismo comercio se colocan solos (menos los que esperan tarjeta o importe).
    const { results } = await env.DB.prepare(
      "UPDATE charges SET status = 'done', category_id = ? WHERE user_id = ? AND status = 'pending' AND merchant_key = ? AND card_check = 0 AND amount_raw IS NULL RETURNING id"
    )
      .bind(cat.id, user.id, charge.merchant_key)
      .all();
    appliedIds = results.map((r) => r.id);
  }
  return json({ ok: true, appliedIds });
}

async function undo(request, env, user, id) {
  const { forgetRule, appliedIds } = await readJson(request);
  const charge = await env.DB.prepare("SELECT id, merchant_key, category_id FROM charges WHERE id = ? AND user_id = ?")
    .bind(id, user.id)
    .first();
  if (!charge) return json({ error: "No encontrado." }, 404);

  const ids = [charge.id, ...(Array.isArray(appliedIds) ? appliedIds.filter(Number.isInteger) : [])];
  await env.DB.prepare(
    `UPDATE charges SET status = 'pending', category_id = NULL WHERE user_id = ? AND merchant_key = ? AND id IN (SELECT value FROM json_each(?))`
  )
    .bind(user.id, charge.merchant_key, JSON.stringify(ids))
    .run();
  if (forgetRule) {
    await env.DB.prepare("DELETE FROM merchant_rules WHERE user_id = ? AND merchant_key = ? AND category_id = ?")
      .bind(user.id, charge.merchant_key, charge.category_id)
      .run();
  }
  return json({ ok: true });
}

async function pendingCount(env, user) {
  const { c } = await env.DB.prepare("SELECT COUNT(*) AS c FROM charges WHERE user_id = ? AND status = 'pending'").bind(user.id).first();
  return json({ count: c });
}

export async function handlePayments(request, env, url, user, ctx) {
  const p = url.pathname;
  const m = request.method;
  if (m === "GET" && p === "/api/applepay") return applePayLink(env, url, user);
  if (m === "GET" && p === "/api/applepay/status") return json(await connection(env, user));
  if (m === "POST" && p === "/api/applepay/renew") return renewLink(env, url, user);
  if (m === "POST" && p === "/api/pagos") return ingestWithSession(request, env, user, ctx);
  if (m === "GET" && p === "/api/pending") return pending(env, user);
  if (m === "GET" && p === "/api/pending/count") return pendingCount(env, user);
  const match = p.match(/^\/api\/pending\/(\d+)\/(confirm|undo)$/);
  if (match && m === "POST") {
    const id = Number(match[1]);
    return match[2] === "confirm" ? confirm(request, env, user, id) : undo(request, env, user, id);
  }
  return null;
}
