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
