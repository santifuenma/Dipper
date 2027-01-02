// Movimientos: datos de un mes (Inicio, tarjeta, categoría, lista) y cambiar o borrar un pago.
import { eurosInt, leftShown } from "../public/js/format.js";
import { applyBudgets, budgetsStmt, cutPlan, monthStarts } from "./budget.js";
import { activeIn, categoriesStmt, choosable } from "./categories.js";
import { activeStmt, applyFixed, createFixed, upcomingFixed, validEnd } from "./fixed.js";
import { merchantInfo, normalize } from "./merchants.js";
import { leftoverOf, leftoverSaved, leftoversStmt } from "./leftover.js";
import { isPayday } from "./payday.js";
import { availableOf, savedStmt, savingsTurn, spareOf, unsavedOf } from "./savings.js";
import { cleanMerchantName, merchantsStmt, renameMerchantStmts, toMerchants } from "./payments.js";
import { dateKey, isFuture, json, justStarted, monthKey, readJson, shiftMonth, validShared } from "./util.js";

// Días que quedan del mes después de hoy, en hora de Madrid (para "tocan X € al día").
export function daysLeftInMonth(now = Date.now()) {
  const [y, mo, d] = dateKey(now).split("-").map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate() - d;
}

const sumBy = (list, key) => {
  const m = new Map();
  for (const c of list) if (c[key]) m.set(c[key], (m.get(c[key]) || 0) + c.amountCents);
  return m;
};

// Las cifras que enseñan las pantallas, calculadas aquí para que la app (web o nativa) solo las muestre.
// Los totales son siempre del mes entero; `charges` puede venir filtrada por tarjeta o categoría.
export function monthSummary({ month, current, charges, cards, categories, monthlyBudgetCents, unsavedCents = 0, previous = null, now = Date.now() }) {
  const total = charges.reduce((a, c) => a + c.amountCents, 0);
  const noCardCents = charges.filter((c) => !c.cardId).reduce((a, c) => a + c.amountCents, 0);
  const byCard = sumBy(charges, "cardId");
  // Para los porcentajes: con más devuelto que gastado en una tarjeta, las demás pasarían del 100 %.
  const paid = [...byCard.values(), noCardCents].reduce((a, c) => a + Math.max(0, c), 0);
  const byCat = sumBy(charges, "categoryId");
  const isCurrent = month === current;
  const daysLeft = isCurrent ? daysLeftInMonth(now) : 0;
  const pendingCents = charges.filter((c) => !c.categoryId).reduce((a, c) => a + c.amountCents, 0);
  const plan = isCurrent ? cutPlan(categories.map((t) => ({ ...t, spentCents: byCat.get(t.id) || 0 })), monthlyBudgetCents, pendingCents, unsavedCents) : null;
  const cuts = new Map(plan ? plan.cuts.map((c) => [c.categoryId, c.cents]) : []);
  return {
    totalCents: total,
    // Positivo: lo que queda del presupuesto ("quedan X € de aire"); negativo: lo que se ha pasado.
    leftCents: monthlyBudgetCents + unsavedCents - total,
    daysLeft,
    // Lo que no sale en ninguna tarjeta ni en ninguna categoría: con ello, todo suma el total.
    noCardCents,
    pendingCents,
    noCategoryCount: charges.filter((c) => !c.categoryId).length, // los de este mes; pendingCount son todos
    previous,
    // Recorte del mes: cuánto se ha pasado y de qué categorías se descuenta (ver cutPlan).
    plan,
    cards: cards.map((k) => {
      const mine = charges.filter((c) => c.cardId === k.id);
      return {
        ...k,
        spentCents: byCard.get(k.id) || 0,
        percentOfTotal: paid > 0 ? Math.round((Math.max(0, byCard.get(k.id) || 0) / paid) * 100) : 0,
        byCategory: [...sumBy(mine, "categoryId")].map(([categoryId, spentCents]) => ({ categoryId, spentCents })),
      };
    }),
    categories: categories.map((t) => {
      const spent = byCat.get(t.id) || 0;
      const left = t.budgetCents - spent;
      const cut = cuts.get(t.id) || 0;
      const limit = t.budgetCents - cut; // lo que se puede gastar de verdad este mes
      const mine = charges.filter((c) => c.categoryId === t.id);
      return {
        ...t,
        spentCents: spent,
        leftCents: left,
        cutCents: cut,
        limitCents: limit,
        // Con su propio presupuesto: que otra se pase no la vacía (el recorte se cuenta una vez, en `plan`).
        state: budgetState(t.budgetCents, spent),
        // "Para llegar a fin de mes, tocan unos X € al día": solo en el mes actual, con presupuesto y aire.
        perDayCents: isCurrent && limit > spent && t.budgetCents > 0 && daysLeft > 0 ? Math.floor((limit - spent) / daysLeft) : null,
        byCard: [...sumBy(mine, "cardId")].map(([cardId, spentCents]) => ({ cardId, spentCents })),
      };
    }),
  };
}

// Lo gastado el mes anterior. Con el mes en marcha, solo hasta el mismo día, para comparar lo mismo con lo mismo.
// day: ese día (el último, si el mes anterior es más corto). null si no hubo nada (no hay con qué comparar).
export function previousMonth(rows, month, isCurrent, now = Date.now()) {
  const today = Number(dateKey(now).slice(8, 10));
  let cents = 0;
  let any = false;
  for (const r of rows) {
    const day = dateKey(r.at);
    if (day.slice(0, 7) !== month || isFuture(r.at, now) || (isCurrent && Number(day.slice(8, 10)) > today)) continue;
    cents += r.cents;
    any = true;
  }
  if (!any) return null;
  return { month, totalCents: cents, sameDay: isCurrent, day: isCurrent ? Math.min(today, daysIn(month)) : null };
}

function daysIn(month) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const CHARGE_COLS = `ch.id, ch.amount_cents AS amountCents, ch.shared_cents AS sharedCents, ch.merchant_name AS merchant, ch.merchant_raw AS merchantRaw,
  ch.card_id AS cardId, ch.wallet_card AS walletCard, ch.category_id AS categoryId, ch.status, ch.source,
  ch.occurred_at AS occurredAt, ch.created_at AS createdAt, ch.concept AS concept,
  ch.amount_raw AS amountRaw, ch.merchant_key = '' AS noMerchant,
  COALESCE(ch.ingest_key LIKE 'fijo:%', 0) AS fixed, ch.not_repeated AS notRepeated`;

// Concepto: nota propia del pago; vacío = sin concepto, y más de 80 caracteres no vale.
const cleanConcept = (s) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

// Fechas que vale un pago: hasta ~13 meses atrás y hasta un año por delante (pagos de meses futuros).
const MAX_PAST = 400 * 86400000;
const MAX_AHEAD = 366 * 86400000;
const validDate = (ts, now = Date.now()) => Number.isFinite(ts) && ts >= now - MAX_PAST && ts <= now + MAX_AHEAD;

// Dos pagos del mismo comercio, importe y tarjeta en menos de 10 minutos: seguramente es el mismo apuntado dos veces.
// Marca el segundo con repeatedOf = id del primero, salvo que ya se haya dicho que son dos. Los gastos fijos no cuentan.
const REPEAT_MS = 10 * 60000;
export function markRepeated(charges) {
  const key = (c) => [fold(c.merchant), c.amountCents + (c.sharedCents || 0), c.cardId || fold(c.walletCard)].join("|");
  const last = new Map();
  for (const c of [...charges].sort((a, b) => a.occurredAt - b.occurredAt || a.id - b.id)) {
    c.repeatedOf = null;
    if (c.fixed || c.noMerchant || !c.amountCents) continue;
    const before = last.get(key(c));
    if (before && !c.notRepeated && c.occurredAt - before.occurredAt <= REPEAT_MS) c.repeatedOf = before.id;
    last.set(key(c), c);
  }
  return charges;
}

const filterId = (url, name) => {
  const v = url.searchParams.get(name);
  return v !== null && /^\d+$/.test(v) ? Number(v) : null;
};

async function month(env, url, user) {
  const m = /^\d{4}-\d{2}$/.test(url.searchParams.get("month") || "") ? url.searchParams.get("month") : monthKey(Date.now());
  const [y, mo] = m.split("-").map(Number);
  // Margen de un día a cada lado; luego se filtra por el mes en hora de Madrid.
  const from = Date.UTC(y, mo - 1, 1) - 86400000;
  const to = Date.UTC(y, mo, 1) + 86400000;
  // Todo lo que necesita la pantalla en un solo viaje a la base (cada consulta suelta cuesta una ida y vuelta).
  const [monthRes, cardsRes, catsRes, userRes, pendingRes, lastRes, budgetsRes, prevRes, fixedRes, savedRes, allBudgetsRes, leftoversRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT ${CHARGE_COLS} FROM charges ch WHERE ch.user_id = ? AND ch.occurred_at >= ? AND ch.occurred_at < ? ORDER BY ch.occurred_at DESC`
    ).bind(user.id, from, to),
    env.DB.prepare("SELECT id, name, last4, wallet_name AS walletName, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
    categoriesStmt(env, user.id),
    env.DB.prepare("SELECT monthly_budget_cents AS b, payday, created_at AS since, month_checked AS checked FROM users WHERE id = ?").bind(user.id),
    env.DB.prepare("SELECT COUNT(*) AS c FROM charges WHERE user_id = ? AND status = 'pending'").bind(user.id),
    // Último mes con pagos (puede ser futuro): hasta ahí, y siempre al menos hasta el mes que viene, se puede avanzar.
    env.DB.prepare("SELECT MAX(occurred_at) AS t FROM charges WHERE user_id = ?").bind(user.id),
    budgetsStmt(env, user.id, m),
    env.DB.prepare("SELECT occurred_at AS at, amount_cents AS cents, status FROM charges WHERE user_id = ? AND occurred_at >= ? AND occurred_at < ?").bind(
      user.id,
      Date.UTC(y, mo - 2, 1) - 86400000,
      Date.UTC(y, mo - 1, 1) + 86400000
    ),
    activeStmt(env, user.id),
    savedStmt(env, user.id),
    // Con los de todos los meses, para el del último cobro, que puede ser el que viene.
    env.DB.prepare("SELECT category_id AS id, cents, from_month AS month FROM budgets WHERE user_id = ? ORDER BY from_month").bind(user.id),
    leftoversStmt(env, user.id),
  ]);
  // Gastos fijos que ya tocaban: se apuntan y se vuelve a leer el mes (como mucho una vez al mes por cada uno).
  const current = monthKey(Date.now());
  if (await applyFixed(env, user.id, fixedRes.results.filter((f) => f.last_month < current))) return month(env, url, user);
  const mineAll = markRepeated(monthRes.results).filter((c) => monthKey(c.occurredAt) === m);
  // Hasta que llega su día, un pago no cuenta como gastado: se enseña aparte, con los gastos fijos que tocan este mes.
  const all = mineAll.filter((c) => !isFuture(c.occurredAt));
  const waiting = [...mineAll.filter((c) => isFuture(c.occurredAt)), ...upcomingFixed(fixedRes.results, m, catsRes.results)].sort((a, b) => a.occurredAt - b.occurredAt);
  const cards = cardsRes.results;
  // El presupuesto que valía en ese mes, no el de hoy.
  const budget = applyBudgets(budgetsRes.results, catsRes.results, userRes.results[0].b, m);
  const { categories: mine, monthly, extraCents, incomeCents, savingsCents, unassignedCents } = budget;
  // Las terminadas no salen, salvo que tengan pagos de ese mes: si no, los recuadros no sumarían el total.
  const categories = mine.filter((c) => activeIn(c, m) || all.some((x) => x.categoryId === c.id) || waiting.some((x) => x.categoryId === c.id));
  const { payday, since, checked } = userRes.results[0];
  const saved = savedRes.results;
  const budgetOf = (k) => applyBudgets(allBudgetsRes.results.filter((b) => b.month <= k), catsRes.results, userRes.results[0].b, k);
  const pendingCount = pendingRes.results[0].c;
  const last = lastRes.results[0];

  const next = shiftMonth(current, 1);
  const latest = last && last.t ? monthKey(last.t) : next;
  const summary = monthSummary({ month: m, current, charges: all, cards, categories, monthlyBudgetCents: monthly, unsavedCents: unsavedOf(budget, saved, m), previous: m > current ? null : previousMonth(prevRes.results, shiftMonth(m, -1), m === current) });

  // ?tarjeta= o ?categoria= dejan solo esos pagos en la lista (los totales siguen siendo del mes).
  // 0 = los que no tienen: sin tarjeta (efectivo y otros) o sin categoría (por revisar).
  const cardId = filterId(url, "tarjeta");
  const categoryId = filterId(url, "categoria");
  const wanted = (c) => (cardId === null || (c.cardId || 0) === cardId) && (categoryId === null || (c.categoryId || 0) === categoryId);
  const charges = all.filter(wanted);
  const upcoming = waiting.filter(wanted);

  return json({
    month: m,
    current,
    latest: latest > next ? latest : next,
    charges,
    chargesTotalCents: charges.reduce((a, c) => a + c.amountCents, 0),
    // Todavía no cobrados: no están en ninguna otra cifra. Los de id null son gastos fijos sin apuntar (fixedId).
    upcoming,
    upcomingTotalCents: upcoming.reduce((a, c) => a + c.amountCents, 0),
    monthlyBudgetCents: monthly,
    // Lo que se puede gastar ahora: el presupuesto y, mientras no se diga que está apartado, también el ahorro.
    availableCents: availableOf(budget, saved, m),
    // Lo que sobró del mes anterior y se ha sumado a este; ya está dentro del presupuesto.
    extraCents,
    // Lo que sobró del mes anterior, mientras no se elija qué hacer con ello (solo en el mes actual).
    leftover: m === current && justStarted() ? leftoverOf({ month: shiftMonth(m, -1), rows: prevRes.results, budget: spareOf(budgetOf(shiftMonth(m, -1)), saved, shiftMonth(m, -1)), chosen: leftoversRes.results, since }) : null,
    // Dinero para el mes (sueldo, paga o lo que se quiera gastar), lo que se aparta de él y lo que queda sin repartir.
    incomeCents,
    savingsCents,
    unassignedCents,
    budgeted: !budget.plain, // ya ha puesto su dinero para el mes (si no, son las cifras de partida)
    // ¿Ha dicho que lo ha apartado? Y todo lo apartado hasta ahora.
    // Empieza el mes: hay que preguntar si tiene el mismo dinero que el anterior.
    monthStart: m === current && monthStarts({ checked, since, income: incomeCents }),
    savingsDone: saved.some((s) => s.month === m && !s.past),
    savedTotalCents: saved.reduce((a, s) => a + s.cents, 0) + leftoverSaved(leftoversRes.results),
    savingsTurn: savingsTurn(payday, saved, budgetOf),
    payday,
    paydayToday: incomeCents > 0 && isPayday(payday),
    pendingCount,
    ...summary,
  });
}

// Comparar meses: hasta 12, del más antiguo al actual, con su presupuesto y su reparto por categoría. Cada mes se
// compara con el anterior; el que está en marcha, solo hasta el mismo día, para comparar lo mismo con lo mismo.
async function compare(env, user) {
  const now = Date.now();
  const current = monthKey(now);
  const today = Number(dateKey(now).slice(8, 10));
  const start = shiftMonth(current, -12);
  const [y, mo] = start.split("-").map(Number);
  const [rowsRes, catsRes, budgetsRes, userRes, savedRes, leftoversRes] = await env.DB.batch([
    env.DB.prepare("SELECT occurred_at AS at, amount_cents AS cents, category_id AS cat FROM charges WHERE user_id = ? AND occurred_at >= ?").bind(user.id, Date.UTC(y, mo - 1, 1) - 86400000),
    categoriesStmt(env, user.id),
    env.DB.prepare("SELECT category_id AS id, cents, from_month AS month FROM budgets WHERE user_id = ? AND from_month <= ? ORDER BY from_month").bind(user.id, current),
    env.DB.prepare("SELECT monthly_budget_cents AS b FROM users WHERE id = ?").bind(user.id),
    savedStmt(env, user.id),
    leftoversStmt(env, user.id),
  ]);
  // Lo ahorrado en un mes: lo apartado (o apuntado a mano después) y lo que sobró de él y se guardó. null = no se apuntó nada.
  const savedIn = (k) => {
    const aside = savedRes.results.find((s) => s.month === k);
    const left = leftoversRes.results.find((l) => l.month === k && l.choice === "ahorro");
    return aside || left ? { cents: (aside ? aside.cents : 0) + (left ? left.cents : 0), asideCents: aside ? aside.cents : null, past: !!(aside && aside.past), leftoverCents: left ? left.cents : 0 } : null;
  };
  const empty = () => ({ any: false, total: 0, cats: new Map() });
  const months = new Map(Array.from({ length: 13 }, (_, i) => [shiftMonth(start, i), { all: empty(), part: empty() }]));
  const add = (t, r) => {
    t.any = true;
    t.total += r.cents;
    t.cats.set(r.cat || 0, (t.cats.get(r.cat || 0) || 0) + r.cents);
  };
  for (const r of rowsRes.results) {
    if (isFuture(r.at, now)) continue; // aún no se ha cobrado
    const day = dateKey(r.at);
    const m = months.get(day.slice(0, 7));
    if (!m) continue;
    add(m.all, r);
    if (Number(day.slice(8, 10)) <= today) add(m.part, r); // hasta el día de hoy de aquel mes
  }
  const keys = [...months.keys()];
  const first = keys.findIndex((k) => months.get(k).all.any || savedIn(k));
  const from = first < 0 ? 12 : Math.max(1, first); // desde el primer mes con pagos o ahorro
  // La media, solo de meses ya cerrados y con pagos: el que está en marcha la bajaría.
  const closed = [...months].slice(0, -1).map(([, t]) => t.all).filter((t) => t.any);
  const budgetOf = (k) => applyBudgets(budgetsRes.results.filter((b) => b.month <= k), catsRes.results, userRes.results[0].b, k);
  // La del ahorro, de los meses cerrados en los que se apuntó algo; con uno solo sería la misma cifra.
  const savedBefore = keys.slice(0, -1).map(savedIn).filter(Boolean);
  const plan = budgetOf(current);
  return json({
    current,
    today, // qué día es: los primeros, la pantalla no compara
    averageCents: closed.length ? Math.round(closed.reduce((a, t) => a + t.total, 0) / closed.length) : null,
    averageSavedCents: savedBefore.length > 1 ? Math.round(savedBefore.reduce((a, s) => a + s.cents, 0) / savedBefore.length) : null,
    savedTotalCents: savedRes.results.reduce((a, s) => a + s.cents, 0) + leftoverSaved(leftoversRes.results),
    // El ahorro de este mes que aún no se ha dicho que está apartado, o null.
    toSave: plan.savingsCents > 0 && !savedRes.results.some((s) => s.month === current) ? { month: current, cents: plan.savingsCents, leftCents: plan.monthly, today: false } : null,
    categories: catsRes.results.map(({ id, name, icon, color }) => ({ id, name, icon, color })),
    months: keys.slice(from).map((k) => {
      const mine = months.get(k).all;
      const sameDay = k === current;
      const before = months.get(shiftMonth(k, -1))[sameDay ? "part" : "all"];
      const ids = [...new Set([...mine.cats.keys(), ...before.cats.keys()])];
      return {
        month: k,
        totalCents: mine.total,
        budgetCents: availableOf(budgetOf(k), savedRes.results, k),
        saved: savedIn(k),
        savedBeforeCents: (savedIn(shiftMonth(k, -1)) || { cents: null }).cents,
        previous: before.any ? { month: shiftMonth(k, -1), totalCents: before.total, sameDay, day: sameDay ? Math.min(today, daysIn(shiftMonth(k, -1))) : null } : null,
        categories: ids.map((id) => ({ id, cents: mine.cats.get(id) || 0, beforeCents: before.cats.get(id) || 0 })).sort((a, b) => b.cents - a.cents || b.beforeCents - a.beforeCents),
      };
    }),
  });
}

async function getOne(env, user, id) {
  const [chargeRes, cardsRes, catsRes, merchantsRes] = await env.DB.batch([
    env.DB.prepare(`SELECT ${CHARGE_COLS} FROM charges ch WHERE ch.id = ? AND ch.user_id = ?`).bind(id, user.id),
    env.DB.prepare("SELECT id, name, last4, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
    categoriesStmt(env, user.id),
    merchantsStmt(env, user.id),
  ]);
  const charge = chargeRes.results[0];
  if (!charge) return json({ error: "Ese pago ya no existe." }, 404);
  const near = await env.DB.prepare(`SELECT ${CHARGE_COLS} FROM charges ch WHERE ch.user_id = ? AND ch.amount_cents + ch.shared_cents = ? AND ch.occurred_at BETWEEN ? AND ?`)
    .bind(user.id, charge.amountCents + charge.sharedCents, charge.occurredAt - REPEAT_MS, charge.occurredAt + REPEAT_MS)
    .all();
  const twins = markRepeated(near.results);
  charge.repeatedOf = twins.find((c) => c.id === charge.id).repeatedOf;
  const first = twins.find((c) => c.id === charge.repeatedOf);
  charge.repeatedAt = first ? first.occurredAt : null;
  const cards = cardsRes.results;
  const card = cards.find((k) => k.id === charge.cardId) || null;
  const categories = choosable(catsRes.results);
  return json({ charge, card, cards, categories, merchants: toMerchants(merchantsRes.results) });
}

const PAGE = 100;

// Historial: los pagos registrados, del que entró más recientemente al más antiguo (da igual su fecha), de 100 en 100.
// `next` es lo que hay que mandar en ?antes= para pedir los siguientes; null = no hay más.
async function history(env, url, user) {
  const [at, id] = (url.searchParams.get("antes") || "").split("-").map(Number);
  const after = at > 0 && id > 0;
  const [chargesRes, cardsRes, catsRes] = await env.DB.batch([
    env.DB.prepare(`SELECT ${CHARGE_COLS} FROM charges ch WHERE ch.user_id = ? ${after ? "AND (ch.created_at < ? OR (ch.created_at = ? AND ch.id < ?))" : ""}
       ORDER BY ch.created_at DESC, ch.id DESC LIMIT ${PAGE + 1}`
    ).bind(user.id, ...(after ? [at, at, id] : [])),
    env.DB.prepare("SELECT id, name, last4, wallet_name AS walletName, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
    categoriesStmt(env, user.id),
  ]);
  const charges = markRepeated(chargesRes.results.slice(0, PAGE));
  const last = charges[charges.length - 1];
  const next = chargesRes.results.length > PAGE ? `${last.createdAt}-${last.id}` : null;
  return json({ charges, next, cards: cardsRes.results, categories: catsRes.results });
}

const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Buscador: en todos los meses, por comercio, concepto, categoría, tarjeta o importe ("12,40"). Todas las palabras
// tienen que aparecer. Sin tildes ni mayúsculas, por eso se compara aquí y no en la base.
async function search(env, url, user) {
  const words = fold(url.searchParams.get("q")).slice(0, 60).split(/\s+/).filter(Boolean);
  const [chargesRes, cardsRes, catsRes] = await env.DB.batch([
    env.DB.prepare(`SELECT ${CHARGE_COLS} FROM charges ch WHERE ch.user_id = ? ORDER BY ch.occurred_at DESC, ch.id DESC LIMIT 5000`).bind(user.id),
    env.DB.prepare("SELECT id, name, last4, wallet_name AS walletName, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
    categoriesStmt(env, user.id),
  ]);
  const cards = new Map(cardsRes.results.map((k) => [k.id, `${k.name} ${k.last4}`]));
  const cats = new Map(catsRes.results.map((c) => [c.id, c.name]));
  const found = !words.length
    ? []
    : chargesRes.results.filter((c) => {
        const text = fold([c.merchant, c.merchantRaw, c.concept, cats.get(c.categoryId) || "por revisar", cards.get(c.cardId) || c.walletCard || "efectivo"].join(" "));
        const amount = (Math.abs(c.amountCents) / 100).toFixed(2).replace(".", ",");
        return words.every((w) => text.includes(w) || (/^[\d.,]+$/.test(w) && amount.startsWith(w.replace(".", ","))));
      });
  return json({
    charges: found.slice(0, 200),
    count: found.length,
    totalCents: found.filter((c) => !isFuture(c.occurredAt)).reduce((a, c) => a + c.amountCents, 0),
    cards: cardsRes.results,
    categories: catsRes.results,
  });
}

// Todos los pagos en un CSV que abren Excel y Numbers en español (punto y coma, coma decimal).
async function exportCsv(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT ch.occurred_at AS at, ch.merchant_name AS merchant, ch.concept, c.name AS category, k.name AS card, k.last4, ch.wallet_card AS wallet,
            ch.amount_cents AS cents, ch.shared_cents AS shared, ch.source
     FROM charges ch LEFT JOIN categories c ON c.id = ch.category_id LEFT JOIN cards k ON k.id = ch.card_id
     WHERE ch.user_id = ? ORDER BY ch.occurred_at DESC, ch.id DESC`
  )
    .bind(user.id)
    .all();
  // Un texto que empieza por = + - @ lo ejecutaría la hoja de cálculo como fórmula: se le antepone un apóstrofo.
  const cell = (v) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
  };
  const lines = results.map((r) =>
    [
      dateKey(r.at),
      cell(r.merchant),
      cell(r.concept),
      cell(r.category || "Por revisar"),
      cell(r.card ? `${r.card} ${r.last4}` : r.wallet || "Efectivo u otros"),
      (r.cents / 100).toFixed(2).replace(".", ","),
      r.source === "applepay" ? "Apple Pay" : "A mano",
      ((r.cents + r.shared) / 100).toFixed(2).replace(".", ","),
      (r.shared / 100).toFixed(2).replace(".", ","),
    ].join(";")
  );
  return new Response("\ufeff" + ["Fecha;Comercio;Concepto;Categoría;Tarjeta;Importe (€);Origen;Pagado (€);Te devuelven (€)", ...lines].join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="dipper-pagos.csv"', "cache-control": "no-store" },
  });
}

// Cambia la categoría, la tarjeta, la fecha y/o el nombre del comercio de un pago. cardId: null = efectivo u otros.
// El nombre se cambia en todos los pagos de ese comercio y se recuerda para los que lleguen.
async function update(request, env, user, id) {
  const body = await readJson(request);
  const charge = await env.DB.prepare("SELECT id, merchant_key, amount_cents, shared_cents, category_id, source FROM charges WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!charge) return json({ error: "Ese pago ya no existe." }, 404);

  const stmts = [];
  let rule = -1; // dónde va, en la tanda, el cambio del comercio recordado
  if ("merchant" in body) {
    const name = cleanMerchantName(body.merchant);
    if (!name) return json({ error: "Escribe el nombre del comercio." }, 400);
    if (charge.merchant_key) stmts.push(...renameMerchantStmts(env, user.id, charge.merchant_key, name));
    // Gasto a mano sin comercio: el nombre es solo suyo y desde ahora pertenece a ese comercio.
    else stmts.push(env.DB.prepare("UPDATE charges SET merchant_name = ?, merchant_key = ? WHERE id = ?").bind(name, normalize(name), id));
  }
  if ("categoryId" in body) {
    // Llegó con el importe ilegible: no puede darse por revisado a 0 €.
    if (!charge.amount_cents && !("amountCents" in body)) return json({ error: "Escribe un importe." }, 400);
    const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?")
      .bind(Number.isInteger(body.categoryId) ? body.categoryId : -1, user.id)
      .first();
    if (!cat) return json({ error: "Elige una categoría." }, 400);
    stmts.push(env.DB.prepare("UPDATE charges SET category_id = ?, status = 'done' WHERE id = ?").bind(cat.id, id));
    // Si el comercio estaba recordado en la categoría que se corrige, se recuerda la nueva: los próximos entran bien.
    // keepRule: al deshacer un cambio que no lo había movido, se deja como está.
    if (charge.source === "applepay" && charge.category_id && charge.category_id !== cat.id && body.keepRule !== true) {
      rule = stmts.push(
        env.DB.prepare("UPDATE merchant_rules SET category_id = ? WHERE user_id = ? AND merchant_key = ? AND category_id = ?").bind(
          cat.id,
          user.id,
          charge.merchant_key,
          charge.category_id
        )
      ) - 1;
    }
  }
  if ("cardId" in body) {
    let cardId = null;
    if (body.cardId !== null) {
      const card = await env.DB.prepare("SELECT id FROM cards WHERE id = ? AND user_id = ?")
        .bind(Number.isInteger(body.cardId) ? body.cardId : -1, user.id)
        .first();
      if (!card) return json({ error: "Esa tarjeta ya no existe." }, 400);
      cardId = card.id;
    }
    stmts.push(env.DB.prepare("UPDATE charges SET card_id = ? WHERE id = ?").bind(cardId, id));
  }
  if ("concept" in body) {
    const concept = cleanConcept(body.concept);
    if (concept.length > 80) return json({ error: "El concepto es demasiado largo." }, 400);
    stmts.push(env.DB.prepare("UPDATE charges SET concept = ? WHERE id = ?").bind(concept || null, id));
  }
  if ("amountCents" in body) {
    const amount = Math.round(Number(body.amountCents));
    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000000) return json({ error: "Escribe un importe." }, 400);
    stmts.push(env.DB.prepare("UPDATE charges SET amount_cents = ?, amount_raw = NULL WHERE id = ?").bind(amount, id));
  }
  // Compartido: lo que te devuelven. Una devolución no se comparte, así que al cambiar a importe negativo se quita.
  const amountNow = "amountCents" in body ? Math.round(Number(body.amountCents)) : charge.amount_cents;
  const shared = "sharedCents" in body ? body.sharedCents : amountNow > 0 ? charge.shared_cents : 0;
  if (!validShared(shared, amountNow)) return json({ error: "Lo que te devuelven tiene que ser menos de lo que pagaste." }, 400);
  if (shared !== charge.shared_cents || "sharedCents" in body) stmts.push(env.DB.prepare("UPDATE charges SET shared_cents = ? WHERE id = ?").bind(shared, id));
  if (body.notRepeated === true) stmts.push(env.DB.prepare("UPDATE charges SET not_repeated = 1 WHERE id = ?").bind(id));
  if ("date" in body) {
    const when = Number(body.date);
    if (!validDate(when)) return json({ error: "Esa fecha no vale." }, 400);
    stmts.push(env.DB.prepare("UPDATE charges SET occurred_at = ? WHERE id = ?").bind(when, id));
  }
  if (!stmts.length) return json({ error: "No hay nada que cambiar." }, 400);
  const done = await env.DB.batch(stmts);
  return json({ ok: true, ruleMoved: rule >= 0 && done[rule].meta.changes > 0 });
}

// En qué punto está una categoría: "over" (pasada), "near" (queda el 15 % o menos), "ok" o null (sin presupuesto).
export function budgetState(budgetCents, spentCents) {
  if (!(budgetCents > 0)) return null;
  return spentCents > budgetCents ? "over" : spentCents >= budgetCents * 0.85 ? "near" : "ok";
}

// Aviso para la notificación de un pago que deja su categoría cerca del tope o pasada; null si va bien.
export async function budgetNote(env, userId, categoryId, at) {
  const m = monthKey(at);
  const [y, mo] = m.split("-").map(Number);
  const [catsRes, budgetsRes, sumRes, userRes, savedRes] = await env.DB.batch([
    categoriesStmt(env, userId),
    budgetsStmt(env, userId, m),
    env.DB.prepare("SELECT occurred_at AS at, amount_cents AS amountCents, category_id AS categoryId FROM charges WHERE user_id = ? AND occurred_at >= ? AND occurred_at < ?").bind(
      userId,
      Date.UTC(y, mo - 1, 1) - 86400000,
      Date.UTC(y, mo, 1) + 86400000
    ),
    env.DB.prepare("SELECT monthly_budget_cents AS b FROM users WHERE id = ?").bind(userId),
    savedStmt(env, userId),
  ]);
  const budget = applyBudgets(budgetsRes.results, catsRes.results, userRes.results[0].b, m);
  const { categories, monthly } = budget;
  const charges = sumRes.results.filter((r) => monthKey(r.at) === m && !isFuture(r.at));
  const { categories: cats, plan } = monthSummary({ month: m, current: monthKey(Date.now()), charges, cards: [], categories, monthlyBudgetCents: monthly, unsavedCents: unsavedOf(budget, savedRes.results, m) });
  const cat = cats.find((c) => c.id === categoryId);
  if (!cat) return null;
  const { state } = cat;
  const shown = leftShown(cat.budgetCents, cat.spentCents); // la misma cifra que Inicio
  const left = eurosInt(Math.abs(shown));
  if (!shown && (state === "over" || state === "near")) return `Ya no te queda dinero en ${cat.name}.`;
  if (state === "over") return `Te has pasado ${left} € en ${cat.name}.` + (plan && plan.uncoveredCents ? " Ya has gastado todo el dinero de este mes." : plan && plan.cutCents ? ` Gasta ${eurosInt(plan.cutCents)} € menos en lo demás.` : "");
  return state === "near" ? `Quedan ${left} € en ${cat.name}.` : null;
}

// Lo que necesita Nuevo gasto: categorías, tarjetas, tus comercios y la tarjeta del último gasto a mano.
async function formData(env, user) {
  const [catsRes, cardsRes, merchantsRes, lastRes, usesRes] = await env.DB.batch([
    categoriesStmt(env, user.id),
    env.DB.prepare("SELECT id, name, last4, color FROM cards WHERE user_id = ? ORDER BY id").bind(user.id),
    merchantsStmt(env, user.id),
    env.DB.prepare("SELECT card_id AS id FROM charges WHERE user_id = ? AND source = 'manual' AND (ingest_key IS NULL OR ingest_key LIKE 'mano:%') ORDER BY created_at DESC, id DESC LIMIT 1").bind(user.id),
    env.DB.prepare("SELECT category_id AS id, COUNT(*) AS n FROM charges WHERE user_id = ? AND category_id IS NOT NULL AND occurred_at >= ? GROUP BY category_id").bind(user.id, Date.now() - 90 * 86400000),
  ]);
  const uses = new Map(usesRes.results.map((r) => [r.id, r.n]));
  const cards = cardsRes.results;
  const last = lastRes.results[0];
  const categories = choosable(catsRes.results);
  return json({
    // Las que más se usan (últimos 90 días), primero; si empatan, en el orden de la persona.
    categories: categories.sort((a, b) => (uses.get(b.id) || 0) - (uses.get(a.id) || 0)),
    cards,
    merchants: toMerchants(merchantsRes.results).filter((m) => !catsRes.results.some((c) => c.name === m.name)),
    cardId: last ? last.id : cards.length ? cards[0].id : null,
  });
}

// Categoría para un comercio que se escribe a mano: la recordada, la de su último pago o la que sugiere su nombre.
async function suggest(env, url, user) {
  const name = (url.searchParams.get("comercio") || "").slice(0, 80);
  const info = merchantInfo(name);
  const keys = [info.key, normalize(name)];
  if (!keys[1]) return json({ categoryId: null });
  const [ruleRes, lastRes, catsRes] = await env.DB.batch([
    env.DB.prepare("SELECT category_id AS id FROM merchant_rules WHERE user_id = ? AND merchant_key IN (?, ?)").bind(user.id, ...keys),
    env.DB.prepare(
      `SELECT category_id AS id FROM charges WHERE user_id = ? AND category_id IS NOT NULL AND (merchant_key IN (?, ?) OR merchant_name = ? COLLATE NOCASE)
       ORDER BY occurred_at DESC LIMIT 20`
    ).bind(user.id, ...keys, name.trim()),
    categoriesStmt(env, user.id),
  ]);
  // Una que no se usa en el mes del gasto (?mes=; sin él, el actual) no se propone.
  const asked = url.searchParams.get("mes");
  const month = /^\d{4}-\d{2}$/.test(asked || "") ? asked : monthKey(Date.now());
  const open = catsRes.results.filter((c) => activeIn(c, month));
  const known = (r) => open.some((c) => c.id === r.id);
  const found = ruleRes.results.find(known) || lastRes.results.find(known) || (info.slug && open.find((c) => c.icon === info.slug));
  return json({ categoryId: found ? found.id : null });
}

// Gasto añadido a mano (efectivo, Bizum, recibos…): entra ya con su categoría.
async function createManual(request, env, user) {
  const { amountCents, merchant, categoryId, cardId, date, repeat, endMonth = null, concept: rawConcept, clientKey, sharedCents = 0 } = await readJson(request);
  const concept = cleanConcept(rawConcept).slice(0, 80);
  const amount = Math.round(Number(amountCents));
  // Negativo = devolución, como en los pagos de Apple Pay.
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000000) return json({ error: "Escribe un importe." }, 400);
  if (!validShared(sharedCents, amount)) return json({ error: "Lo que te devuelven tiene que ser menos de lo que pagaste." }, 400);
  const cat = await env.DB.prepare("SELECT id, name FROM categories WHERE id = ? AND user_id = ?").bind(Number.isInteger(categoryId) ? categoryId : -1, user.id).first();
  if (!cat) return json({ error: "Elige una categoría." }, 400);
  let card = null;
  if (cardId) {
    card = await env.DB.prepare("SELECT id FROM cards WHERE id = ? AND user_id = ?").bind(cardId, user.id).first();
    if (!card) return json({ error: "Esa tarjeta ya no existe." }, 400);
  }
  const now = Date.now();
  const when = date === undefined || date === null ? now : Number(date);
  if (!validDate(when, now)) return json({ error: "Esa fecha no vale: elige una de los últimos 13 meses o del próximo año." }, 400);
  if (repeat === true && !validEnd(endMonth, monthKey(when))) return json({ error: "Elige hasta qué mes se cobra." }, 400);

  // Sin comercio se enseña el nombre de la categoría, pero sin clave: no es el mismo "comercio" que los demás.
  const typed = String(merchant || "").trim().slice(0, 80);
  // El mismo comercio con otras mayúsculas ("mercadona") toma el nombre con el que ya sale en la app.
  const key = normalize(typed);
  const known = key ? await env.DB.prepare("SELECT merchant_name FROM charges WHERE user_id = ? AND merchant_key = ? ORDER BY occurred_at DESC LIMIT 1").bind(user.id, key).first() : null;
  const name = known && known.merchant_name.toLowerCase() === typed.toLowerCase() ? known.merchant_name : typed || cat.name;
  const cardUsed = card ? card.id : null;
  // La app pone una clave a cada gasto: si se reenvía (guardado sin conexión, respuesta perdida), no se apunta dos veces.
  const sent = typeof clientKey === "string" && /^[\w-]{8,64}$/.test(clientKey) ? "mano:" + clientKey : null;
  if (sent) {
    // Los de "cada mes" llevan la clave en el gasto fijo; el pago, la de su mes.
    const already = await env.DB.prepare(
      `SELECT id FROM charges WHERE user_id = ?1 AND (ingest_key = ?2 OR ingest_key IN
         (SELECT 'fijo:' || id || ':' || ?3 FROM fixed_expenses WHERE user_id = ?1 AND client_key = ?2))`
    ).bind(user.id, sent, monthKey(when)).first();
    if (already) return json({ id: already.id, already: true });
  }
  const fixedId = repeat === true ? await createFixed(env, user.id, { name, key: normalize(typed), concept: concept || null, amount, shared: sharedCents, categoryId: cat.id, cardId: cardUsed, when, clientKey: sent, endMonth }) : null;
  const res = await env.DB.prepare(
    `INSERT INTO charges (user_id, amount_cents, merchant_raw, merchant_key, merchant_name, card_id, wallet_card,
       category_id, status, source, occurred_at, created_at, concept, ingest_key, shared_cents)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'done', 'manual', ?, ?, ?, ?, ?)`
  )
    .bind(user.id, amount, name, normalize(typed), name, cardUsed, cat.id, when, now, concept || null, fixedId ? `fijo:${fixedId}:${monthKey(when)}` : sent, sharedCents)
    .run();
  return json({ id: res.meta.last_row_id }, 201);
}

// undo: "Deshacer" recién apuntado. Si era de cada mes, se va también el gasto fijo que se creó con él.
async function remove(request, env, user, id) {
  const { undo } = await readJson(request);
  const row = await env.DB.prepare("SELECT * FROM charges WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!row) return json({ error: "Ese pago ya no existe." }, 404);
  const fixed = undo === true && /^fijo:(\d+):/.exec(row.ingest_key || "");
  await env.DB.batch([
    ...(fixed ? [env.DB.prepare("DELETE FROM fixed_expenses WHERE id = ? AND user_id = ?").bind(Number(fixed[1]), user.id)] : []),
    env.DB.prepare("INSERT OR REPLACE INTO deleted_charges (id, user_id, data, deleted_at) VALUES (?, ?, ?, ?)").bind(id, user.id, JSON.stringify(row), Date.now()),
    env.DB.prepare("DELETE FROM charges WHERE id = ? AND user_id = ?").bind(id, user.id),
    purgeDeletedStmt(env),
  ]);
  return json({ ok: true, canUndo: true });
}

// Pasados 30 días, lo borrado se borra de verdad. También lo hace la tarea diaria (src/notices.js).
export const purgeDeletedStmt = (env, now = Date.now()) => env.DB.prepare("DELETE FROM deleted_charges WHERE deleted_at < ?").bind(now - 30 * 86400000);

// Deshacer el borrado: vuelve tal como estaba. Si entretanto se borró su tarjeta o su categoría, vuelve sin ella.
async function restore(env, user, id) {
  const saved = await env.DB.prepare("SELECT data FROM deleted_charges WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!saved) return json({ error: "Ese pago ya no se puede recuperar." }, 404);
  const row = JSON.parse(saved.data);
  const [cat, card] = await env.DB.batch([
    env.DB.prepare("SELECT id FROM categories WHERE id = ? AND user_id = ?").bind(row.category_id ?? -1, user.id),
    env.DB.prepare("SELECT id FROM cards WHERE id = ? AND user_id = ?").bind(row.card_id ?? -1, user.id),
  ]);
  if (!cat.results.length) Object.assign(row, { category_id: null, status: "pending" });
  if (!card.results.length) row.card_id = null;
  const cols = Object.keys(row); // salen de la propia tabla, no del usuario
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO charges (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")}) ON CONFLICT DO NOTHING`).bind(...Object.values(row)),
    env.DB.prepare("DELETE FROM deleted_charges WHERE id = ? AND user_id = ?").bind(id, user.id),
  ]);
  return json({ ok: true });
}

export async function handleCharges(request, env, url, user) {
  const p = url.pathname;
  const m = request.method;
  if (p === "/api/month" && m === "GET") return month(env, url, user);
  if (p === "/api/compare" && m === "GET") return compare(env, user);
  if (p === "/api/history" && m === "GET") return history(env, url, user);
  if (p === "/api/search" && m === "GET") return search(env, url, user);
  if (p === "/api/export" && m === "GET") return exportCsv(env, user);
  if (p === "/api/charges/new" && m === "GET") return formData(env, user);
  if (p === "/api/suggest" && m === "GET") return suggest(env, url, user);
  if (p === "/api/charges" && m === "POST") return createManual(request, env, user);
  const match = p.match(/^\/api\/charges\/(\d+)(?:\/(delete|restore))?$/);
  if (!match) return null;
  const id = Number(match[1]);
  if (m === "GET" && !match[2]) return getOne(env, user, id);
  if (m === "POST") return match[2] === "delete" ? remove(request, env, user, id) : match[2] ? restore(env, user, id) : update(request, env, user, id);
  return null;
}
