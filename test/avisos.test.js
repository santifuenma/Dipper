// Avisos que salen solos: parón de Apple Pay y resumen de la semana.
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { runNotices, weekText, weekTotals } from "../src/notices.js";
import { quietDays } from "../src/payments.js";
import { dateKey } from "../src/util.js";
import { cuenta } from "./ayuda.js";

const DIA = 86400000;
const at = (dia, hora = "12:00") => Date.parse(`${dia}T${hora}:00Z`);

describe("cuántos días sin pagos son demasiados", () => {
  const hace = (...dias) => dias.map((d) => at("2026-06-30") - d * DIA);
  const ver = (...dias) => quietDays(hace(...dias), at("2026-06-30"));
  it("depende de la costumbre de cada uno, entre 4 y 14 días", () => {
    expect(ver(8, 7, 6, 5, 4)).toBe(4); // paga a diario
    expect(ver(7, 6, 5, 4, 3)).toBe(0);
    expect(ver(31, 26, 21, 16, 11, 6)).toBe(0); // paga cada cinco días: seis no son raros
    expect(ver(32, 27, 22, 17, 12, 7)).toBe(7);
    expect(ver(80, 50, 40, 30, 14)).toBe(14);
  });
  it("sin costumbre todavía, no dice nada", () => {
    expect(ver()).toBe(0);
    expect(ver(40, 30, 20, 10)).toBe(0);
    expect(quietDays(Array.from({ length: 9 }, (_, i) => at("2026-06-01") + i), at("2026-06-30"))).toBe(0); // todos el mismo día
  });
});

describe("la semana", () => {
  const r = (dia, cents, fixed = 0, hora) => ({ at: at(dia, hora), cents, fixed });
  it("va de lunes a domingo, en hora de Madrid, y deja fuera los gastos fijos", () => {
    const rows = [r("2026-06-22", 1000, 0, "10:00"), r("2026-06-28", 2000, 0, "21:30"), r("2026-06-28", 5000, 0, "22:30"), r("2026-06-21", 4000), r("2026-06-14", 900), r("2026-06-24", 70000, 1)];
    expect(weekTotals(rows, "2026-06-29")).toEqual({ start: "2026-06-22", cents: 3000, beforeCents: 4000, anyBefore: true, fixed: true });
    expect(weekTotals(rows, "2026-07-02").start).toBe("2026-06-22"); // cualquier día cuenta la última completa
  });
  it("lo cuenta con palabras", () => {
    const mes = dateKey(Date.now()).slice(0, 4) + "-06";
    const w = { cents: 18000, beforeCents: 22000, anyBefore: true, fixed: false };
    expect(weekText(w, 31000, mes)).toEqual({ title: "Tu semana: 180 €", body: "40 € menos que la anterior. Te quedan 310 € en junio.", path: "/" });
    expect(weekText({ ...w, fixed: true, beforeCents: 18000 }, -1000, mes).body).toBe("Igual que la anterior, sin contar los gastos fijos. En junio te has pasado 10 €.");
    expect(weekText({ ...w, anyBefore: false }, 0, mes).body).toBe("Ya no te queda presupuesto en junio.");
  });
});

describe("la tarea de cada mañana", () => {
  let a, id;
  // El próximo lunes a las 10 en Madrid, y un pago de Apple Pay de hace n días.
  const lunes = (() => {
    let t = Date.now() + DIA;
    while (new Date(dateKey(t)).getUTCDay() !== 1) t += DIA;
    for (const h of ["08", "09"]) if (new Date(at(dateKey(t), h + ":00")).toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit" }) === "10") return at(dateKey(t), h + ":00");
  })();
  const pago = (dias, source = "applepay") =>
    env.DB.prepare(
      "INSERT INTO charges (user_id, amount_cents, merchant_raw, merchant_key, merchant_name, status, source, occurred_at, created_at) VALUES (?, 1000, 'BAR', 'bar', 'Bar', 'pending', ?, ?, ?)"
    ).bind(id, source, lunes - dias * DIA, lunes - dias * DIA).run();
  const avisos = async () => (await env.DB.prepare("SELECT kind, title, body FROM notices ORDER BY rowid").all()).results;
  beforeEach(async () => {
    a = await cuenta();
    id = (await env.DB.prepare("SELECT id FROM users").first()).id;
    await a.call("/push/subscribe", { endpoint: "https://web.push.apple.com/abc", keys: {} });
  });

  it("avisa una vez de cada parón, y eso va antes que el resumen", async () => {
    for (const d of [12, 11, 10, 9, 8, 7]) await pago(d);
    await runNotices(env, lunes - 60 * 60000); // la otra llamada del día no hace nada
    expect(await avisos()).toEqual([]);
    await runNotices(env, lunes);
    expect(await avisos()).toEqual([expect.objectContaining({ kind: "parado", title: "Hace 7 días que no llega ningún pago" })]);
    expect((await a.call("/push/ultimo")).data).toMatchObject({ item: null, notice: { kind: "parado", path: "/conectar-apple-pay" } });
    await runNotices(env, lunes + DIA);
    expect(await avisos()).toHaveLength(1);
  });

  it("los lunes manda el resumen, una vez, salvo a quien lo ha quitado", async () => {
    for (const d of [6, 5, 4, 3, 2, 1]) await pago(d);
    await runNotices(env, lunes - DIA);
    expect(await avisos()).toEqual([]); // el domingo, no
    expect((await a.call("/push/weekly", { on: false })).data.weekly).toBe(false);
    await runNotices(env, lunes);
    expect(await avisos()).toEqual([]);
    await a.call("/push/weekly", { on: true });
    await runNotices(env, lunes);
    await runNotices(env, lunes);
    expect(await avisos()).toEqual([{ kind: "semana", title: "Tu semana: 60 €", body: expect.stringContaining("Te quedan") }]);
  });

  it("sin gastos, sin avisos activados o recién empezando, calla", async () => {
    await runNotices(env, lunes);
    expect(await avisos()).toEqual([]);
    await pago(2);
    await a.call("/push/unsubscribe", { endpoint: "https://web.push.apple.com/abc" });
    await runNotices(env, lunes);
    expect(await avisos()).toEqual([]);
  });

  it("avisa si el atajo falla, pero no si el pago entró sin importe", async () => {
    await a.ingest({ comercio: "BAR", importe: "" }); // entra en Por revisar y ya tuvo su aviso
    await runNotices(env, lunes - DIA);
    expect(await avisos()).toEqual([]);
    await env.DB.prepare("DELETE FROM charges").run();
    await runNotices(env, lunes - DIA);
    expect(await avisos()).toEqual([expect.objectContaining({ kind: "fallo" })]);
  });

  it("un pago que llega después del aviso manda sobre él, y la cuenta se borra entera", async () => {
    for (const d of [12, 11, 10, 9, 8, 7]) await pago(d);
    await runNotices(env, lunes);
    await env.DB.prepare("UPDATE notices SET created_at = created_at - 1000").run();
    await a.ingest({ comercio: "BAR", importe: "3 €", tarjeta: "Visa", fecha: new Date().toISOString() });
    expect((await a.call("/push/ultimo")).data.notice).toBeUndefined();
    expect((await a.call("/auth/delete-account", { password: "contraseña1" })).status).toBe(200);
    expect(await avisos()).toEqual([]);
  });
});
