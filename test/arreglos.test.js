// Fallos corregidos en diciembre de 2026: cada prueba reproduce lo que le pasaba al usuario.
import { describe, expect, it } from "vitest";
import { foreignCurrency, parseAmount } from "../public/js/importe.js";
import { leftShown, paidOn } from "../public/js/format.js";
import { cuenta } from "./ayuda.js";

const DIA = 86400000;
const pago = (comercio, importe, minutos = 0, tarjeta = "Mi Visa") => ({ comercio, importe, tarjeta, fecha: new Date(Date.now() - DIA - minutos * 60000).toISOString() });
// "2026-12" + n meses
const mes = (n) => {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" }).format(Date.now()).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

describe("importes", () => {
  it.each([
    ["1.234 €", 1234],
    ["1,234", 1234],
    ["1.234.567", 1234567],
    ["1.234,56", 1234.56],
    ["0.500", 0.5],
    ["12,5", 12.5],
    ["1234,56", 1234.56],
    ["12,50 kr.", 12.5],
    ["-1.200", -1200],
  ])("%s → %s", (raw, n) => expect(parseAmount(raw)).toBe(n));

  it("distingue otras monedas del euro", () => {
    for (const s of ["$50.00", "£3", "50 USD", "CHF 20"]) expect(foreignCurrency(s), s).toBe(true);
    for (const s of ["12,50 €", "€12.50", "12,50", "EUR 12", "3 euros", 12, undefined]) expect(foreignCurrency(s), String(s)).toBe(false);
  });

  it("lo gastado más lo que queda suma el presupuesto", () => {
    expect(leftShown(150000, 55850)).toBe(94100);
    expect(leftShown(25000, 41000)).toBe(-16000);
  });

  it("la fecha del historial se lee bien", () => {
    expect(paidOn(Date.now())).toBe("Pago de hoy");
    expect(paidOn(Date.UTC(2025, 10, 12, 12))).toBe("Pago del 12 nov 2025");
  });
});

describe("pagos que hay que revisar", () => {
  it("un importe ilegible se guarda en Por revisar y se escribe a mano", async () => {
    const a = await cuenta();
    expect((await a.ingest(pago("BAR", ""))).status).toBe(400);
    expect((await a.ingest(pago("BAR", "0,00 €"))).status).toBe(400);
    const { items } = (await a.call("/pending")).data;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ amountCents: 0, amountRaw: "" });
    const [{ id }] = items;
    expect((await a.call(`/pending/${id}/confirm`, { categoryId: a.cat("Ocio") })).status).toBe(400);
    expect((await a.call(`/charges/${id}`, { categoryId: a.cat("Ocio") })).status).toBe(400);
    expect((await a.call(`/charges/${id}`, { amountCents: 900, categoryId: a.cat("Ocio") })).status).toBe(200);
    expect((await a.call(`/charges/${id}`)).data.charge).toMatchObject({ amountCents: 900, amountRaw: null, status: "done" });
  });

  it("reenviar el mismo pago ilegible no lo duplica", async () => {
    const a = await cuenta();
    const p = pago("BAR", "??");
    await a.ingest(p);
    await a.ingest(p);
    expect((await a.call("/pending/count")).data.count).toBe(1);
  });

  it("otra moneda no se coloca sola aunque el comercio esté recordado", async () => {
    const a = await cuenta();
    await a.ingest([pago("DELI", "3 €", 1), pago("DELI", "$9.00", 2)]);
    const euro = (await a.call("/pending")).data.items.find((i) => i.amountRaw === null);
    const r = await a.call(`/pending/${euro.id}/confirm`, { categoryId: a.cat("Ocio"), remember: true });
    expect(r.data.appliedIds).toEqual([]);
    await a.ingest(pago("DELI", "$50.00", 3));
    expect((await a.call("/pending")).data.items.map((i) => i.amountRaw).sort()).toEqual(["$50.00", "$9.00"]);
  });
});

describe("comercios", () => {
  it("corregir la categoría en Pago corrige también el comercio recordado", async () => {
    const a = await cuenta();
    await a.ingest(pago("BAR PEPE", "3", 3));
    const [p] = (await a.call("/pending")).data.items;
    await a.call(`/pending/${p.id}/confirm`, { categoryId: a.cat("Ropa"), remember: true });
    await a.call(`/charges/${p.id}`, { categoryId: a.cat("Ocio") });
    await a.ingest(pago("BAR PEPE", "4", 1));
    expect((await a.call("/history")).data.charges[0].categoryId).toBe(a.cat("Ocio"));
  });

  it("deshacer un cambio de categoría deja el comercio recordado como estaba", async () => {
    const a = await cuenta();
    await a.ingest(pago("BAR PEPE", "3", 3));
    const [p] = (await a.call("/pending")).data.items;
    await a.call(`/pending/${p.id}/confirm`, { categoryId: a.cat("Ropa"), remember: true });
    // Se había movido el comercio: vuelve con el pago.
    let r = await a.call(`/charges/${p.id}`, { categoryId: a.cat("Ocio") });
    expect(r.data.ruleMoved).toBe(true);
    await a.call(`/charges/${p.id}`, { categoryId: a.cat("Ropa"), keepRule: false });
    await a.ingest(pago("BAR PEPE", "4", 1));
    const dos = (await a.call("/history")).data.charges[0];
    expect(dos.categoryId).toBe(a.cat("Ropa"));
    // Un pago que estaba en otra categoría distinta de la recordada: ni el cambio ni deshacerlo la tocan.
    await a.call(`/charges/${dos.id}`, { categoryId: a.cat("Ocio") });
    await a.call(`/charges/${dos.id}`, { categoryId: a.cat("Transporte"), keepRule: true });
    r = await a.call(`/charges/${dos.id}`, { categoryId: a.cat("Ocio") });
    expect(r.data.ruleMoved).toBe(false);
    await a.call(`/charges/${dos.id}`, { categoryId: a.cat("Transporte"), keepRule: !r.data.ruleMoved });
    await a.ingest(pago("BAR PEPE", "5", 0));
    expect((await a.call("/history")).data.charges[0].categoryId).toBe(a.cat("Ocio"));
  });

  it("sin recordar, corregir un pago no crea ninguna regla", async () => {
    const a = await cuenta();
    await a.ingest(pago("BAR PEPE", "3", 3));
    const [p] = (await a.call("/pending")).data.items;
    await a.call(`/pending/${p.id}/confirm`, { categoryId: a.cat("Ropa"), remember: false });
    await a.call(`/charges/${p.id}`, { categoryId: a.cat("Ocio") });
    await a.ingest(pago("BAR PEPE", "4", 1));
    expect((await a.call("/pending/count")).data.count).toBe(1);
  });

  it("poner nombre a un gasto sin comercio no toca los demás", async () => {
    const a = await cuenta();
    const nuevo = async () => (await a.call("/charges", { amountCents: 500, categoryId: a.cat("Ocio") })).data.id;
    const [uno, dos] = [await nuevo(), await nuevo()];
    await a.call(`/charges/${uno}`, { merchant: "Concierto" });
    expect((await a.call(`/charges/${uno}`)).data.charge.merchant).toBe("Concierto");
    expect((await a.call(`/charges/${dos}`)).data.charge.merchant).toBe("Ocio");
  });
});

describe("más de 100 pagos a la vez", () => {
  it("guardar la tarjeta los asigna, y deshacer los devuelve", async () => {
    const a = await cuenta();
    await a.ingest({ cola: Array.from({ length: 130 }, (_, i) => JSON.stringify(pago("KIOSKO", "2 €", i))).join("\n") });
    const r = await a.call("/cards", { name: "Visa", last4: "1111", walletName: "Mi Visa", color: "#1B1B1F" });
    expect(r.status).toBe(201);
    const { items } = (await a.call("/pending")).data;
    expect(items.every((i) => i.card?.last4 === "1111")).toBe(true);
    const c = await a.call(`/pending/${items[0].id}/confirm`, { categoryId: a.cat("Ocio"), remember: true });
    expect(c.data.appliedIds).toHaveLength(129);
    expect((await a.call(`/pending/${items[0].id}/undo`, { forgetRule: true, appliedIds: c.data.appliedIds })).status).toBe(200);
    expect((await a.call("/pending/count")).data.count).toBe(130);
  });
});

describe("presupuesto por meses", () => {
  const ver = async (a, n) => {
    const { data } = await a.call("/month?month=" + mes(n));
    return [data.monthlyBudgetCents, data.categories.find((c) => c.name === "Ocio").budgetCents];
  };
  const guardar = (a, total, ocio, month) => a.call("/budget", { month, monthlyBudgetCents: total, categories: [{ id: a.cat("Ocio"), budgetCents: ocio }] });

  it("cambiarlo hoy no toca los meses pasados y vale para los siguientes", async () => {
    const a = await cuenta();
    await guardar(a, 90000, 1000);
    expect(await ver(a, -1)).toEqual([150000, 15000]);
    expect(await ver(a, 0)).toEqual([90000, 1000]);
    expect(await ver(a, 2)).toEqual([90000, 1000]);
  });

  it("cambiar un mes concreto vale desde ese mes", async () => {
    const a = await cuenta();
    await guardar(a, 90000, 1000);
    await guardar(a, 80000, 2000, mes(1));
    expect(await ver(a, 0)).toEqual([90000, 1000]);
    expect(await ver(a, 1)).toEqual([80000, 2000]);
    await guardar(a, 70000, 3000, mes(-1));
    expect(await ver(a, -2)).toEqual([150000, 15000]);
    expect(await ver(a, 1)).toEqual([70000, 3000]);
    expect((await guardar(a, 1, 1, "2026-13")).status).toBe(400);
  });

  it("no se puede tocar la categoría de otra cuenta", async () => {
    const a = await cuenta();
    const b = await cuenta("otra@dipper.test");
    await b.call("/budget", { monthlyBudgetCents: 100, categories: [{ id: a.cat("Ocio"), budgetCents: 1 }] });
    expect(await ver(a, 0)).toEqual([150000, 15000]);
  });
});

it("una fecha fuera de rango da error en vez de guardarse con la de hoy", async () => {
  const a = await cuenta();
  const r = await a.call("/charges", { amountCents: 100, categoryId: a.cat("Ocio"), date: Date.now() - 500 * DIA });
  expect(r.status).toBe(400);
  expect((await a.call("/history")).data.charges).toHaveLength(0);
});

describe("comercios escritos a mano", () => {
  it("con otras mayúsculas es el mismo comercio y sale una sola vez", async () => {
    const a = await cuenta();
    for (const merchant of ["Mercadona", "mercadona"]) {
      expect((await a.call("/charges", { amountCents: 500, merchant, categoryId: a.cat("Ocio") })).status).toBe(201);
    }
    const { merchants } = (await a.call("/charges/new")).data;
    expect(merchants.filter((m) => m.name.toLowerCase() === "mercadona")).toEqual([{ name: "Mercadona", categoryId: a.cat("Ocio") }]);
  });
});
