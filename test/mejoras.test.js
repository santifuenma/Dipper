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
