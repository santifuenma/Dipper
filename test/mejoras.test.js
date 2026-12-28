// Mejoras de diciembre de 2026: conexión con Apple Pay, recuperar la cuenta, buscador, comercios, gastos fijos…
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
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
    expect(previousMonth(rows, "2026-11", true, hoy)).toEqual({ month: "2026-11", totalCents: 100, sameDay: true });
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
