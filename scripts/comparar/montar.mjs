// Junta las capturas: una imagen por pantalla, con la web a la izquierda y el iPhone a la derecha, en claro y en oscuro.
// Uso: node scripts/comparar/montar.mjs <carpeta>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { webkit } from "playwright";
import { MODES, PHONE, SCREENS } from "./pantallas.mjs";

const dir = process.argv[2] || "capturas";
const W = PHONE.width;
const phone = (s, mode, kind) => {
  const file = join(dir, `${s.id}-${mode}-${kind}.png`);
  const img = existsSync(file) ? `<img src="data:image/png;base64,${readFileSync(file).toString("base64")}" style="width:${W}px;display:block">` : "<p>Falta esta captura</p>";
  return `<figure><figcaption>${kind === "pwa" ? "Web" : "iPhone"} · ${mode}</figcaption><div style="width:${W}px;height:${PHONE.height}px;background:${mode === "oscuro" ? "#17161C" : "#F1EDF9"}">${kind === "pwa" ? `<div style="height:${PHONE.top}px"></div>` : ""}${img}</div></figure>`;
};
const css = "body{margin:0;padding:20px;background:#8a8a92;font:700 15px system-ui;color:#fff}main{display:flex;gap:16px}figure{margin:0}figcaption{margin:0 0 8px}h1{font-size:20px;margin:0 0 14px}";

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: W * 4 + 88, height: 980 } });
let all = "";
for (const s of SCREENS) {
  const body = `<h1>${s.title}</h1><main>${MODES.map((m) => phone(s, m, "pwa") + phone(s, m, "ios")).join("")}</main>`;
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await page.screenshot({ path: join(dir, `comparar-${s.id}.png`), fullPage: true });
  all += `<section style="margin-bottom:40px">${body}</section>`;
}
writeFileSync(join(dir, "comparar.html"), `<!doctype html><html lang="es"><meta charset="utf-8"><title>Web y iPhone</title><style>${css}</style>${all}</html>`);
await browser.close();
