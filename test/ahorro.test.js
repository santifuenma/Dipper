// El ahorro se aparta al cobrar: cantidad fija por mes, confirmada aparte, y se reparte lo que queda.
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { isPayday, lastPay, lastWorkday } from "../src/payday.js";
import { savingsNotice } from "../src/notices.js";
import { savingsTurn, spareOf } from "../src/savings.js";
import { cuenta } from "./ayuda.js";

const mover = (m, n) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };
const at = (d) => Date.parse(d + "T11:00:00Z");
const mesDe = async (a, m) => (await a.call("/month" + (m ? "?month=" + m : ""))).data;

async function conNomina(extra = {}) {
  const a = await cuenta();
  const { month: hoy, categories } = await mesDe(a);
  const cats = categories.map((c) => ({ id: c.id, budgetCents: 20000 })); // 6 × 200 = 1.200 €
  const guardar = (body) => a.call("/budget", { month: hoy, incomeCents: 200000, monthlyBudgetCents: 0, categories: cats, ...body });
  expect((await guardar(extra)).status).toBe(200);
  return { a, hoy, cats, guardar };
}

it("último día hábil: ni fines de semana ni Viernes Santo", () => {
  expect(["2026-12", "2027-01", "2027-02", "2027-05", "2024-03", "2029-03", "2027-03"].map(lastWorkday)).toEqual(["2026-12-31", "2027-01-29", "2027-02-26", "2027-05-31", "2024-03-28", "2029-03-29", "2027-03-31"]);
  expect([isPayday(32, at("2027-01-29")), isPayday(32, at("2027-01-31"))]).toEqual([true, false]);
});

it("lo que se cobra a final de mes es para vivir el siguiente", () => {
  expect(lastPay(32, at("2026-12-31"))).toEqual({ month: "2027-01", today: true, recent: true });
  expect(lastPay(32, at("2027-01-06"))).toEqual({ month: "2027-01", today: false, recent: true });
  expect(lastPay(32, at("2027-01-07")).recent).toBe(false);
  expect(lastPay(32, at("2026-12-30")).month).toBe("2026-12");
  expect(lastPay(5, at("2027-01-05"))).toMatchObject({ month: "2027-01", today: true });
  expect(lastPay(null)).toBe(null);
});

it("se gasta la nómina menos el ahorro, y lo no repartido sale aparte", async () => {
  const { a, hoy, guardar } = await conNomina({ savingsCents: 30000 });
  expect(await mesDe(a)).toMatchObject({ savingsCents: 30000, unassignedCents: 50000, monthlyBudgetCents: 170000, savingsDone: false, savedTotalCents: 0 });
  expect((await mesDe(a, mover(hoy, 1))).monthlyBudgetCents).toBe(170000);
  // La app de iPhone no lo manda: no se toca. Más que la nómina no vale.
  await guardar({});
  expect((await mesDe(a)).savingsCents).toBe(30000);
  expect((await guardar({ savingsCents: 200100 })).status).toBe(400);
  expect((await guardar({ savingsCents: -1 })).status).toBe(400);
  // Guardado solo como total (app de iPhone): ese es el dinero para el mes, sin ahorro.
  await guardar({ incomeCents: 0, monthlyBudgetCents: 90000, savingsCents: 0 });
  expect(await mesDe(a)).toMatchObject({ incomeCents: 90000, savingsCents: 0, unassignedCents: -30000, monthlyBudgetCents: 90000 });
});

it("quien no lo ha elegido sigue ahorrando el resto, y cambiar un mes no toca los demás", async () => {
  const { a, hoy, guardar } = await conNomina();
  expect(await mesDe(a)).toMatchObject({ savingsCents: 80000, unassignedCents: 0, monthlyBudgetCents: 120000 });
  await guardar({ only: true, savingsCents: 10000 });
  expect(await mesDe(a)).toMatchObject({ savingsCents: 10000, unassignedCents: 70000, monthlyBudgetCents: 190000 });
  expect(await mesDe(a, mover(hoy, 1))).toMatchObject({ savingsCents: 80000, monthlyBudgetCents: 120000 });
});

it("apartarlo se suma al total; otra cantidad vale solo ese mes, y se puede deshacer", async () => {
  const { a, hoy, guardar } = await conNomina({ savingsCents: 30000 });
  const sig = mover(hoy, 1);
  expect((await a.call("/savings", { month: hoy, cents: 30000 })).status).toBe(200);
  expect((await a.call("/savings", { month: sig, cents: 20000 })).status).toBe(200);
  expect(await mesDe(a)).toMatchObject({ savingsDone: true, savedTotalCents: 50000, monthlyBudgetCents: 170000 });
  expect(await mesDe(a, sig)).toMatchObject({ savingsDone: true, savingsCents: 20000, monthlyBudgetCents: 180000 });
  expect((await mesDe(a, mover(hoy, 2))).savingsCents).toBe(30000);
  await a.call("/savings/undo", { month: sig });
  expect(await mesDe(a, sig)).toMatchObject({ savingsDone: false, savingsCents: 30000, savedTotalCents: 30000 });
  expect((await a.call("/savings/undo", { month: sig })).status).toBe(404);
  // Sacar 100 € del ahorro de este mes: cambia lo apartado.
  await guardar({ only: true, savingsCents: 20000 });
  expect((await mesDe(a)).savedTotalCents).toBe(20000);
  for (const mal of [{ month: mover(hoy, 2), cents: 1 }, { month: "x", cents: 1 }, { month: hoy, cents: 200001 }, { month: hoy, cents: 1.5 }, {}]) expect((await a.call("/savings", mal)).status).toBe(400);
  const b = await cuenta("otra@dipper.test");
  expect((await b.call("/savings", { month: hoy, cents: 0 })).status).toBe(400); // sin ahorro elegido
  await a.call("/auth/delete-account", { password: "contraseña1" });
  expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM savings").first()).n).toBe(0);
});

it("se recuerda desde el día de cobro, una semana, hasta decir que está", async () => {
  const b = () => ({ incomeCents: 200000, savingsCents: 30000, monthly: 170000 });
  expect(savingsTurn(32, [], b, at("2026-12-31"))).toEqual({ month: "2027-01", cents: 30000, leftCents: 170000, today: true });
  expect(savingsTurn(32, [{ month: "2027-01", cents: 0 }], b, at("2026-12-31"))).toBe(null);
  expect(savingsTurn(32, [], b, at("2027-01-12"))).toBe(null);
  expect(savingsTurn(32, [], () => ({ savingsCents: 0 }), at("2026-12-31"))).toBe(null);
  const { a, hoy } = await conNomina({ savingsCents: 30000, payday: 32 });
  const { id } = await env.DB.prepare("SELECT id FROM users").first();
  const cobro = at(lastWorkday(hoy));
  const n = await savingsNotice(env, { id }, cobro);
  expect(n).toMatchObject({ kind: "cobro", ref: mover(hoy, 1), title: "¡Hoy cobras! Aparta 300 €" });
  await a.call("/savings", { month: mover(hoy, 1), cents: 30000 });
  expect(await savingsNotice(env, { id }, cobro)).toBe(null);
});

it("sin apartar, el ahorro sigue contando en lo que queda; al apartarlo se resta, y deshacer lo devuelve", async () => {
  const { a, hoy } = await conNomina({ savingsCents: 30000 });
  await a.call("/charges", { amountCents: 5000, categoryId: a.cat("Ocio"), date: Date.now() });
  const queda = async (m) => { const d = await mesDe(a, m); return [d.availableCents, d.leftCents, d.monthlyBudgetCents]; };
  expect(await queda()).toEqual([200000, 195000, 170000]);
  expect(await queda(mover(hoy, 1))).toEqual([200000, 200000, 170000]);
  expect((await a.call("/compare")).data.months.at(-1).budgetCents).toBe(200000);
  await a.call("/savings", { month: hoy, cents: 30000 });
  expect(await queda()).toEqual([170000, 165000, 170000]);
  expect(await queda(mover(hoy, 1))).toEqual([200000, 200000, 170000]); // cada mes, el suyo
  expect((await a.call("/compare")).data.months.at(-1).budgetCents).toBe(170000);
  await a.call("/savings/undo", { month: hoy });
  expect(await queda()).toEqual([200000, 195000, 170000]);
});

it("el recorte protege el ahorro, pero el mes no está agotado mientras quede sin apartar", async () => {
  const { a, hoy } = await conNomina({ savingsCents: 80000 }); // 1.200 € repartidos del todo
  await a.call("/charges", { amountCents: 50000, categoryId: a.cat("Ocio"), date: Date.now() });
  expect((await mesDe(a)).plan).toMatchObject({ cutCents: 30000, uncoveredCents: 0 });
  await a.call("/charges", { amountCents: 80000, categoryId: a.cat("Ocio"), date: Date.now() }); // 1.300 € gastados
  expect(await mesDe(a)).toMatchObject({ leftCents: 70000, plan: { uncoveredCents: 0 } });
  await a.call("/savings", { month: hoy, cents: 80000 });
  expect(await mesDe(a)).toMatchObject({ leftCents: -10000, plan: { uncoveredCents: 10000 } });
});

it("comparar el ahorro: lo apartado más lo que sobró, y los meses sin apuntar", async () => {
  const { a, hoy } = await conNomina({ savingsCents: 30000 });
  const comparar = async () => (await a.call("/compare")).data;
  expect(await comparar()).toMatchObject({ savedTotalCents: 0, averageSavedCents: null, toSave: { month: hoy, cents: 30000, leftCents: 170000 }, months: [{ saved: null }] });
  await a.call("/savings", { month: hoy, cents: 30000 });
  const [uid] = (await env.DB.prepare("SELECT user_id AS id FROM savings").all()).results;
  await env.DB.prepare("INSERT INTO leftovers (user_id, month, choice, cents, created_at) VALUES (?, ?, 'ahorro', 12000, 0), (?, ?, 'nada', 9900, 0)").bind(uid.id, mover(hoy, -1), uid.id, mover(hoy, -2)).run();
  const { months, ...d } = await comparar();
  expect(d).toMatchObject({ savedTotalCents: 42000, toSave: null, averageSavedCents: null });
  expect(months.map((m) => m.saved && m.saved.cents)).toEqual([12000, 30000]); // empieza en el primer mes con ahorro; "nada" no lo es
  expect(months[1]).toMatchObject({ savedBeforeCents: 12000, saved: { asideCents: 30000, leftoverCents: 0, past: false } });
});

it("ahorro de un mes pasado: se apunta, se cambia y se quita sin tocar su presupuesto", async () => {
  const { a, hoy } = await conNomina({ savingsCents: 30000 });
  const antes = mover(hoy, -1);
  await a.call("/budget", { month: antes, only: true, incomeCents: 200000, savingsCents: 30000, monthlyBudgetCents: 0, categories: [] });
  const previo = await mesDe(a, antes);
  const apuntar = async (month, cents) => (await a.call("/savings/past", { month, cents })).status;
  const mes = async (m) => (await a.call("/compare")).data.months.find((x) => x.month === m);
  for (const [m, c] of [[hoy, 100], [mover(hoy, -13), 100], ["x", 100], [antes, -1], [antes, 1.5], [antes, 100000001]]) expect(await apuntar(m, c)).toBe(400);
  expect(await apuntar(antes, 20000)).toBe(200);
  expect(await apuntar(antes, 25000)).toBe(200);
  expect((await mes(antes)).saved).toEqual({ cents: 25000, asideCents: 25000, past: true, leftoverCents: 0 });
  const { savedTotalCents, ...despues } = await mesDe(a, antes);
  expect(savedTotalCents).toBe(25000);
  expect({ ...despues, savedTotalCents: 0 }).toEqual(previo); // todo lo demás de aquel mes, igual
  expect((await a.call("/savings/undo", { month: antes })).status).toBe(404); // no es de los confirmados
  // Cambiar el presupuesto de aquel mes no cambia lo apuntado a mano.
  await a.call("/budget", { month: antes, only: true, incomeCents: 200000, savingsCents: 10000, monthlyBudgetCents: 0, categories: [] });
  expect((await mes(antes)).saved.cents).toBe(25000);
  expect(await apuntar(antes, 0)).toBe(200);
  expect((await a.call("/compare")).data.savedTotalCents).toBe(0);
  // Si ya estaba confirmado, no se pisa.
  await a.call("/savings", { month: antes, cents: 10000 });
  expect(await apuntar(antes, 5000)).toBe(409);
  // Confirmarlo después sí manda sobre lo apuntado a mano.
  const mas = mover(hoy, -2);
  await a.call("/budget", { month: mas, only: true, incomeCents: 200000, savingsCents: 10000, monthlyBudgetCents: 0, categories: [] });
  await apuntar(mas, 5000);
  await a.call("/savings", { month: mas, cents: 10000 });
  expect((await mes(mas)).saved).toMatchObject({ cents: 10000, past: false });
});

it("lo apuntado a mano no se vuelve a ofrecer como dinero que sobró", () => {
  const budget = { monthly: 170000, savingsCents: 30000 };
  expect(spareOf(budget, [], "2026-12")).toBe(200000);
  expect(spareOf(budget, [{ month: "2026-12", cents: 30000, past: 1 }], "2026-12")).toBe(170000);
  expect(spareOf(budget, [{ month: "2026-12", cents: 30000, past: 0 }], "2026-12")).toBe(170000);
});
