// Cliente con su propia cookie y cuentas listas para probar la API.
import { SELF } from "cloudflare:test";
import { expect } from "vitest";

const BASE = "https://dipper.test";

export function cliente() {
  let cookie = "";
  async function call(path, body, method) {
    const res = await SELF.fetch(BASE + "/api" + path, {
      method: method || (body === undefined ? "GET" : "POST"),
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data, text, setCookie: set };
  }
  return { call };
}

// Cuenta nueva con sesión, su enlace de ingesta y sus categorías por nombre.
export async function cuenta(email = "prueba@dipper.test") {
  const c = cliente();
  const reg = await c.call("/auth/register", { name: "Prueba", email, password: "contraseña1" });
  expect(reg.status).toBe(201);
  const { data: link } = await c.call("/applepay");
  const { data: cats } = await c.call("/categories");
  const cat = (nombre) => cats.categories.find((x) => x.name === nombre).id;
  const ingest = (body) =>
    SELF.fetch(BASE + "/api/ingest/" + link.token, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(
      async (r) => ({ status: r.status, data: await r.json() })
    );
  return { ...c, token: link.token, cat, ingest };
}
