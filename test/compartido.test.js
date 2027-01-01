// Pago compartido: lo que te devuelven se resta y queda registrado.
import { beforeEach, describe, expect, it } from "vitest";
import { cuenta } from "./ayuda.js";

let n = 0;
let c;
beforeEach(async () => {
  c = await cuenta(`compartido${++n}@dipper.test`);
});
const gasto = (extra) => ({ amountCents: 2400, sharedCents: 2460, categoryId: c.cat("Ocio"), concept: "Cena", date: Date.now(), ...extra });
const ver = async (id) => (await c.call("/charges/" + id)).data.charge;

describe("a mano y en Pago", () => {
  it("guarda lo pagado y el mes cuenta solo tu parte", async () => {
    const { data } = await c.call("/charges", gasto());
    expect(await ver(data.id)).toMatchObject({ amountCents: 2400, sharedCents: 2460 });
    expect((await c.call("/month")).data.totalCents).toBe(2400);
  });
  it("se pone, se cambia y se quita después", async () => {
    const { data } = await c.call("/charges", gasto({ amountCents: 5000, sharedCents: 0 }));
    await c.call("/charges/" + data.id, { amountCents: 3000, sharedCents: 2000 });
    expect(await ver(data.id)).toMatchObject({ amountCents: 3000, sharedCents: 2000 });
    await c.call("/charges/" + data.id, { concept: "Otra cosa" });
    expect((await ver(data.id)).sharedCents).toBe(2000);
    await c.call("/charges/" + data.id, { amountCents: 5000, sharedCents: 0 });
    expect(await ver(data.id)).toMatchObject({ amountCents: 5000, sharedCents: 0 });
  });
  it("rechaza cantidades que no valen", async () => {
    for (const sharedCents of [-1, 1.5, "100", null]) expect((await c.call("/charges", gasto({ sharedCents }))).status).toBe(400);
    expect((await c.call("/charges", gasto({ amountCents: -500, sharedCents: 100 }))).status).toBe(400);
  });
  it("borrar y deshacer lo conserva, y el CSV lo enseña", async () => {
    const { data } = await c.call("/charges", gasto());
    await c.call(`/charges/${data.id}/delete`, {});
    await c.call(`/charges/${data.id}/restore`, {});
    expect((await ver(data.id)).sharedCents).toBe(2460);
    expect((await c.call("/export")).text).toContain("24,00;A mano;48,60;24,60");
  });
});

describe("Por revisar", () => {
  const llega = async () => {
    await c.ingest({ importe: "54,00", comercio: "BOLERA RARA", tarjeta: "Visa", fecha: new Date().toISOString() });
    return (await c.call("/pending")).data.items[0];
  };
  it("resta al confirmar; al deshacer vuelve con lo que ya se había puesto", async () => {
    const it0 = await llega();
    expect((await c.call(`/pending/${it0.id}/confirm`, { categoryId: c.cat("Ocio"), sharedCents: 2700 })).status).toBe(200);
    expect(await ver(it0.id)).toMatchObject({ amountCents: 2700, sharedCents: 2700 });
    await c.call(`/pending/${it0.id}/undo`, {});
    expect((await c.call("/pending")).data.items[0]).toMatchObject({ amountCents: 5400, sharedCents: 2700 });
    await c.call(`/pending/${it0.id}/confirm`, { categoryId: c.cat("Ocio"), sharedCents: 0 });
    expect(await ver(it0.id)).toMatchObject({ amountCents: 5400, sharedCents: 0 });
  });
  it("no deja que te devuelvan todo o más", async () => {
    const it0 = await llega();
    for (const sharedCents of [5400, 6000]) expect((await c.call(`/pending/${it0.id}/confirm`, { categoryId: c.cat("Ocio"), sharedCents })).status).toBe(400);
  });
});

describe("cada mes", () => {
  it("el gasto fijo repite lo que te devuelven", async () => {
    // Del mes pasado, para que este mes ya se haya apuntado (o esté por cobrarse) solo.
    const d = new Date();
    const date = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1, 11);
    await c.call("/charges", gasto({ amountCents: 65000, sharedCents: 45000, repeat: true, date }));
    const { data } = await c.call("/month");
    expect([...data.charges, ...data.upcoming].map((x) => [x.amountCents, x.sharedCents])).toEqual([[65000, 45000]]);
    const f = (await c.call("/fixed")).data.items[0];
    expect(f).toMatchObject({ amountCents: 65000, sharedCents: 45000 });
    await c.call("/fixed/" + f.id, { amountCents: 70000, sharedCents: 40000, day: f.day, categoryId: f.categoryId, cardId: null, concept: "Alquiler" });
    expect((await c.call("/fixed")).data.items[0]).toMatchObject({ amountCents: 70000, sharedCents: 40000 });
  });
});
