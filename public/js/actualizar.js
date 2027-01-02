// Dipper se pone al día sola. Al abrirla y al volver a ella se busca versión nueva; si la hay, "Actualizando Dipper…" tapa la
// pantalla mientras el service worker la descarga y la app se vuelve a abrir ya con ella, con la misma sesión.
//   · Escribiendo algo, no se tapa: una franja ofrece Actualizar y, si no se toca, se hace al terminar.
//   · Si falla o tarda demasiado: Volver a intentar o Seguir sin actualizar. Nadie se queda fuera.
//   · Al abrirla y al volver a ella se mira que esta página sea de la versión descargada: si llegó en segundo plano (p. ej. con un
//     aviso) o el iPhone ha abierto la vieja, se vuelve a abrir.
//   · Sin conexión no se nota nada.
// Solo para la web: la app nativa se actualiza desde el App Store.
import { dots } from "./components.js";
import { html } from "./dom.js";
import { appVersion } from "./push.js";

const SLOW = 30000; // más que esto es que algo va mal
const AGAIN = 5000; // si falla, se reintenta solo hasta SLOW: puede ser que se esté publicando en ese momento
const SEEN = 900; // lo mínimo que se ve la pantalla, para que se pueda leer
const LAST = "dipper_actualizada";
const TRIES = "dipper_intentos"; // { version, n }: para no volver a abrirla sin fin si no hay manera
// La versión de esta página, por la dirección de sus archivos (ver sw.template.js). null: recién bajada de la red, sin service worker.
const MINE = (import.meta.url.match(/\/v\/([0-9a-f]+)\//) || [])[1] || null;
// Pantallas en las que solo se mira. En las demás se espera: puede haber algo a medias.
const LOOKING = ["/", "/historial", "/comparar", "/presupuesto", "/ajustes", "/entrar", "/ver-tarjeta", "/ver-categoria", "/tarjetas", "/categorias", "/fijos", "/comercios"];

function busyNow() {
  if (!LOOKING.includes((location.hash.slice(1) || "/").split("?")[0])) return true;
  if (document.querySelector(".sheet-bg, .deshacer:not(.version), .guardado, .olas, [data-discard]:not([hidden])")) return true;
  return [...document.querySelectorAll("#app input:not([type=checkbox]):not([type=radio]), #app textarea")].some((i) => i.value);
}

// Justo después de actualizar no se repite: mientras se publica, unos servidores dan ya la nueva y otros aún la vieja.
const justDone = () => {
  try {
    return Date.now() - Number(sessionStorage.getItem(LAST) || 0) < 60000;
  } catch {
    return false;
  }
};

export function watchUpdates(reg) {
  let state = null; // null | "bajando" | "lista"
  let skipped = false; // "Seguir sin actualizar": hasta que se vuelva a abrir
  let cover = null;
  let strip = null;
  let offered = false;
  let slow = null;
  let since = 0;

  const check = () => reg.update().catch(() => {}); // sin conexión: la próxima vez

  function follow(worker) {
    if (!worker || justDone()) return;
    if (state !== "bajando") {
      state = "bajando";
      clearTimeout(slow);
      slow = setTimeout(fail, SLOW);
    }
    worker.addEventListener("statechange", () => {
      if (worker.state !== "redundant" || state !== "bajando") return;
      if (navigator.onLine) setTimeout(() => state === "bajando" && check(), AGAIN);
      else fail();
    });
    look();
  }

  function ready() {
    if (justDone()) return void window.addEventListener("hashchange", reload, { once: true });
    clearTimeout(slow);
    state = "lista";
    look();
  }

  // ¿Es esta página de la versión que tiene el service worker?
  async function verify() {
    if (!MINE || state) return;
    const version = await appVersion();
    if (!version || version === MINE || state) return;
    try {
      const was = JSON.parse(sessionStorage.getItem(TRIES) || "{}");
      const n = was.version === version ? was.n : 0;
      if (n >= 2) return;
      sessionStorage.setItem(TRIES, JSON.stringify({ version, n: n + 1 }));
    } catch {
      return;
    }
    state = "lista";
    look();
  }

  function fail() {
    clearTimeout(slow);
    if (state !== "bajando") return;
    state = null;
    if (cover) draw(true);
  }

  // Decide qué toca ahora. Se repite cada poco mientras haya algo pendiente: al cerrar una hoja o guardar ya se puede.
  let timer = null;
  function look() {
    clearTimeout(timer);
    if (!state || skipped) return;
    if (!cover && !busyNow()) draw(false);
    if (state === "lista") {
      if (cover) return void setTimeout(reload, Math.max(0, SEEN - (Date.now() - since)));
      offer();
    }
    timer = setTimeout(look, 700);
  }

  function reload() {
    try {
      sessionStorage.setItem(LAST, Date.now());
    } catch {}
    // Con otra dirección, para que no valga nada de lo que hubiera en memoria. Se conserva la pantalla; al abrir se limpia (push.js).
    history.replaceState(history.state, "", `/?v=${Date.now().toString(36)}${location.hash}`);
    location.reload();
  }

  function draw(failed) {
    if (strip) strip.remove();
    if (!cover) {
      since = Date.now();
      cover = html(`<div class="actualizar" role="alertdialog" aria-modal="true" aria-labelledby="actualizar-titulo"></div>`);
      document.body.append(cover);
      document.getElementById("app").inert = true;
    }
    cover.innerHTML = `
      <div>
        <span aria-hidden="true">${dots(40, { ring: "var(--bg)" })}</span>
        <h1 id="actualizar-titulo">${failed ? "No se ha podido actualizar" : "Actualizando Dipper…"}</h1>
        <p>${failed ? "Mira si tienes conexión y vuelve a intentarlo." : "Tarda unos segundos."}</p>
      </div>
      ${failed ? `<button type="button" data-again class="btn btn-lima">Volver a intentar</button><button type="button" data-skip class="btn btn-white">Seguir sin actualizar</button>` : ""}`;
    if (!failed) return;
    cover.querySelector("[data-again]").addEventListener("click", retry);
    cover.querySelector("[data-skip]").addEventListener("click", () => {
      skipped = true;
      uncover();
    });
  }

  function uncover() {
    cover.remove();
    cover = null;
    document.getElementById("app").inert = false;
  }

  async function retry() {
    state = "bajando";
    draw(false);
    slow = setTimeout(fail, SLOW);
    try {
      await reg.update();
    } catch {
      return fail();
    }
    if (state === "bajando" && !reg.installing && !reg.waiting) uncover(); // ya no hay nada que bajar
  }

  // Escribiendo algo: se ofrece una vez, sin tapar.
  function offer() {
    if (offered) return;
    offered = true;
    strip = html(`<div class="deshacer version" role="status"><span style="flex:1;min-width:0">Hay una versión nueva</span><button type="button">Actualizar</button></div>`);
    strip.querySelector("button").addEventListener("click", () => {
      draw(false);
      look();
    });
    document.body.append(strip);
    setTimeout(() => strip.remove(), 8000);
  }

  navigator.serviceWorker.addEventListener("controllerchange", ready);
  reg.addEventListener("updatefound", () => follow(reg.installing));
  if (reg.installing) follow(reg.installing);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    skipped = false;
    check();
    look();
    verify();
  });
  check();
  verify();
}
