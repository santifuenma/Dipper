// Una pantalla ocupa todo el alto. Si otra pieza usa como clase suya el nombre de una pantalla, sus medidas la aplastan.
import { expect, it } from "vitest";
const css = Object.values(import.meta.glob("../public/style.css", { query: "?raw", import: "default", eager: true }))[0];

const views = import.meta.glob("../public/js/views/*.js", { query: "?raw", import: "default", eager: true });

it("ninguna pieza da medidas a una pantalla entera", () => {
  const names = new Set(Object.values(views).flatMap((v) => [...v.matchAll(/class="screen ([^"]+)"/g)].flatMap((m) => m[1].split(" "))));
  expect(names).toContain("reparto");
  expect(css.length).toBeGreaterThan(10000);
  const bad = [...css.matchAll(/^\s*\.([\w-]+) \{([^}]*)\}/gm)].filter((m) => names.has(m[1]) && /(^|[;\s])(max-)?(height|width):/.test(m[2])).map((m) => m[1]);
  expect(bad).toEqual([]);
});
