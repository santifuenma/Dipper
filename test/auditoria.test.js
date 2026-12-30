// Los 10 arreglos de la auditoría: nómina y ahorro, ajustar el reparto, deshacer un borrado, repetidos y envío sin conexión.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { fitBudget } from "../src/budget.js";
import { isPayday } from "../src/payday.js";
import { markRepeated } from "../src/charges.js";
import { runNotices } from "../src/notices.js";
import { euros, eurosInt, typedAmount } from "../public/js/format.js";
import { cuenta } from "./ayuda.js";

const mesDe = async (a, q = "") => (await a.call("/month" + q)).data;
const gasto = (a, body) => a.call("/charges", { amountCents: 1250, merchant: "Cafe Pepe", categoryId: a.cat("Ocio"), ...body });
const sumar = (l) => l.reduce((t, c) => t + c.budgetCents, 0);

describe("nómina y ahorro", () => {
  it("lo que no se reparte va a ahorro y el total para gastar es lo repartido", async () => {
    const a = await cuenta();
    expect(await mesDe(a)).toMatchObject({ incomeCents: 150000, savingsCents: 0, monthlyBudgetCents: 150000 });
    const categories = (await mesDe(a)).categories.map((c) => ({ id: c.id, budgetCents: 20000 }));
    // El total que mande la app no cuenta: con nómina lo calcula el servidor.
    expect((await a.call("/budget", { incomeCents: 200000, payday: 28, monthlyBudgetCents: 1, categories })).status).toBe(200);
    expect(await mesDe(a)).toMatchObject({ incomeCents: 200000, savingsCents: 80000, monthlyBudgetCents: 120000, payday: 28 });
    await gasto(a, { amountCents: 5000 });
    expect((await mesDe(a)).leftCents).toBe(195000); // sin apartar, el ahorro sigue contando
    // Borrar una categoría deja su parte en ahorro, no "sin asignar".
    await a.call(`/categories/${a.cat("Ropa")}/delete`, {});
    expect(await mesDe(a)).toMatchObject({ savingsCents: 100000, monthlyBudgetCents: 100000 });
    const { data } = await a.call("/compare");
    expect(data.months.at(-1).budgetCents).toBe(200000);
  });

  it("vale para los meses siguientes, no para los anteriores, y se puede quitar", async () => {
    const a = await cuenta();
    const hoy = await mesDe(a);
    const mes = (n) => { const [y, m] = hoy.month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
    const categories = hoy.categories.map((c) => ({ id: c.id, budgetCents: 10000 }));
    await a.call("/budget", { month: hoy.month, incomeCents: 100000, monthlyBudgetCents: 0, categories });
    expect((await mesDe(a, "?month=" + mes(1))).savingsCents).toBe(40000);
    expect((await mesDe(a, "?month=" + mes(-1))).incomeCents).toBe(150000);
    // Solo este mes: el siguiente se queda como estaba.
    await a.call("/budget", { month: hoy.month, only: true, incomeCents: 0, monthlyBudgetCents: 70000, categories });
    expect(await mesDe(a)).toMatchObject({ incomeCents: 70000, savingsCents: 0, monthlyBudgetCents: 70000 });
    expect((await mesDe(a, "?month=" + mes(1))).incomeCents).toBe(100000);
    // La app nativa no manda nómina: guardar desde ella no la toca.
    await a.call("/budget", { month: mes(1), monthlyBudgetCents: 90000, categories });
    expect((await mesDe(a, "?month=" + mes(1))).incomeCents).toBe(100000);
  });

  it("rechaza una nómina o un día que no valen", async () => {
    const a = await cuenta();
    for (const mal of [{ incomeCents: -1 }, { incomeCents: "x" }, { incomeCents: 100, payday: 33 }, { incomeCents: 100, payday: 0 }])
      expect((await a.call("/budget", { monthlyBudgetCents: 0, categories: [], ...mal })).status).toBe(400);
  });

  it("el 31 vale por el último día del mes", () => {
    expect(isPayday(31, Date.UTC(2027, 1, 28, 12))).toBe(true);
    expect(isPayday(31, Date.UTC(2027, 0, 30, 12))).toBe(false);
    expect(isPayday(null)).toBe(false);
  });
});

describe("ajustar el reparto", () => {
  it("cuadra justo, en euros enteros y en proporción", () => {
    const cats = [38000, 24000, 18000, 0, 25000].map((budgetCents, i) => ({ id: i + 1, budgetCents }));
    for (const total of [100000, 33300, 200100, 700, 0]) {
      const r = fitBudget(cats, total);
      expect(sumar(r)).toBe(total);
      expect(r.every((c) => c.budgetCents >= 0 && c.budgetCents % 100 === 0)).toBe(true);
      expect(r[3].budgetCents).toBe(0);
    }
    expect(fitBudget(cats.map((c) => ({ ...c, budgetCents: 0 })), 100000).map((c) => c.budgetCents)).toEqual([20000, 20000, 20000, 20000, 20000]);
    expect(fitBudget([{ id: 1, budgetCents: 30000 }], 30000)[0].budgetCents).toBe(30000);
  });
  it("por la API, y sin categorías no vale", async () => {
    const a = await cuenta();
    const { data } = await a.call("/budget/fit", { targetCents: 150000, categories: [{ id: 1, budgetCents: 90000 }, { id: 2, budgetCents: 90000 }] });
    expect(data.categories.map((c) => c.budgetCents)).toEqual([75000, 75000]);
    expect((await a.call("/budget/fit", { targetCents: 1, categories: [] })).status).toBe(400);
    expect((await a.call("/budget/fit", { targetCents: 1, categories: [null] })).status).toBe(400);
  });
});

describe("una categoría pasada no vacía las demás", () => {
  it("cada una conserva su estado y su presupuesto", async () => {
    const a = await cuenta();
    await gasto(a, { amountCents: 170000, categoryId: a.cat("Comida fuera") });
    const ocio = (await mesDe(a)).categories.find((c) => c.name === "Ocio");
    expect(ocio).toMatchObject({ budgetCents: 15000, spentCents: 0, leftCents: 15000, state: "ok" });
  });
});

describe("deshacer un borrado", () => {
  it("vuelve igual que estaba, y nadie más puede recuperarlo", async () => {
    const a = await cuenta();
    const b = await cuenta("otra@dipper.test");
    const { data } = await gasto(a, { concept: "con Ana" });
    const antes = (await mesDe(a)).charges[0];
    expect((await a.call(`/charges/${data.id}/delete`, {})).data.canUndo).toBe(true);
    expect((await mesDe(a)).totalCents).toBe(0);
    expect((await b.call(`/charges/${data.id}/restore`, {})).status).toBe(404);
    expect((await a.call(`/charges/${data.id}/restore`, {})).status).toBe(200);
    expect((await mesDe(a)).charges[0]).toEqual(antes);
    expect((await a.call(`/charges/${data.id}/restore`, {})).status).toBe(404);
  });
  it("si su categoría ya no está, vuelve a Por revisar; a los 30 días se borra del todo, y con la cuenta también", async () => {
    const a = await cuenta();
    const { data } = await gasto(a);
    await a.call(`/charges/${data.id}/delete`, {});
    await a.call(`/categories/${a.cat("Ocio")}/delete`, {});
    await a.call(`/charges/${data.id}/restore`, {});
    expect((await mesDe(a)).pendingCount).toBe(1);
    const cuantos = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM deleted_charges").first()).n;
    await a.call(`/charges/${data.id}/delete`, {});
    await runNotices(env, Date.now() + 29 * 86400000);
    expect(await cuantos()).toBe(1);
    await runNotices(env, Date.now() + 31 * 86400000);
    expect(await cuantos()).toBe(0);
    const otro = await gasto(a, { categoryId: a.cat("Ropa") });
    await a.call(`/charges/${otro.data.id}/delete`, {});
    await a.call("/auth/delete-account", { password: "contraseña1" });
    expect(await cuantos()).toBe(0);
  });
});

describe("pagos repetidos", () => {
  const p = (id, min, extra = {}) => ({ id, merchant: "Cafe Pepe", amountCents: 1250, cardId: 1, occurredAt: min * 60000, ...extra });
  it("mismo comercio, importe y tarjeta en 10 minutos", () => {
    const de = (...l) => markRepeated(l).map((c) => c.repeatedOf);
    expect(de(p(2, 9), p(1, 0))).toEqual([1, null]);
    expect(de(p(1, 0), p(2, 11))).toEqual([null, null]);
    expect(de(p(1, 0), p(2, 1, { cardId: 2 }))).toEqual([null, null]);
    expect(de(p(1, 0), p(2, 1, { amountCents: 1251 }))).toEqual([null, null]);
    expect(de(p(1, 0), p(2, 1, { fixed: 1 }))).toEqual([null, null]);
    expect(de(p(1, 0), p(2, 1, { notRepeated: 1 }), p(3, 2))).toEqual([null, null, 2]);
  });
  it("«Son dos» lo recuerda", async () => {
    const a = await cuenta();
    await gasto(a);
    const { data } = await gasto(a);
    const ver = async () => (await a.call("/charges/" + data.id)).data.charge;
    expect((await ver()).repeatedOf).toBeGreaterThan(0);
    expect((await mesDe(a)).charges.filter((c) => c.repeatedOf)).toHaveLength(1);
    expect((await a.call("/charges/" + data.id, { notRepeated: true })).status).toBe(200);
    expect((await ver()).repeatedOf).toBe(null);
  });
});

it("un gasto reenviado con la misma clave se apunta una sola vez", async () => {
  const a = await cuenta();
  const clientKey = "0b9f3c1e-aaaa-bbbb-cccc-000000000001";
  const uno = await gasto(a, { clientKey });
  const dos = await gasto(a, { clientKey });
  expect([uno.status, dos.status, dos.data.id]).toEqual([201, 200, uno.data.id]);
  expect((await mesDe(a)).charges).toHaveLength(1);
  // "Cada mes": ni el pago ni el gasto fijo se duplican.
  const fijo = { clientKey: "0b9f3c1e-aaaa-bbbb-cccc-000000000002", repeat: true, merchant: "Gimnasio" };
  const f1 = await gasto(a, fijo);
  const f2 = await gasto(a, fijo);
  expect(f2.data.id).toBe(f1.data.id);
  expect((await a.call("/fixed")).data.items).toHaveLength(1);
});

it("Nuevo gasto enseña primero las categorías que más se usan", async () => {
  const a = await cuenta();
  await gasto(a, { categoryId: a.cat("Ropa") });
  await gasto(a, { categoryId: a.cat("Ropa") });
  await gasto(a);
  const { data } = await a.call("/charges/new");
  expect(data.categories.slice(0, 2).map((c) => c.name)).toEqual(["Ropa", "Ocio"]);
});

it("importes en español: miles, céntimos y lo que se está escribiendo", () => {
  expect([eurosInt(50), eurosInt(990), eurosInt(900), eurosInt(1250), eurosInt(0), eurosInt(123456)]).toEqual(["0,50", "9,90", "9", "13", "0", "1.235"]);
  expect(euros(1250)).toBe("12,50 €");
  expect(["", "0,", "1234,5", "123456", "-1234,56"].map(typedAmount)).toEqual(["", "0,", "1.234,5", "123.456", "−1.234,56"]);
});
