// Categorías que terminan (Navidad): diciembre se queda como estaba y desde el mes siguiente no salen.
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { inMonth } from "../public/js/format.js";
import { activeIn } from "../src/categories.js";
import { cuenta } from "./ayuda.js";

const mover = (m, n) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };

async function conNavidad() {
  const a = await cuenta();
  const { data } = await a.call("/categories", { name: "Navidad", icon: "reg", color: "#FF8F7D" });
  const id = data.category.id;
  const mes = async (n = 0) => (await a.call("/month?month=" + mover(hoy, n))).data;
  const hoy = (await a.call("/month")).data.month;
  const cats = (await mes()).categories.map((c) => ({ id: c.id, budgetCents: c.id === id ? 30000 : c.budgetCents }));
  await a.call("/budget", { month: hoy, incomeCents: 200000, monthlyBudgetCents: 0, categories: cats });
  await a.call("/charges", { amountCents: 8000, merchant: "Jugueteria Sol", categoryId: id });
  const nav = (d) => d.categories.find((c) => c.id === id);
  return { a, id, hoy, mes, nav };
}

it("termina el mes que viene: este no cambia y el siguiente libera su presupuesto", async () => {
  const { a, id, hoy, mes, nav } = await conNavidad();
  const antes = await mes();
  const { data } = await a.call(`/categories/${id}/end`, {});
  expect(data.lastMonth).toBe(hoy);
  const ahora = await mes();
  expect(nav(ahora)).toMatchObject({ budgetCents: 30000, spentCents: 8000 });
  expect([ahora.monthlyBudgetCents, ahora.totalCents, ahora.pendingCount]).toEqual([antes.monthlyBudgetCents, antes.totalCents, 0]);
  const sig = await mes(1);
  expect(nav(sig)).toBeUndefined();
  expect(sig.savingsCents).toBe(antes.savingsCents + 30000);
  expect((await a.call(`/categories/${id}/end`, {})).status).toBe(400);
  // Deshacer lo deja como estaba.
  expect((await a.call(`/categories/${id}/restore`, {})).status).toBe(200);
  expect(nav(await mes(1)).budgetCents).toBe(30000);
  expect((await a.call(`/categories/${id}/restore`, {})).status).toBe(404);
});

it("terminada: no se elige ni recoge pagos solos, pero si tiene uno en ese mes se ve", async () => {
  const { a, id, hoy, mes, nav } = await conNavidad();
  await a.ingest({ importe: "5,00 €", comercio: "Jugueteria Sol", fecha: new Date(Date.now() - 1000).toISOString() });
  const [p] = (await a.call("/pending")).data.items;
  await a.call(`/pending/${p.id}/confirm`, { categoryId: id, remember: true });
  // Terminó el mes pasado.
  await env.DB.prepare("INSERT INTO category_breaks (category_id, from_month) VALUES (?, ?)").bind(id, hoy).run();
  expect(nav(await mes())).toMatchObject({ budgetCents: 0, spentCents: 8500 });
  expect((await a.call("/suggest?comercio=Jugueteria Sol")).data.categoryId).not.toBe(id);
  await a.ingest({ importe: "7,00 €", comercio: "Jugueteria Sol", fecha: new Date().toISOString() });
  const pend = (await a.call("/pending")).data;
  expect(pend.items).toHaveLength(1);
  expect(pend.items[0].suggestedCategoryId).not.toBe(id);
  const lista = (await a.call("/categories")).data.categories;
  expect(lista.find((c) => c.id === id)).toMatchObject({ ended: true, lastMonth: mover(hoy, -1) });
  // Ordenar sin mandarla vale; dejarse una que sigue en uso, no.
  const ids = lista.filter((c) => c.id !== id).map((c) => c.id);
  expect((await a.call("/categories/order", { ids: ids.reverse() })).status).toBe(200);
  expect((await a.call("/categories/order", { ids: ids.slice(1) })).status).toBe(400);
});

it("vuelve otro año sin salir en los meses de en medio, y borrar la cuenta o la categoría no deja restos", async () => {
  const { a, id, hoy, mes, nav } = await conNavidad();
  await env.DB.prepare("INSERT INTO category_breaks (category_id, from_month) VALUES (?, ?)").bind(id, mover(hoy, -11)).run();
  await a.call(`/categories/${id}/restore`, {});
  expect(nav(await mes()).budgetCents).toBe(30000);
  expect(nav(await mes(-3))).toBeUndefined();
  expect(nav(await mes(-12))).toBeTruthy();
  await a.call(`/categories/${id}/delete`, {});
  expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM category_breaks").first()).n).toBe(0);
});

it("un gasto fijo de una categoría terminada espera en Por revisar, y otra persona no puede terminarla", async () => {
  const { a, id, hoy } = await conNavidad();
  const cuando = Date.parse(mover(hoy, -1) + "-01T11:00:00Z");
  await a.call("/charges", { amountCents: 1000, merchant: "Loteria", categoryId: id, date: cuando, repeat: true });
  await env.DB.prepare("UPDATE fixed_expenses SET last_month = ?, day = 1").bind(mover(hoy, -1)).run();
  await env.DB.prepare("DELETE FROM charges WHERE ingest_key LIKE 'fijo:%'").run();
  await env.DB.prepare("INSERT INTO category_breaks (category_id, from_month) VALUES (?, ?)").bind(id, hoy).run();
  expect((await a.call("/month")).data.pendingCount).toBe(1);
  const b = await cuenta("otra@dipper.test");
  expect((await b.call(`/categories/${id}/end`, {})).status).toBe(404);
  expect((await b.call(`/categories/${id}/restore`, {})).status).toBe(404);
});

it("para un gasto del mes siguiente no sale la que termina en este, y al revés", async () => {
  const { a, id, hoy } = await conNavidad();
  await a.call(`/categories/${id}/end`, {});
  const sig = mover(hoy, 1);
  const { data } = await a.call("/charges", { amountCents: 900, categoryId: a.cat("Ocio"), date: Date.parse(sig + "-01T11:00:00Z") });
  const listas = [(await a.call("/charges/new")).data, (await a.call("/fixed")).data, (await a.call("/pending")).data, (await a.call("/charges/" + data.id)).data];
  for (const { categories } of listas) {
    const nav = categories.find((c) => c.id === id);
    expect([inMonth(nav, hoy), inMonth(nav, sig), inMonth(categories[0], sig)]).toEqual([true, false, true]);
    expect(activeIn(nav, sig)).toBe(false); // la misma regla en el servidor
  }
  await env.DB.prepare("INSERT INTO merchant_rules (user_id, merchant_key, category_id, created_at) SELECT user_id, 'jugueteria sol', ?, 0 FROM categories WHERE id = ?").bind(id, id).run();
  const propone = async (mes) => (await a.call(`/suggest?comercio=Jugueteria Sol${mes}`)).data.categoryId;
  expect([await propone(""), await propone("&mes=" + hoy), await propone("&mes=" + sig)]).toEqual([id, id, null]);
});
