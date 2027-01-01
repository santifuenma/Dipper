// Datos inventados para comparar la PWA y la app de iPhone: las dos entran con las mismas cuentas del mismo servidor local.
// Uso: con `npm run dev` en marcha, `node scripts/comparar/datos.mjs`. Solo escribe en localhost; las cuentas que ya existen se dejan como están.
import { ACCOUNTS } from "./cuentas.mjs";

const BASE = "http://localhost:8787/api";
const DAY = 86400000;

function client() {
  let cookie = "";
  return async (path, body) => {
    const res = await fetch(BASE + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(`${path}: ${res.status} ${data?.error || ""}`), { status: res.status });
    return data;
  };
}

// Días del mes en curso por los que se reparten los pagos: hoy, ayer… sin salirse del mes.
const now = Date.now();
const dayOfMonth = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", day: "numeric" }).format(now));
const daysAgo = (n, hour) => {
  const d = new Date(now - Math.min(n, dayOfMonth - 1) * DAY);
  d.setUTCHours(hour, 15, 0, 0);
  return Math.min(d.getTime(), now - 60000);
};

async function create({ id, email, password }) {
  const call = client();
  try {
    await call("/auth/register", { name: "Lucía", email, password });
  } catch (err) {
    if (err.status === 409) return console.log(`${id}: ya estaba creada`);
    throw err;
  }
  await call("/onboarding", { step: 8, tourSeen: true, reminderOff: true });
  if (id === "vacia") return console.log(`${id}: creada`);

  const cards = [];
  for (const [name, last4, color] of [["Visa diaria", "4821", "#3F5BFF"], ["Ahorro", "1177", "#FFC93C"], ["Viajes", "9034", "#1B1B1F"]]) {
    cards.push((await call("/cards", { name, last4, walletName: name, color })).card.id);
  }
  const { categories } = await call("/categories");
  const k = id === "pasada" ? 3 : 1;
  const budgets = [380, 220, 90, 120, 160, 45];
  await call("/budget", {
    monthlyBudgetCents: budgets.reduce((a, b) => a + b) * 100,
    categories: categories.map((c, i) => ({ id: c.id, budgetCents: (budgets[i] ?? 0) * 100 })),
  });
  // [céntimos, comercio, categoría, tarjeta (-1: efectivo), días atrás, hora, concepto]
  const charges = [
    [5432, "Mercadona", 0, 0, 0, 10, ""],
    [1250, "Bar La Esquina", 1, 0, 0, 13, "Comida con Ana"],
    [3900, "Repsol", 2, 1, 1, 9, ""],
    [2390, "Cines Yelmo", 3, 2, 1, 20, ""],
    [6995, "Zara", 4, 0, 2, 18, "Abrigo"],
    [1099, "Spotify", 5, 1, 3, 8, ""],
    [4817, "Carrefour", 0, 0, 4, 19, ""],
    [860, "Café Central", 1, -1, 5, 9, ""],
    [2145, "Mercadona", 0, 0, 6, 12, ""],
  ];
  for (const [cents, merchant, cat, card, days, hour, concept] of charges) {
    await call("/charges", { amountCents: cents * k, merchant, concept, categoryId: categories[cat].id, cardId: card < 0 ? null : cards[card], date: daysAgo(days, hour) });
  }
  // Dos pagos de Apple Pay sin categoría, para "por revisar".
  const { token } = await call("/applepay");
  for (const [importe, comercio, mins] of [["18,40 €", "FARMACIA LOPEZ", 40], ["7,20 €", "PANADERIA SOL", 90]]) {
    await call(`/ingest/${token}`, { importe, comercio, tarjeta: "Visa diaria", fecha: new Date(now - mins * 60000).toISOString() });
  }
  console.log(`${id}: creada`);
}

for (const a of ACCOUNTS) await create(a);
