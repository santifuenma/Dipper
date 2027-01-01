// Captura la app de iPhone en un simulador ya arrancado, con las mismas cuentas que la web. Solo en un Mac.
// Uso: node scripts/comparar/ios.mjs <carpeta> <ruta de Dipper.app>
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ACCOUNTS } from "./cuentas.mjs";
import { MODES, SCREENS } from "./pantallas.mjs";

const [out, app] = process.argv.slice(2);
const ID = "com.santifuenma.dipper";
mkdirSync(out, { recursive: true });
const sim = (...args) => execFileSync("xcrun", ["simctl", ...args], { stdio: ["ignore", "ignore", "inherit"], timeout: 60000 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

sim("install", "booted", app);
sim("status_bar", "booted", "override", "--time", "9:41", "--batteryState", "charged", "--batteryLevel", "100", "--cellularBars", "4", "--wifiBars", "3");
let first = true;
for (const a of ACCOUNTS) {
  for (const mode of MODES) {
    for (const s of SCREENS.filter((x) => x.account === a.id)) {
      // `-dipper_aspecto` llega a la app como si se hubiera elegido en Ajustes.
      sim("launch", "--terminate-running-process", "booted", ID, "-devEmail", a.email, "-devPassword", a.password, "-dipper_aspecto", mode, ...s.ios);
      await wait(first ? 12000 : 5000);
      first = false;
      sim("io", "booted", "screenshot", join(out, `${s.id}-${mode}-ios.png`));
    }
  }
}
