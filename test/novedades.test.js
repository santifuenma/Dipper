// "Novedades de Dipper": una vez a cada persona que ya tenía cuenta.
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { NEWS } from "../src/news.js";
import { cuenta } from "./ayuda.js";

it("salen una vez a quien ya tenía cuenta y nunca a las cuentas nuevas", async () => {
  const a = await cuenta();
  const nuevas = async () => (await a.call("/auth/me")).data.user.news;
  expect(await nuevas()).toBe(false);
  await env.DB.prepare("UPDATE users SET news_seen = 0").run(); // como quedan las de antes con la migración
  expect(await nuevas()).toBe(true);
  const { data } = await a.call("/news");
  expect(data).toEqual(NEWS);
  for (const seen of [0, NEWS.id + 1, "1", undefined]) expect((await a.call("/news", { seen })).status).toBe(400);
  expect(await nuevas()).toBe(true);
  expect((await a.call("/news", { seen: data.id })).status).toBe(200);
  expect(await nuevas()).toBe(false);
});
