// La bienvenida: reparto de partida con los gastos fijos dentro y alta de gastos fijos sin apuntar antes un pago.
import { expect, it } from "vitest";
import { fitBudget } from "../src/budget.js";
import { dateKey, monthKey, shiftMonth } from "../src/util.js";
import { cuenta } from "./ayuda.js";

const total = (r) => r.reduce((a, c) => a + c.budgetCents, 0);
const clave = (n) => "clave-de-prueba-" + n;

it("el reparto en decenas suma justo y no baja de los gastos fijos", () => {
  const cats = [{ id: 1, budgetCents: 0, minCents: 42500 }, { id: 2, budgetCents: 38000 }, { id: 3, budgetCents: 24000 }, { id: 4, budgetCents: 20000, minCents: 1300 }];
  for (const euros of [912, 1500, 2347, 600]) {
    const r = fitBudget(cats, euros * 100, 10);
    expect(total(r)).toBe(euros * 100);
    expect(r[0].budgetCents).toBeGreaterThanOrEqual(43000);
    expect(r[3].budgetCents).toBeGreaterThanOrEqual(2000);
    expect(r.filter((c) => c.budgetCents % 1000).length).toBeLessThanOrEqual(1); // solo una se lleva el pico
  }
  // Si ni los fijos caben, se reparte lo que hay.
  expect(total(fitBudget(cats, 30000, 10))).toBe(30000);
  expect(total(fitBudget(cats, 0, 10))).toBe(0);
  // Todo a cero: a partes iguales.
  expect(total(fitBudget([{ id: 1, budgetCents: 0 }, { id: 2, budgetCents: 0 }, { id: 3, budgetCents: 0 }], 10000, 10))).toBe(10000);
});

it("un gasto fijo nuevo cuenta desde este mes, no se duplica y al deshacerlo se va su pago", async () => {
  const a = await cuenta("fijo@dipper.test");
  const b = await cuenta("otra@dipper.test");
  const hoy = Date.now();
  const dia = Number(dateKey(hoy).slice(8));
  const nuevo = { name: "Alquiler", amountCents: 42500, day: 1, categoryId: a.cat("Ocio"), clientKey: clave(1) };

  for (const mal of [{ name: " " }, { amountCents: 0 }, { amountCents: -100 }, { day: 32 }, { day: "1" }, { clientKey: "x" }, { categoryId: b.cat("Ocio") }]) {
    expect((await a.call("/fixed", { ...nuevo, ...mal })).status).toBe(400);
  }
  const { status, data } = await a.call("/fixed", nuevo);
  expect(status).toBe(201);
  expect((await a.call("/fixed", nuevo)).data).toEqual({ id: data.id, already: true });
  expect((await b.call("/fixed", { ...nuevo, categoryId: b.cat("Ocio") })).status).toBe(201); // la clave es de cada cuenta

  // Su día ya ha llegado: se apunta solo, una vez.
  const mes = (await a.call("/month")).data;
  expect(mes.charges).toHaveLength(1);
  expect(mes.charges[0]).toMatchObject({ merchant: "Alquiler", amountCents: 42500, fixed: 1, status: "done" });
  expect((await a.call("/fixed")).data.items[0]).toMatchObject({ day: 1, nextMonth: shiftMonth(monthKey(hoy), 1), charged: true });

  // Uno que aún no toca espera a su día.
  if (dia < 28) {
    await a.call("/fixed", { ...nuevo, name: "Luz", day: dia + 1, clientKey: clave(2) });
    const m = (await a.call("/month")).data;
    expect(m.charges).toHaveLength(1);
    expect(m.upcoming[0]).toMatchObject({ merchant: "Luz" });
  }

  // El reparto de partida lo respeta; el de siempre, no lo mira.
  const cats = [{ id: a.cat("Ocio"), budgetCents: 1000 }, { id: a.cat("Ropa"), budgetCents: 90000 }];
  const con = (await a.call("/budget/fit", { targetCents: 60000, categories: cats, start: true })).data.categories;
  expect(con[0].budgetCents).toBeGreaterThanOrEqual(43000);
  expect(total(con)).toBe(60000);
  expect((await a.call("/budget/fit", { targetCents: 60000, categories: cats })).data.categories[0].budgetCents).toBeLessThan(1000);

  expect((await b.call(`/fixed/${data.id}/delete`, { undo: true })).status).toBe(404);
  await a.call(`/fixed/${data.id}/delete`, { undo: true });
  expect((await a.call("/month")).data.charges).toEqual([]);
});

it("borrar un gasto fijo sin deshacer deja lo ya cobrado, y el mes dice si ya hay presupuesto", async () => {
  const a = await cuenta("borra@dipper.test");
  expect((await a.call("/month")).data.budgeted).toBe(false);
  const { data } = await a.call("/fixed", { name: "Gimnasio", amountCents: 3000, day: 1, categoryId: a.cat("Ocio"), clientKey: clave(3) });
  await a.call("/month");
  await a.call(`/fixed/${data.id}/delete`, {});
  const m = (await a.call("/month")).data;
  expect(m.charges).toHaveLength(1);
  await a.call("/budget", { incomeCents: 90000, savingsCents: 0, monthlyBudgetCents: 90000, categories: m.categories.map((c) => ({ id: c.id, budgetCents: c.budgetCents })) });
  expect((await a.call("/month")).data.budgeted).toBe(true);
});
