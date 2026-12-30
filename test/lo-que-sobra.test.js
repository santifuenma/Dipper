// Lo que sobra de un mes: al empezar el siguiente se elige si va al ahorro, se suma a ese mes o se deja así.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dueDate } from "../src/fixed.js";
import { leftoverOf } from "../src/leftover.js";
import { monthKey, shiftMonth } from "../src/util.js";
import { cuenta } from "./ayuda.js";

const este = monthKey(Date.now());
const [antes, sig] = [shiftMonth(este, -1), shiftMonth(este, 1)];
// Solo se pregunta los primeros días del mes: las pruebas ocurren el día 2, sea hoy el día que sea.
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: dueDate(este, 2) }));
afterEach(() => vi.useRealTimers());
const mes = async (a, m) => (await a.call("/month" + (m ? "?month=" + m : ""))).data;

// Cuenta de hace tiempo, con 1.500 € de presupuesto y lo que se diga gastado el mes pasado.
async function con(gastado, email) {
  const a = await cuenta(email);
  await env.DB.prepare("UPDATE users SET created_at = ?").bind(dueDate(shiftMonth(este, -3), 1)).run();
  if (gastado) await a.call("/charges", { amountCents: gastado, categoryId: a.cat("Ocio"), date: dueDate(antes, 10) });
  return a;
}
const elegir = (a, choice, month = antes) => a.call("/leftover", { month, choice });

it("solo se pregunta si sobró de verdad", () => {
  const base = { month: "2026-12", budget: 150000, chosen: [], since: Date.parse("2026-11-30T12:00:00Z"), rows: [{ at: Date.parse("2026-12-10T12:00:00Z"), cents: 137950, status: "pending" }] };
  expect(leftoverOf(base)).toEqual({ month: "2026-12", cents: 12000, pendingCount: 1 }); // 120,50 € → 120 €
  for (const x of [{ budget: 0 }, { budget: 137950 }, { budget: 100000 }, { rows: [] }, { chosen: [{ month: "2026-12" }] }, { since: Date.parse("2026-12-05T12:00:00Z") }]) expect(leftoverOf({ ...base, ...x })).toBe(null);
});

it("sumarlo a este mes vale solo para este mes, y se puede deshacer", async () => {
  const a = await con(138000);
  expect(await mes(a)).toMatchObject({ leftover: { month: antes, cents: 12000, pendingCount: 0 }, monthlyBudgetCents: 150000, extraCents: 0 });
  expect((await mes(a, antes)).leftover).toBe(null);
  vi.setSystemTime(dueDate(este, 8));
  expect((await mes(a)).leftover).toBe(null);
  vi.setSystemTime(dueDate(este, 2));
  expect((await elegir(a, "sumar")).data).toEqual({ ok: true, cents: 12000 });
  expect(await mes(a)).toMatchObject({ leftover: null, monthlyBudgetCents: 162000, extraCents: 12000, savedTotalCents: 0 });
  expect((await mes(a, sig)).monthlyBudgetCents).toBe(150000);
  expect((await mes(a, antes)).monthlyBudgetCents).toBe(150000);
  expect((await elegir(a, "ahorro")).status).toBe(409);
  await a.call("/leftover/undo", { month: antes });
  expect(await mes(a)).toMatchObject({ leftover: { cents: 12000 }, monthlyBudgetCents: 150000 });
  expect((await a.call("/leftover/undo", { month: antes })).status).toBe(404);
});

it("al guardar el presupuesto, lo sumado no se cuenta dos veces ni pasa a los meses siguientes", async () => {
  const a = await con(138000);
  await elegir(a, "sumar");
  const { categories } = await mes(a);
  const guardar = (monthlyBudgetCents, extra) => a.call("/budget", { month: este, monthlyBudgetCents, incomeCents: 0, categories: categories.map((c) => ({ id: c.id, budgetCents: c.budgetCents })), ...extra });
  await guardar(162000, { only: true });
  expect((await mes(a)).monthlyBudgetCents).toBe(162000);
  await guardar(172000);
  expect([(await mes(a)).monthlyBudgetCents, (await mes(a, sig)).monthlyBudgetCents]).toEqual([172000, 160000]);
  // Un total por debajo de lo sumado se respeta.
  await guardar(5000, { only: true });
  expect([(await mes(a)).monthlyBudgetCents, (await mes(a, sig)).monthlyBudgetCents]).toEqual([5000, 160000]);
});

it("con nómina, lo sumado queda sin repartir", async () => {
  const a = await con(138000);
  const { categories } = await mes(a);
  await a.call("/budget", { month: este, only: true, monthlyBudgetCents: 0, incomeCents: 200000, savingsCents: 50000, categories: categories.map((c) => ({ id: c.id, budgetCents: 25000 })) });
  await elegir(a, "sumar");
  expect(await mes(a)).toMatchObject({ monthlyBudgetCents: 162000, savingsCents: 50000, unassignedCents: 12000 });
});

it("guardarlo como ahorro suma a lo apartado, también sin nómina; dejarlo así no cambia nada", async () => {
  const a = await con(138000);
  await elegir(a, "ahorro");
  expect(await mes(a)).toMatchObject({ leftover: null, savedTotalCents: 12000, monthlyBudgetCents: 150000, savingsDone: false });
  await a.call("/leftover/undo", { month: antes });
  await elegir(a, "nada");
  expect(await mes(a)).toMatchObject({ leftover: null, savedTotalCents: 0, monthlyBudgetCents: 150000 });
});

it("no se puede elegir sin sobrante, de otro mes ni otra cosa; al borrar la cuenta se borra", async () => {
  const a = await con(150000);
  expect((await mes(a)).leftover).toBe(null);
  expect((await elegir(a, "sumar")).status).toBe(409);
  expect((await elegir(a, "sumar", este)).status).toBe(400);
  expect((await elegir(a, "otra")).status).toBe(400);
  const b = await con(1000, "otra@dipper.test");
  await elegir(b, "ahorro");
  await b.call("/auth/delete-account", { password: "contraseña1" });
  expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM leftovers").first()).n).toBe(0);
});

it("el ahorro que no se apartó también sobró; el apartado, no", async () => {
  const a = await con(20000);
  const { categories } = await mes(a);
  await a.call("/budget", { month: antes, monthlyBudgetCents: 0, incomeCents: 200000, savingsCents: 50000, categories: categories.map((c) => ({ id: c.id, budgetCents: 25000 })) });
  expect((await mes(a)).leftover.cents).toBe(180000);
  await a.call("/savings", { month: antes, cents: 50000 });
  expect((await mes(a)).leftover.cents).toBe(130000);
  expect((await elegir(a, "ahorro")).data.cents).toBe(130000);
  expect((await mes(a)).savedTotalCents).toBe(180000);
});
