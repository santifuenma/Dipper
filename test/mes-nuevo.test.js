// "Dinero para el mes" para todos, con o sin día de cobro, y la pregunta y el aviso al empezar el mes.
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { monthStarts } from "../src/budget.js";
import { monthNotice } from "../src/notices.js";
import { savingsTurn } from "../src/savings.js";
import { monthKey, shiftMonth } from "../src/util.js";
import { cuenta } from "./ayuda.js";

const at = (d) => Date.parse(d + "T10:00:00Z");
const este = monthKey(Date.now());
const mes = async (a, m) => (await a.call("/month" + (m ? "?month=" + m : ""))).data;

it("se pregunta los primeros días, una vez y nunca en el mes en que se creó la cuenta", () => {
  const base = { checked: null, since: at("2026-10-05"), income: 150000 };
  expect(monthStarts(base, at("2027-01-01"))).toBe(true);
  expect(monthStarts(base, at("2027-01-07"))).toBe(true);
  expect(monthStarts(base, at("2027-01-08"))).toBe(false);
  expect(monthStarts(base, at("2027-01-30"))).toBe(false); // nunca "Empieza enero" cuando enero se acaba
  expect(monthStarts({ ...base, checked: "2026-12" }, at("2027-01-01"))).toBe(true);
  for (const x of [{ checked: "2027-01" }, { since: at("2027-01-01") }, { income: 0 }]) expect(monthStarts({ ...base, ...x }, at("2027-01-02"))).toBe(false);
});

it("contestar que es el mismo, o guardar el presupuesto del mes, lo da por revisado", async () => {
  const a = await cuenta();
  const visto = async () => (await env.DB.prepare("SELECT month_checked AS m FROM users").first()).m;
  expect((await a.call("/month/same", { month: shiftMonth(este, -1) })).status).toBe(400);
  expect((await a.call("/month/same", { month: este })).status).toBe(200);
  expect(await visto()).toBe(este);
  await env.DB.prepare("UPDATE users SET month_checked = NULL").run();
  const { categories } = await mes(a);
  const guardar = (month) => a.call("/budget", { month, only: true, incomeCents: 180000, savingsCents: 10000, monthlyBudgetCents: 0, categories });
  await guardar(shiftMonth(este, 1));
  expect(await visto()).toBe(null);
  await guardar(este);
  expect(await visto()).toBe(este);
});

it("quien tenía un total conserva la cifra y puede ahorrar solo un mes", async () => {
  const a = await cuenta();
  const { categories, incomeCents, savingsCents } = await mes(a);
  expect([incomeCents, savingsCents]).toEqual([150000, 0]);
  await a.call("/budget", { month: este, only: true, incomeCents: 180000, savingsCents: 10000, monthlyBudgetCents: 0, categories });
  expect(await mes(a)).toMatchObject({ incomeCents: 180000, savingsCents: 10000, monthlyBudgetCents: 170000, payday: null });
  expect(await mes(a, shiftMonth(este, 1))).toMatchObject({ incomeCents: 150000, savingsCents: 0, monthlyBudgetCents: 150000 });
  expect((await a.call("/savings", { month: este, cents: 10000 })).status).toBe(200);
  expect(await mes(a)).toMatchObject({ savingsDone: true, savedTotalCents: 10000 });
});

it("sin día de cobro, el ahorro se aparta al empezar el mes", () => {
  const b = () => ({ savingsCents: 30000, monthly: 170000 });
  expect(savingsTurn(null, [], b, at("2027-01-01"))).toEqual({ month: "2027-01", cents: 30000, leftCents: 170000, today: false });
  expect(savingsTurn(null, [], b, at("2027-01-08"))).toBe(null);
  expect(savingsTurn(null, [{ month: "2027-01", cents: 0 }], b, at("2027-01-02"))).toBe(null);
});

it("el aviso sale el día 1 y dice qué hacer", async () => {
  const a = await cuenta();
  const { id } = await env.DB.prepare("SELECT id FROM users").first();
  const uno = at(shiftMonth(este, 1) + "-01");
  expect((await monthNotice(env, { id }, uno)).body).toBe("¿Tienes 1.500 €, como el mes pasado? Revisa tu presupuesto.");
  expect(await monthNotice(env, { id }, uno + 86400000)).toBe(null);
  const { categories } = await mes(a);
  await a.call("/budget", { month: este, incomeCents: 200000, savingsCents: 30000, monthlyBudgetCents: 0, categories });
  expect(await monthNotice(env, { id }, uno)).toMatchObject({ kind: "mes", body: "Aparta 300 € para ahorro y revisa tu presupuesto." });
  await env.DB.prepare("UPDATE users SET month_checked = ?").bind(shiftMonth(este, 1)).run();
  expect(await monthNotice(env, { id }, uno)).toBe(null);
});
