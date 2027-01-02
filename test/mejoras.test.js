// Mejoras de diciembre de 2026: conexión con Apple Pay, recuperar la cuenta, buscador, comercios, gastos fijos…
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { cutPlan } from "../src/budget.js";
import { cliente, cuenta } from "./ayuda.js";

const pago = (comercio, importe, minutos = 0, tarjeta = "Mi Visa") => ({ comercio, importe, tarjeta, fecha: new Date(Date.now() - minutos * 60000).toISOString() });

describe("conexión con Apple Pay", () => {
  it("cuenta si ha llegado algo, cuándo y qué falló", async () => {
    const a = await cuenta();
    const ver = async () => (await a.call("/applepay/status")).data;
    expect(await ver()).toMatchObject({ state: "none", lastPaymentAt: null });
    await a.ingest({ cola: "" });
    expect((await ver()).state).toBe("empty");
    await a.ingest({ comercio: "BAR", importe: "" });
    expect(await ver()).toMatchObject({ state: "error", problem: expect.stringContaining("Cantidad") });
    await a.ingest(pago("BAR", "3 €"));
    const ok = await ver();
    expect(ok).toMatchObject({ state: "ok", problem: null });
    expect(Date.now() - ok.lastPaymentAt).toBeLessThan(60000);
    await a.ingest({ cola: "" }); // el envío nocturno sin pagos no es un fallo
    expect((await ver()).state).toBe("ok");
  });

  it("cambiar el enlace deja sin valor el anterior", async () => {
    const a = await cuenta();
    const { data } = await a.call("/applepay/renew", {});
    expect(data.token).toMatch(/^dpr_/);
    expect(data.token).not.toBe(a.token);
    expect((await a.ingest(pago("BAR", "3 €"))).status).toBe(401);
    expect((await a.call("/applepay")).data.token).toBe(data.token);
  });
});

describe("recuperar la cuenta", () => {
  const nueva = "otra-clave-1";
  it("el código pone una contraseña nueva, se gasta y cierra las demás sesiones", async () => {
    const a = await cuenta();
    expect((await a.call("/auth/recovery-code", { password: "mala" })).status).toBe(401);
    const { data } = await a.call("/auth/recovery-code", { password: "contraseña1" });
    expect(data.code).toMatch(/^([2-9A-HJ-NP-Z]{4}-){3}[2-9A-HJ-NP-Z]{4}$/);
    expect((await a.call("/auth/me")).data.user.recovery).toBe(true);

    const b = cliente();
    const datos = { email: "Prueba@dipper.test", code: data.code.toLowerCase().replaceAll("-", " "), next: nueva };
    expect((await b.call("/auth/recover", { ...datos, next: "corta" })).status).toBe(400);
    expect((await b.call("/auth/recover", { ...datos, email: "otra@dipper.test" })).status).toBe(401);
    expect((await b.call("/auth/recover", datos)).status).toBe(200);
    expect((await b.call("/auth/me")).data.user).toMatchObject({ email: "prueba@dipper.test", recovery: false });
    expect((await a.call("/auth/me")).status).toBe(401);
    expect((await cliente().call("/auth/recover", datos)).status).toBe(401);
    expect((await cliente().call("/auth/login", { email: "prueba@dipper.test", password: nueva })).status).toBe(200);
  });

  it("sin código creado no se puede entrar con uno vacío, y hay límite de intentos", async () => {
    await cuenta();
    const c = cliente();
    for (let i = 0; i < 5; i++) expect((await c.call("/auth/recover", { email: "prueba@dipper.test", code: "", next: nueva })).status).toBe(401);
    expect((await c.call("/auth/recover", { email: "prueba@dipper.test", code: "", next: nueva })).status).toBe(429);
    expect((await c.call("/auth/login", { email: "prueba@dipper.test", password: "contraseña1" })).status).toBe(200);
  });

  it("la sesión se alarga al usar la app, como mucho una vez al día", async () => {
    const a = await cuenta();
    expect((await a.call("/auth/me")).setCookie).toBeNull();
    const quedan = 5 * 86400000;
    await env.DB.prepare("UPDATE sessions SET expires_at = ?").bind(Date.now() + quedan).run();
    expect((await a.call("/auth/me")).setCookie).toContain("Max-Age=2592000");
    const { e } = await env.DB.prepare("SELECT expires_at AS e FROM sessions").first();
    expect(e - Date.now()).toBeGreaterThan(29 * 86400000);
    expect((await a.call("/categories")).status).toBe(200);
  });
});

describe("movimientos", () => {
  const DIA = 86400000;
  it("las tarjetas más lo que no tiene tarjeta suman el total, y se puede filtrar por lo que falta", async () => {
    const a = await cuenta();
    const { data: k } = await a.call("/cards", { name: "Visa", last4: "1111", walletName: "Mi Visa", color: "#1B1B1F" });
    await a.ingest(pago("BAR", "10 €", 1));
    await a.call("/charges", { amountCents: 500, categoryId: a.cat("Ocio") });
    const { data } = await a.call("/month");
    expect(data).toMatchObject({ totalCents: 1500, noCardCents: 500, pendingCents: 1000, previous: null });
    expect(data.cards[0].spentCents + data.noCardCents).toBe(data.totalCents);
    const ids = async (f) => (await a.call("/month?" + f)).data.charges.map((c) => c.amountCents);
    expect(await ids("tarjeta=0")).toEqual([500]);
    expect(await ids("categoria=0")).toEqual([1000]);
    expect(await ids("tarjeta=" + k.card.id)).toEqual([1000]);
  });

  it("compara con el mes anterior hasta el mismo día", async () => {
    const { previousMonth } = await import("../src/charges.js");
    const hoy = Date.UTC(2026, 11, 10, 12);
    const rows = [
      { at: Date.UTC(2026, 10, 10, 12), cents: 100 },
      { at: Date.UTC(2026, 10, 11, 12), cents: 1000 },
      { at: Date.UTC(2026, 9, 31, 12), cents: 9 },
      { at: Date.UTC(2026, 11, 1, 12), cents: 9 },
    ];
    expect(previousMonth(rows, "2026-11", true, hoy)).toEqual({ month: "2026-11", totalCents: 100, sameDay: true, day: 10 });
    expect(previousMonth(rows, "2026-11", false, hoy).totalCents).toBe(1100);
    expect(previousMonth(rows, "2026-08", false, hoy)).toBeNull();
  });

  it("busca en todos los meses sin mirar tildes, por concepto, categoría o importe", async () => {
    const a = await cuenta();
    const nuevo = (merchant, amountCents, extra) => a.call("/charges", { merchant, amountCents, categoryId: a.cat("Ocio"), ...extra });
    await nuevo("Panadería Sol", 240, { date: Date.now() - 90 * DIA });
    await nuevo("Cine", 1250, { concept: "regalo de Marta" });
    const busca = async (q) => (await a.call("/search?q=" + encodeURIComponent(q))).data;
    expect((await busca("panaderia")).charges.map((c) => c.merchant)).toEqual(["Panadería Sol"]);
    expect((await busca("MARTA cine")).count).toBe(1);
    expect((await busca("12,5")).charges[0].merchant).toBe("Cine");
    expect(await busca("ocio")).toMatchObject({ count: 2, totalCents: 1490 });
    expect((await busca("   ")).count).toBe(0);
    const b = await cuenta("otra@dipper.test");
    expect((await b.call("/search?q=cine")).data.count).toBe(0);
  });

  it("el historial llega hasta el primer pago", async () => {
    const a = await cuenta();
    await a.ingest({ cola: Array.from({ length: 130 }, (_, i) => JSON.stringify(pago("KIOSKO", "2 €", i))).join("\n") });
    const uno = (await a.call("/history")).data;
    expect(uno.charges).toHaveLength(100);
    const dos = (await a.call("/history?antes=" + uno.next)).data;
    expect(dos.charges).toHaveLength(30);
    expect(dos.next).toBeNull();
    expect(new Set([...uno.charges, ...dos.charges].map((c) => c.id)).size).toBe(130);
  });

  it("descarga los pagos sin que un comercio pueda colar una fórmula", async () => {
    const a = await cuenta();
    await a.call("/charges", { merchant: '=1+1 "x"', amountCents: 123456, categoryId: a.cat("Ocio") });
    const { text } = await a.call("/export");
    expect(text).toContain(`"'=1+1 ""x""";"";"Ocio";"Efectivo u otros";1234,56;A mano`);
  });
});

describe("comercios recordados", () => {
  it("el mes dice cuántos de sus pagos están sin categoría", async () => {
    const a = await cuenta();
    await a.ingest(pago("BAR", "5,00 €"));
    await a.ingest(pago("CINE", "7,00 €"));
    expect((await a.call("/month")).data.noCategoryCount).toBe(2);
    const { items } = (await a.call("/pending")).data;
    await a.call(`/pending/${items[0].id}/confirm`, { categoryId: a.cat("Ocio"), remember: false });
    expect((await a.call("/month")).data.noCategoryCount).toBe(1);
    // Con un filtro puesto se sigue contando el mes entero.
    expect((await a.call("/month?categoria=" + a.cat("Ocio"))).data.noCategoryCount).toBe(1);
  });

  it("se ven, se cambian y se olvidan", async () => {
    const a = await cuenta();
    await a.ingest(pago("BAR PEPE", "3", 9));
    const [p] = (await a.call("/pending")).data.items;
    await a.call(`/pending/${p.id}/confirm`, { categoryId: a.cat("Ocio"), remember: true, name: "Pepe" });
    const ver = async () => (await a.call("/remembered")).data.merchants;
    expect(await ver()).toEqual([{ key: "BAR PEPE", categoryId: a.cat("Ocio"), payments: 1, name: "Pepe" }]);

    const b = await cuenta("otra@dipper.test");
    expect((await b.call("/remembered", { key: "BAR PEPE", categoryId: null })).status).toBe(404);
    expect((await a.call("/remembered", { key: "BAR PEPE", categoryId: b.cat("Ocio") })).status).toBe(400);

    await a.call("/remembered", { key: "BAR PEPE", categoryId: a.cat("Ropa") });
    await a.ingest(pago("BAR PEPE", "4", 5));
    expect((await a.call("/history")).data.charges.map((c) => c.categoryId)).toEqual([a.cat("Ropa"), a.cat("Ocio")]);

    await a.call("/remembered", { key: "BAR PEPE", categoryId: null });
    expect(await ver()).toEqual([]);
    await a.ingest(pago("BAR PEPE", "5", 1));
    expect((await a.call("/pending/count")).data.count).toBe(1);
  });
});

describe("gastos fijos", () => {
  it("calcula los meses que tocan, con el 31 en los meses cortos", async () => {
    const { dueDate, dueMonths } = await import("../src/fixed.js");
    expect(new Date(dueDate("2026-02", 31)).getUTCDate()).toBe(28);
    const hoy = Date.UTC(2027, 1, 10, 12);
    expect(dueMonths("2026-12", 10, hoy)).toEqual(["2027-01", "2027-02"]);
    expect(dueMonths("2026-12", 11, hoy)).toEqual(["2027-01"]);
    expect(dueMonths("2027-02", 1, hoy)).toEqual([]);
    expect(dueMonths("2020-01", 1, hoy)).toHaveLength(12);
  });

  it("da el mes listo para dibujar su calendario", async () => {
    const { calendarOf } = await import("../src/fixed.js");
    expect(calendarOf(Date.UTC(2027, 1, 10, 12))).toEqual({ month: "2027-02", days: 28, firstWeekday: 0, today: 10 }); // empieza en lunes
    expect(calendarOf(Date.UTC(2027, 7, 1, 12))).toEqual({ month: "2027-08", days: 31, firstWeekday: 6, today: 1 }); // en domingo
    expect(calendarOf(Date.UTC(2026, 11, 31, 23, 30))).toMatchObject({ month: "2027-01", today: 1 }); // en Madrid ya es enero

    const a = await cuenta();
    await a.call("/charges", { amountCents: 3000, merchant: "Seguro", categoryId: a.cat("Ocio"), repeat: true });
    await env.DB.prepare("UPDATE fixed_expenses SET day = 31").run();
    const { items, calendar } = (await a.call("/fixed")).data;
    expect(items[0]).toMatchObject({ day: 31, monthDay: calendar.days });
  });

  it("se apunta solo una vez, no vuelve si se borra y se puede cambiar", async () => {
    const a = await cuenta();
    const { data: nuevo } = await a.call("/charges", { amountCents: 70000, merchant: "Alquiler", categoryId: a.cat("Ocio"), repeat: true });
    const ver = async () => (await a.call("/fixed")).data;
    const { items, totalCents } = await ver();
    expect(totalCents).toBe(70000);
    expect(items[0]).toMatchObject({ name: "Alquiler", amountCents: 70000 });
    expect(items[0].nextAt).toBeGreaterThan(Date.now());
    const mes = async () => (await a.call("/month")).data.charges;
    expect(await mes()).toHaveLength(1);

    // Como si el último apuntado fuera de hace dos meses y ya hubiera pasado el día 1: toca el mes pasado y este.
    await env.DB.prepare("UPDATE fixed_expenses SET day = 1, last_month = ?").bind(new Date(Date.now() - 75 * 86400000).toISOString().slice(0, 7)).run();
    await a.call(`/charges/${nuevo.id}/delete`, {});
    await Promise.all([a.call("/month"), a.call("/month")]);
    const este = await mes();
    expect(este).toHaveLength(1);
    expect(este[0]).toMatchObject({ merchant: "Alquiler", fixed: 1, status: "done" });
    await a.call(`/charges/${este[0].id}/delete`, {});
    expect(await mes()).toHaveLength(0);

    const b = await cuenta("otra@dipper.test");
    const id = items[0].id;
    const cambio = { amountCents: 72000, day: 5, categoryId: a.cat("Ropa"), merchant: "Piso" };
    expect((await b.call(`/fixed/${id}/delete`, {})).status).toBe(404);
    expect((await b.call(`/fixed/${id}`, { ...cambio, categoryId: b.cat("Ropa") })).status).toBe(404);
    expect((await a.call(`/fixed/${id}`, { ...cambio, day: 32 })).status).toBe(400);
    expect((await a.call(`/fixed/${id}`, cambio)).status).toBe(200);
    await a.call(`/categories/${a.cat("Ropa")}/delete`, {});
    expect((await ver()).items[0]).toMatchObject({ name: "Piso", day: 5, categoryId: null });
    expect((await a.call("/auth/delete-account", { password: "contraseña1" })).status).toBe(200);
  });
});

describe("nuevo gasto y avisos de presupuesto", () => {
  it("admite devoluciones y propone la última tarjeta y la categoría del comercio", async () => {
    const a = await cuenta();
    const { data: k } = await a.call("/cards", { name: "Visa", last4: "1111", color: "#1B1B1F" });
    expect((await a.call("/charges/new")).data.cardId).toBe(k.card.id);
    expect((await a.call("/charges", { amountCents: -1500, merchant: "Kiosko Paco", categoryId: a.cat("Ropa") })).status).toBe(201);
    expect((await a.call("/month")).data.totalCents).toBe(-1500);
    const { data } = await a.call("/charges/new");
    expect(data.cardId).toBeNull();
    expect(data.merchants).toEqual([{ name: "Kiosko Paco", categoryId: a.cat("Ropa") }]);
    const sugiere = async (n) => (await a.call("/suggest?comercio=" + encodeURIComponent(n))).data.categoryId;
    expect(await sugiere("kiosko paco")).toBe(a.cat("Ropa"));
    expect(await sugiere("Mercadona")).toBe(a.cat("Súper"));
    expect(await sugiere("12")).toBeNull();
    expect(await sugiere("Nadie")).toBeNull();
  });

  it("Deshacer borra lo recién apuntado y, si era de cada mes, también el gasto fijo; borrar un pago no", async () => {
    const a = await cuenta();
    const apunta = async (merchant) => (await a.call("/charges", { amountCents: 1000, merchant, categoryId: a.cat("Ocio"), repeat: true })).data.id;
    const fijos = async () => (await a.call("/fixed")).data.items.map((f) => f.name);
    await a.call(`/charges/${await apunta("Gimnasio")}/delete`, { undo: true });
    expect([await fijos(), (await a.call("/month")).data.totalCents]).toEqual([[], 0]);
    await a.call(`/charges/${await apunta("Piscina")}/delete`, {});
    expect([await fijos(), (await a.call("/month")).data.totalCents]).toEqual([["Piscina"], 0]);
  });

  it("avisa cuando una categoría se acerca al tope o lo pasa", async () => {
    const a = await cuenta(); // Ocio: 150 €
    await a.ingest(pago("CINESA", "100 €", 3));
    const [p] = (await a.call("/pending")).data.items;
    await a.call(`/pending/${p.id}/confirm`, { categoryId: a.cat("Ocio"), remember: true });
    const ocio = async () => (await a.call("/month")).data.categories.find((c) => c.name === "Ocio").state;
    const nota = async () => (await a.call("/push/ultimo")).data.item.note;
    expect([await ocio(), await nota()]).toEqual(["ok", null]);
    await a.ingest(pago("CINESA", "30 €", 2));
    expect([await ocio(), await nota()]).toEqual(["near", "Quedan 20 € en Ocio."]);
    await a.ingest(pago("CINESA", "40 €", 1));
    expect([await ocio(), await nota()]).toEqual(["over", "Te has pasado 20 € en Ocio."]);
  });
});

describe("cada mes, su presupuesto", () => {
  it("con only cambia solo ese mes; los siguientes y los anteriores se quedan igual", async () => {
    const a = await cuenta();
    const hoy = (await a.call("/month")).data.month;
    const mes = (n) => {
      const [y, m] = hoy.split("-").map(Number);
      return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
    };
    const ver = async (n) => {
      const { data } = await a.call("/month?month=" + mes(n));
      return [data.monthlyBudgetCents, data.categories.find((c) => c.name === "Ocio").budgetCents];
    };
    const guardar = (n, total, ocio, only = true) => a.call("/budget", { month: mes(n), only, monthlyBudgetCents: total, categories: [{ id: a.cat("Ocio"), budgetCents: ocio }] });
    await guardar(0, 90000, 1000);
    expect([await ver(-1), await ver(0), await ver(1), await ver(5)]).toEqual([[150000, 15000], [90000, 1000], [150000, 15000], [150000, 15000]]);
    await guardar(1, 80000, 2000);
    await guardar(0, 70000, 3000); // volver a tocar uno no pisa el siguiente
    await guardar(-2, 60000, 4000);
    expect([await ver(-2), await ver(-1), await ver(0), await ver(1), await ver(2)]).toEqual([[60000, 4000], [150000, 15000], [70000, 3000], [80000, 2000], [150000, 15000]]);
    await guardar(1, 50000, 5000, false); // "también los siguientes"
    expect([await ver(0), await ver(1), await ver(4)]).toEqual([[70000, 3000], [50000, 5000], [50000, 5000]]);
  });
});

describe("recorte cuando te pasas", () => {
  const cat = (id, budget, spent) => ({ id, budgetCents: budget * 100, spentCents: spent * 100 });

  it("primero lo que no estaba asignado y luego las demás, según lo que les queda", () => {
    expect(cutPlan([cat(1, 100, 90), cat(2, 100, 0)], 20000)).toBeNull();
    expect(cutPlan([cat(1, 100, 130), cat(2, 100, 0)], 25000)).toMatchObject({ overCents: 3000, spareCents: 3000, cutCents: 0, cuts: [] });
    expect(cutPlan([cat(1, 100, 150), cat(2, 100, 0), cat(3, 100, 50), cat(4, 50, 50)], 36000)).toMatchObject({
      overCents: 5000, spareCents: 1000, cutCents: 4000, uncoveredCents: 0,
      cuts: [{ categoryId: 2, cents: 2700 }, { categoryId: 3, cents: 1300 }],
    });
  });

  it("nunca quita más de lo que queda, y dice lo que falta", () => {
    const p = cutPlan([cat(1, 100, 200), cat(2, 50, 20), cat(3, 40, 30), cat(4, 0, 5)], 19000);
    expect(p).toMatchObject({ overCents: 10000, outsideCents: 500, cutCents: 4000, uncoveredCents: 6500, cuts: [{ categoryId: 2, cents: 3000 }, { categoryId: 3, cents: 1000 }] });
  });

  it("lo que no tiene categoría o presupuesto también cuenta, y cuadra con lo que falta del total", () => {
    expect(cutPlan([cat(1, 0, 80)], 0)).toBeNull(); // sin presupuesto del mes no hay nada que recortar
    expect(cutPlan([cat(1, 100, 50), cat(2, 0, 30)], 20000, 2000)).toBeNull(); // cabe en lo que no estaba asignado
    expect(cutPlan([cat(1, 100, 50), cat(2, 0, 80)], 15000)).toMatchObject({ over: [], outsideCents: 8000, spareCents: 5000, cutCents: 3000, uncoveredCents: 0 });
    // Gastado 100 + 60 + 50 = 210 de 200: por mucho que se recorte, ya se pasa 10.
    expect(cutPlan([cat(1, 80, 100), cat(2, 90, 60)], 20000, 5000)).toMatchObject({ cutCents: 3000, uncoveredCents: 1000 });
  });

  it("lo devuelto cubre a las demás: solo dice que no queda dinero cuando es verdad", () => {
    expect(cutPlan([cat(1, 50, 70), cat(2, 50, 0)], 10000, -2000)).toMatchObject({ spareCents: 2000, cutCents: 0, uncoveredCents: 0 }); // sin categoría todavía
    expect(cutPlan([cat(1, 50, 70), cat(2, 50, 0), cat(3, 0, -30)], 10000)).toMatchObject({ cutCents: 0, uncoveredCents: 0 }); // en una sin presupuesto
    expect(cutPlan([cat(1, 50, 110), cat(2, 50, -20)], 10000)).toMatchObject({ cutCents: 6000, uncoveredCents: 0 }); // quedan 10 €
    // Con cualquier mezcla, lo que falta es justo lo que el mes se ha pasado (en euros enteros).
    let seed = 7;
    const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 3000; i++) {
      const cats = Array.from({ length: 1 + r(5) }, (_, j) => ({ id: j + 1, budgetCents: r(4) * r(9000), spentCents: r(40000) - 12000 }));
      const pending = r(20000) - 10000;
      const monthly = cats.reduce((a, c) => a + c.budgetCents, 0) + r(10000) + 1;
      const left = monthly - pending - cats.reduce((a, c) => a + c.spentCents, 0);
      const plan = cutPlan(cats, monthly, pending);
      expect(plan ? plan.uncoveredCents : 0).toBe(left < 0 ? Math.ceil(-left / 100) * 100 : 0);
    }
  });

  it("sale en el mes en marcha y en el aviso, y una devolución lo deshace", async () => {
    const a = await cuenta(); // 1.500 € en total, 1.400 € asignados; Ocio: 150 €
    await a.ingest(pago("CINESA", "100 €", 2));
    const [p] = (await a.call("/pending")).data.items;
    await a.call(`/pending/${p.id}/confirm`, { categoryId: a.cat("Ocio"), remember: true });
    await a.ingest(pago("CINESA", "275 €", 1));
    const mesDe = async () => (await a.call("/month")).data;
    let m = await mesDe();
    expect(m.plan).toMatchObject({ overCents: 22500, spareCents: 10000, cutCents: 12500 });
    expect(m.categories.reduce((s, c) => s + c.cutCents, 0)).toBe(12500);
    for (const c of m.categories) expect(c.limitCents).toBe(c.budgetCents - c.cutCents);
    expect((await a.call("/push/ultimo")).data.item.note).toBe("Te has pasado 225 € en Ocio. Gasta 125 € menos en lo demás.");
    await a.call("/charges", { amountCents: -30000, merchant: "Cinesa", categoryId: a.cat("Ocio") });
    m = await mesDe();
    expect(m.plan).toBeNull();
    expect(m.categories.every((c) => c.cutCents === 0)).toBe(true);
  });
});

it("comparar meses: desde el primero con pagos, cada uno con su presupuesto y frente al anterior", async () => {
  const a = await cuenta();
  const hoy = (await a.call("/month")).data.month;
  const [y, m] = hoy.split("-").map(Number);
  const dia1 = (n) => Date.UTC(y, m - 1 + n, 1, 12);
  await a.call("/charges", { amountCents: 5000, merchant: "Uno", categoryId: a.cat("Ocio"), date: dia1(-1) });
  await a.call("/charges", { amountCents: 2000, merchant: "Dos", categoryId: a.cat("Ropa"), date: dia1(-2) });
  await a.call("/budget", { month: new Date(dia1(-1)).toISOString().slice(0, 7), only: true, monthlyBudgetCents: 90000, categories: [] });
  const { data } = await a.call("/compare");
  expect(data.months).toHaveLength(3);
  expect(data.averageCents).toBe(3500); // de los dos meses cerrados con pagos
  const [dos, uno, ahora] = data.months.slice(-3);
  expect(ahora).toMatchObject({ month: hoy, totalCents: 0, budgetCents: 150000, previous: { totalCents: 5000, sameDay: true, day: expect.any(Number) } });
  expect(data.today).toBeGreaterThan(0);
  expect(uno).toMatchObject({ totalCents: 5000, budgetCents: 90000, previous: { totalCents: 2000, sameDay: false } });
  expect(uno.categories).toEqual([{ id: a.cat("Ocio"), cents: 5000, beforeCents: 0 }, { id: a.cat("Ropa"), cents: 0, beforeCents: 2000 }]);
  expect(dos.previous).toBeNull();
});

it("comparar meses: sin pagos, solo el de ahora", async () => {
  const { data } = await (await cuenta()).call("/compare");
  expect(data.months).toHaveLength(1);
  expect(data).toMatchObject({ averageCents: null, months: [{ totalCents: 0, previous: null, categories: [] }] });
});
