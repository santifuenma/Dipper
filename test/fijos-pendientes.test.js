// Lo que aún no se ha cobrado no suma, y los gastos fijos pueden tener un último mes.
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { dueDate, dueMonths, upcomingFixed, validEnd } from "../src/fixed.js";
import { monthKey, shiftMonth } from "../src/util.js";
import { cuenta } from "./ayuda.js";

const este = monthKey(Date.now());
const viene = shiftMonth(este, 1);
const luego = shiftMonth(este, 2);

it("un gasto con fecha futura se ve en su mes sin sumar en el total, la tarjeta ni la categoría", async () => {
  const a = await cuenta();
  const { data: k } = await a.call("/cards", { name: "Visa", last4: "1111", color: "#1B1B1F" });
  const base = { cardId: k.card.id, categoryId: a.cat("Ocio"), date: dueDate(viene, 5) };
  await a.call("/charges", { ...base, amountCents: 70000, merchant: "Piso", concept: "Alquiler", repeat: true });
  await a.call("/charges", { ...base, amountCents: 2000, concept: "Concierto", date: dueDate(viene, 6) });
  const { data } = await a.call("/month?month=" + viene);
  expect(data).toMatchObject({ totalCents: 0, chargesTotalCents: 0, charges: [], upcomingTotalCents: 72000, previous: null });
  expect(data.upcoming.map((c) => c.concept)).toEqual(["Alquiler", "Concierto"]);
  expect(data.cards[0].spentCents).toBe(0);
  expect(data.categories.find((c) => c.name === "Ocio").spentCents).toBe(0);
  expect((await a.call(`/month?month=${viene}&tarjeta=0`)).data.upcoming).toEqual([]);
  // En comparar y en el buscador tampoco suma.
  expect((await a.call("/search?q=concierto")).data).toMatchObject({ count: 1, totalCents: 0 });

  // Al mes siguiente, el fijo sale aunque aún no esté apuntado; el suelto no.
  const otro = (await a.call("/month?month=" + luego)).data;
  expect(otro.upcoming).toHaveLength(1);
  expect(otro.upcoming[0]).toMatchObject({ id: null, amountCents: 70000, concept: "Alquiler", fixed: 1 });
});

it("llegado su día, cuenta", async () => {
  const a = await cuenta();
  const { data } = await a.call("/charges", { amountCents: 2000, concept: "Concierto", categoryId: a.cat("Ocio"), date: dueDate(viene, 5) });
  await env.DB.prepare("UPDATE charges SET occurred_at = ? WHERE id = ?").bind(Date.now(), data.id).run();
  expect((await a.call("/month")).data).toMatchObject({ totalCents: 2000, upcoming: [] });
});

it("siempre se puede avanzar un mes, aunque no haya nada", async () => {
  const a = await cuenta();
  expect((await a.call("/month")).data.latest).toBe(viene);
  await a.call("/charges", { amountCents: 100, categoryId: a.cat("Ocio"), date: dueDate(luego, 5) });
  expect((await a.call("/month")).data.latest).toBe(luego);
});

it("con límite no pasa del último mes", () => {
  const hoy = Date.UTC(2027, 4, 20, 12);
  expect(dueMonths("2027-01", 5, hoy, "2027-03")).toEqual(["2027-02", "2027-03"]);
  expect(dueMonths("2027-03", 5, hoy, "2027-03")).toEqual([]);
  expect(dueMonths("2027-01", 5, hoy, null)).toEqual(["2027-02", "2027-03", "2027-04", "2027-05"]);
  const f = { id: 1, last_month: "2027-05", end_month: "2027-07", day: 5, category_id: null };
  expect(["2027-05", "2027-06", "2027-07", "2027-08"].map((m) => upcomingFixed([f], m, [], hoy).length)).toEqual([0, 1, 1, 0]);
  expect([null, "2027-05", "2027-04", "2027-13", 3].map((e) => validEnd(e, "2027-05"))).toEqual([true, true, false, false, false]);
});

it("tras el último cobro sale de la lista y no vuelve a apuntarse; lo cobrado se queda", async () => {
  const a = await cuenta();
  const { status } = await a.call("/charges", { amountCents: 2900, concept: "Curso", categoryId: a.cat("Ocio"), repeat: true, endMonth: luego });
  expect(status).toBe(201);
  const [f] = (await a.call("/fixed")).data.items;
  expect(f).toMatchObject({ endMonth: luego, nextMonth: viene, noMerchant: 1 });
  expect((await a.call("/month?month=" + shiftMonth(este, 3))).data.upcoming).toEqual([]);
  // Como si hubiera empezado hace tres meses y terminara el pasado.
  await env.DB.prepare("UPDATE fixed_expenses SET last_month = ?, end_month = ?, day = 1").bind(shiftMonth(este, -3), shiftMonth(este, -1)).run();
  const total = async (m) => (await a.call("/month?month=" + m)).data.totalCents;
  expect([await total(shiftMonth(este, -2)), await total(shiftMonth(este, -1)), await total(este)]).toEqual([2900, 2900, 2900]); // este: el apuntado al crearlo
  expect((await a.call("/fixed")).data.items).toEqual([]);
  expect((await a.call("/charges", { amountCents: 100, categoryId: a.cat("Ocio"), repeat: true, endMonth: shiftMonth(este, -1) })).status).toBe(400);
});

it("cambiar o borrar uno que aún no ha empezado cambia o quita también su primer cobro", async () => {
  const a = await cuenta();
  await a.call("/charges", { amountCents: 1000, concept: "Gimnasio", categoryId: a.cat("Ocio"), repeat: true, date: dueDate(viene, 5) });
  const ver = async () => (await a.call("/month?month=" + viene)).data.upcoming.map((c) => c.amountCents);
  const [f] = (await a.call("/fixed")).data.items;
  expect(f.nextMonth).toBe(viene);
  const cambio = { amountCents: 1500, day: 8, categoryId: a.cat("Ocio"), concept: "Gimnasio" };
  expect((await a.call("/fixed/" + f.id, { ...cambio, endMonth: este })).status).toBe(400);
  expect((await a.call("/fixed/" + f.id, { ...cambio, endMonth: viene })).status).toBe(200);
  expect(await ver()).toEqual([1500]);
  expect((await a.call("/month?month=" + luego)).data.upcoming).toEqual([]);
  // Sin mandar el límite (app de iPhone), se queda como estaba.
  await a.call("/fixed/" + f.id, cambio);
  expect((await a.call("/fixed")).data.items[0].endMonth).toBe(viene);
  await a.call(`/fixed/${f.id}/delete`, {});
  expect(await ver()).toEqual([]);

  // Borrado antes de tocarlo: el primer cobro, que ya estaba apuntado, se va con él.
  await a.call("/charges", { amountCents: 1000, concept: "Piscina", categoryId: a.cat("Ocio"), repeat: true, date: dueDate(viene, 5) });
  expect(await ver()).toEqual([1000]);
  await a.call(`/fixed/${(await a.call("/fixed")).data.items[0].id}/delete`, {});
  expect(await ver()).toEqual([]);
});

it("al cambiar uno, el pago de este mes solo cambia si se pide, y los pasados nunca", async () => {
  const a = await cuenta();
  const tarjeta = async (name) => (await a.call("/cards", { name, last4: "1111", color: "#1B1B1F" })).data.card.id;
  const [uno, dos] = [await tarjeta("Uno"), await tarjeta("Dos")];
  await a.call("/charges", { amountCents: 1000, concept: "Gimnasio", categoryId: a.cat("Ocio"), cardId: uno, repeat: true });
  const [f] = (await a.call("/fixed")).data.items;
  expect(f.charged).toBe(true);
  // Uno del mes pasado, del mismo gasto fijo.
  await env.DB.prepare(
    `INSERT INTO charges (user_id, amount_cents, merchant_raw, merchant_key, merchant_name, card_id, category_id, status, source, occurred_at, created_at, ingest_key)
     SELECT user_id, amount_cents, merchant_raw, merchant_key, merchant_name, card_id, category_id, status, source, ?, created_at, ? FROM charges`
  ).bind(dueDate(shiftMonth(este, -1), 5), `fijo:${f.id}:${shiftMonth(este, -1)}`).run();
  const ver = async (m) => (await a.call("/month?month=" + m)).data.cards.map((c) => c.spentCents);
  const cambio = { amountCents: 2500, concept: "Gimnasio nuevo", categoryId: a.cat("Ropa"), cardId: dos, day: f.day };

  await a.call("/fixed/" + f.id, cambio);
  expect(await ver(este)).toEqual([1000, 0]);
  const antes = (await a.call("/month")).data.charges[0];
  await a.call("/fixed/" + f.id, { ...cambio, thisMonth: true });
  expect(await ver(este)).toEqual([0, 2500]);
  expect((await a.call("/month")).data.charges[0]).toMatchObject({ id: antes.id, concept: "Gimnasio nuevo", categoryId: a.cat("Ropa"), occurredAt: antes.occurredAt });
  expect(await ver(shiftMonth(este, -1))).toEqual([1000, 0]);

  // Borrado el de este mes, no hay nada que preguntar ni vuelve.
  await a.call(`/charges/${antes.id}/delete`, {});
  expect((await a.call("/fixed")).data.items[0].charged).toBe(false);
  await a.call("/fixed/" + f.id, { ...cambio, thisMonth: true });
  expect(await ver(este)).toEqual([0, 0]);
});
