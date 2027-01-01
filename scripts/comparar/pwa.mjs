// Captura la web con WebKit (el motor del iPhone) y las medidas de la app instalada en un iPhone 17.
// Uso: node scripts/comparar/pwa.mjs <carpeta>, con el servidor local y los datos de datos.mjs. Necesita `playwright`.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { webkit } from "playwright";
import { ACCOUNTS } from "./cuentas.mjs";
import { MODES, PHONE, SCREENS } from "./pantallas.mjs";

const out = process.argv[2] || "capturas";
mkdirSync(out, { recursive: true });
const BASE = "http://localhost:8787";

const browser = await webkit.launch();
let failed = 0;
async function account(a) {
  for (const mode of MODES) {
    const ctx = await browser.newContext({
      viewport: { width: PHONE.width, height: PHONE.height - PHONE.top }, deviceScaleFactor: PHONE.scale, isMobile: true, hasTouch: true,
      locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block",
    });
    await ctx.addInitScript((m) => localStorage.setItem("dipper_aspecto", m), mode);
    // En un navegador de escritorio no hay zona segura: se pone la del iPhone.
    await ctx.route(/\.(css|js)$/, async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replaceAll("env(safe-area-inset-bottom)", `${PHONE.bottom}px`).replaceAll("env(safe-area-inset-top)", "0px");
      await route.fulfill({ response: res, body });
    });
    const login = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: a.email, password: a.password } });
    if (!login.ok()) throw new Error(`No entra ${a.email}: ${login.status()}`);
    for (const s of SCREENS.filter((x) => x.account === a.id)) {
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/#${s.pwa}`);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1500);
        if (s.tap) await page.locator(s.tap).first().click();
        for (const k of s.type || "") await page.locator(`.cuentas button[aria-label="${{ "×": "Por", "÷": "Entre", "−": "Menos", "+": "Más", ",": "Coma decimal" }[k] || k}"]`).click();
        if (s.tapFrame) {
          // Para la animación en ese milisegundo.
          await page.evaluate(async ([sel, ms]) => {
            document.querySelector(sel).click();
            while (!document.querySelector(".tab[href='#/historial'][aria-current]")) await new Promise(requestAnimationFrame);
            for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; }
          }, s.tapFrame);
        }
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(out, `${s.id}-${mode}-pwa.png`) });
      } catch (err) {
        failed++;
        console.error(`${s.id} ${mode}: ${err.message}`);
      }
      await page.close();
    }
    await ctx.close();
  }
}
await Promise.all(ACCOUNTS.map(account));
await browser.close();
if (failed) process.exit(1);
