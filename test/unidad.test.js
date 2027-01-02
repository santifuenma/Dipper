// Funciones puras del servidor: importes, colas de Atajos y comercios.
import { describe, expect, it } from "vitest";
import { cleanMerchantName, parseAmount, parseObjects } from "../src/payments.js";
import { merchantInfo, normalize } from "../src/merchants.js";
import { daysLeftInMonth, monthSummary } from "../src/charges.js";
import { compareParts, conclusion, eurosInt, leftShown } from "../public/js/format.js";
import { calcCents, pressKey, sumShown } from "../public/js/cuentas.js";

describe("parseAmount", () => {
  it.each([
    ["12,50 €", 12.5],
    ["€12.50", 12.5],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["-3", -3],
    ["20,00- €", -20],
    ["20,00 €-", -20],
    ["(1.234,50 €)", -1234.5],
    ["12,50 kr.", 12.5],
    [7.2, 7.2],
  ])("%s → %s", (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected);
  });

  it("sin cifras no es un número", () => {
    expect(parseAmount("")).toBeNaN();
    expect(parseAmount(undefined)).toBeNaN();
  });
});

describe("parseObjects", () => {
  it("lee un objeto, una lista y varios objetos seguidos", () => {
    expect(parseObjects('{"importe":"1"}')).toEqual([{ importe: "1" }]);
    expect(parseObjects('[{"a":1},{"a":2}]')).toHaveLength(2);
    expect(parseObjects('{"a":1}\n{"a":2}{"a":3}')).toHaveLength(3);
  });

  it("no se confunde con llaves dentro de un texto", () => {
    expect(parseObjects('{"comercio":"BAR {EL} SITIO"}{"a":2}')).toEqual([{ comercio: "BAR {EL} SITIO" }, { a: 2 }]);
  });

  it("una cola vacía o rota no da pagos", () => {
    expect(parseObjects("")).toEqual([]);
    expect(parseObjects(" ")).toEqual([]);
    expect(parseObjects("{roto")).toEqual([]);
  });
});

describe("comercios", () => {
  it("normaliza: sin acentos, mayúsculas, & y sin palabras con cifras", () => {
    expect(normalize("Panadería L'Horno 0042")).toBe("PANADERIA L HORNO");
    expect(normalize("H&M Valencia")).toBe("H AND M VALENCIA");
  });

  it("agrupa las cadenas conocidas en una clave y les da su categoría", () => {
    expect(merchantInfo("MERCADONA VALENCIA 1234")).toEqual({ key: "MERCADONA", name: "Mercadona", slug: "sup" });
    expect(merchantInfo("CONSUM SDAD COOP")).toMatchObject({ key: "CONSUM", slug: "sup" });
  });

  it("un comercio desconocido usa su nombre normalizado", () => {
    expect(merchantInfo("BAR PACO SL")).toEqual({ key: "BAR PACO SL", name: "Bar Paco SL", slug: null });
    expect(merchantInfo("1234")).toEqual({ key: "DESCONOCIDO", name: "Desconocido", slug: null });
  });

  it("el nombre propio se limpia y tiene un máximo de 60 caracteres", () => {
    expect(cleanMerchantName("  Consum   Mislata ")).toBe("Consum Mislata");
    expect(cleanMerchantName("")).toBeNull();
    expect(cleanMerchantName("x".repeat(61))).toBeNull();
    expect(cleanMerchantName(42)).toBeNull();
  });
});

describe("resumen del mes", () => {
  const now = Date.UTC(2026, 9, 19, 12); // 19 de octubre: quedan 12 días
  const base = {
    month: "2026-10",
    current: "2026-10",
    now,
    monthlyBudgetCents: 100000,
    cards: [{ id: 1, name: "Visa" }, { id: 2, name: "Amex" }],
    categories: [
      { id: 10, name: "Súper", budgetCents: 30000 },
      { id: 11, name: "Ocio", budgetCents: 5000 },
      { id: 12, name: "Ropa", budgetCents: 0 },
    ],
    charges: [
      { amountCents: 12000, cardId: 1, categoryId: 10 },
      { amountCents: 3000, cardId: 2, categoryId: 10 },
      { amountCents: 6000, cardId: 1, categoryId: 11 },
      { amountCents: 1000, cardId: null, categoryId: null },
    ],
  };

  it("total, lo que queda y los días que faltan", () => {
    const s = monthSummary(base);
    expect(s).toMatchObject({ totalCents: 22000, leftCents: 78000, daysLeft: 12 });
    expect(daysLeftInMonth(now)).toBe(12);
    expect(daysLeftInMonth(Date.UTC(2026, 9, 31, 12))).toBe(0);
  });

  it("gasto y porcentaje por tarjeta, con su reparto por categoría", () => {
    const [visa, amex] = monthSummary(base).cards;
    expect(visa).toMatchObject({ spentCents: 18000, percentOfTotal: 82 });
    expect(visa.byCategory).toEqual([{ categoryId: 10, spentCents: 12000 }, { categoryId: 11, spentCents: 6000 }]);
    expect(amex).toMatchObject({ spentCents: 3000, percentOfTotal: 14 });
  });

  it("por categoría: lo que queda, lo que toca al día y su reparto por tarjeta", () => {
    const [sup, ocio, ropa] = monthSummary(base).categories;
    expect(sup).toMatchObject({ spentCents: 15000, leftCents: 15000, perDayCents: 1250 });
    expect(sup.byCard).toEqual([{ cardId: 1, spentCents: 12000 }, { cardId: 2, spentCents: 3000 }]);
    expect(ocio).toMatchObject({ spentCents: 6000, leftCents: -1000, perDayCents: null }); // pasada
    expect(ropa.perDayCents).toBeNull(); // sin presupuesto
  });

  it("una devolución resta en el total, su tarjeta y su categoría, y los porcentajes no pasan de 100", () => {
    const con = (extra) => monthSummary({ ...base, charges: [...base.charges, extra] });
    const s = con({ amountCents: -4000, cardId: 2, categoryId: 11 });
    expect(s).toMatchObject({ totalCents: 18000, leftCents: 82000 });
    expect(s.cards.map((k) => [k.spentCents, k.percentOfTotal])).toEqual([[18000, 95], [-1000, 0]]);
    expect(s.categories[1]).toMatchObject({ spentCents: 2000, leftCents: 3000, state: "ok" });
    expect(s.categories[1].byCard).toEqual([{ cardId: 1, spentCents: 6000 }, { cardId: 2, spentCents: -4000 }]);
    expect(con({ amountCents: -4000, cardId: null, categoryId: null })).toMatchObject({ totalCents: 18000, noCardCents: -3000, pendingCents: -3000 });
  });

  it("gastado y lo que queda cuadran también con más devuelto que gastado", () => {
    expect([eurosInt(-1250), eurosInt(leftShown(10000, -1250))]).toEqual(["−13", "113"]);
  });

  it("en un mes pasado no hay días ni importe por día", () => {
    const s = monthSummary({ ...base, current: "2026-11" });
    expect(s.daysLeft).toBe(0);
    expect(s.categories[0].perDayCents).toBeNull();
  });
});

describe("avisos push (VAPID)", () => {
  it("la cabecera lleva un JWT ES256 que se verifica con la clave pública", async () => {
    const { vapidHeader } = await import("../src/push.js");
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const pub = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
    const env = { VAPID_PUBLIC: pub, VAPID_PRIVATE: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }) };
    const h = await vapidHeader(env, "https://web.push.apple.com/abc", "https://dipper.test", 1_700_000_000_000);
    const [, jwt, k] = h.match(/^vapid t=(\S+), k=(\S+)$/);
    expect(k).toBe(pub);
    const [head, body, sig] = jwt.split(".");
    expect(JSON.parse(atob(body))).toMatchObject({ aud: "https://web.push.apple.com", sub: "https://dipper.test", exp: 1_700_043_200 });
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      Buffer.from(sig, "base64url"),
      new TextEncoder().encode(`${head}.${body}`)
    );
    expect(ok).toBe(true);
  });
});

describe("ingesta: formatos que antes perdían el pago", () => {
  it("un comercio con salto de línea sin escapar no rompe el envío", () => {
    const objs = parseObjects('{"importe":"3,5","comercio":"CAFE\nBAR","tarjeta":"Visa"}');
    expect(objs).toHaveLength(1);
    expect(objs[0].comercio).toBe("CAFE\nBAR");
  });
  it("el menos tipográfico es una devolución", () => {
    expect(parseAmount("−3,20 €")).toBe(-3.2);
  });
});

describe("cuentas al escribir el importe", () => {
  const escribe = (t) => [...t].reduce((v, k) => pressKey(v, k), "");
  it("calcula en céntimos, primero × y ÷", () => {
    for (const [t, c] of [["27×25÷30", 2250], ["12,50+8", 2050], ["10÷3", 333], ["2+3×4", 1400], ["0,1+0,2", 30], ["1,15×3", 345], ["1,01÷2", 51], ["60÷", 6000], ["5÷0", 0], ["5−8", -300], ["", 0], ["12,", 1200], ["8−3−2", 300]])
      expect([t, calcCents(t)]).toEqual([t, c]);
  });
  it("el teclado no deja escribir cuentas rotas", () => {
    expect(escribe("+5")).toBe("5"); // no empieza por un signo
    expect(escribe("5+×2")).toBe("5×2"); // el último signo manda
    expect(escribe("5,+2")).toBe("5+2");
    expect(escribe("1,234+1,2,3")).toBe("1,23+1,23");
    expect(escribe("007")).toBe("7");
    expect(escribe("12345678+,5")).toBe("123456+0,5");
    expect(pressKey("12+", "del")).toBe("12");
    expect(escribe("1+".repeat(40)).length).toBeLessThan(30);
    expect(sumShown("1234,5×2−")).toBe("1.234,5 × 2 −");
  });
});

it("Historial: con qué compara, y nada hasta el día 7", () => {
  const con = (totalCents, previous) => compareParts({ totalCents, previous });
  const nov = (day, totalCents = 84200) => ({ month: "2026-11", totalCents, sameDay: day !== null, day });
  expect(con(61240, nov(12))).toEqual({ more: false, amount: "230 € menos", than: "que en noviembre a día 12" });
  expect(con(93700, nov(null))).toEqual({ more: true, amount: "95 € más", than: "que en noviembre" });
  expect(con(84200, nov(7)).amount).toBe("Lo mismo");
  expect(con(61240, nov(6))).toBeNull();
  expect(con(61240, { month: "2026-11", totalCents: 1, sameDay: true })).toBeNull(); // guardado de antes, sin día
  expect(con(61240, null)).toBeNull();
});

it("Comparar: la conclusión dice cuánto y por qué", () => {
  const cat = (name, diff) => ({ name, diff, text: diff ? `${Math.abs(diff)} € ${diff > 0 ? "más" : "menos"}` : "" });
  const fin = (diff, ...cats) => conclusion({ amount: diff ? cat("", diff).text : "Lo mismo", than: "que en noviembre" }, diff, cats);
  expect(fin(356, cat("Súper", 52), cat("Ocio", 220))).toMatchObject({ title: "356 € más que en noviembre", text: "Sobre todo por Ocio: 220\u00a0€\u00a0más." });
  expect(fin(-110, cat("Súper", -40), cat("Ocio", -50), cat("Casa", -20)).text).toBe("Lo que más baja es Ocio: 50\u00a0€\u00a0menos.");
  expect(fin(10, cat("Ocio", -90), cat("Súper", 60), cat("Casa", 40)).text).toBe("Lo que más sube es Súper: 60\u00a0€\u00a0más."); // en la dirección del total, pero otras lo compensan
  expect(fin(0, cat("Ocio", -30), cat("Súper", 30))).toMatchObject({ title: "Lo mismo que en noviembre", text: "Lo que más cambia es Ocio: 30\u00a0€\u00a0menos." });
  expect(fin(0, cat("Casa", 0))).toMatchObject({ text: "Todas las categorías están igual.", main: null });
  expect(conclusion({ amount: "82 € menos", than: "que en diciembre a día 12" }, -82, []).title).toBe("82 € menos que en diciembre\u00a0a\u00a0día\u00a012");
});
