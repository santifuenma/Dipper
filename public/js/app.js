// Dipper: arranque y rutas.
import { api, changed, forgetData, net } from "./api.js";
import { queued, sendQueue } from "./cola.js";
import { watchCortes } from "./cortes.js";
import { watchKeyboard } from "./teclado.js";
import { go } from "./nav.js";
import { startNav } from "./nav.js";
import { startServiceWorker, syncPush } from "./push.js";
import { renderLogin } from "./views/login.js";
import { renderRegistro } from "./views/registro.js";
import { renderAjustes } from "./views/ajustes.js";
import { renderApplePay } from "./views/applepay.js";
import { renderPorRevisar } from "./views/por-revisar.js";
import { renderTarjetaForm } from "./views/tarjeta-form.js";
import { renderCategoriaForm } from "./views/categoria-form.js";
import { renderTarjetas } from "./views/tarjetas.js";
import { renderCategorias } from "./views/categorias.js";
import { renderInicio } from "./views/inicio.js";
import { renderVerTarjeta } from "./views/ver-tarjeta.js";
import { renderVerCategoria } from "./views/ver-categoria.js";
import { forgetHistorial, renderHistorial } from "./views/historial.js";
import { renderComparar } from "./views/comparar.js";
import { renderPago } from "./views/pago.js";
import { maybeNews } from "./views/novedades.js";
import { renderOnboarding } from "./views/onboarding.js";
import { renderPresupuesto } from "./views/presupuesto.js";
import { renderNuevoGasto } from "./views/nuevo-gasto.js";
import { renderFijos } from "./views/fijos.js";
import { renderComercios } from "./views/comercios.js";
import { renderCambiarContrasena } from "./views/cambiar-contrasena.js";

export { go } from "./nav.js";

// El usuario se recuerda en el dispositivo para abrir directamente el Inicio (con lo último que se vio) mientras el
// servidor confirma la sesión. Al salir de la cuenta se borra todo.
const USER_KEY = "dipper_user";
let user = null;
export const session = {
  get user() {
    return user;
  },
  set user(u) {
    user = u;
    try {
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
      else localStorage.removeItem(USER_KEY);
    } catch {}
    if (!u) {
      forgetData();
      forgetHistorial();
    }
  },
};

// Bienvenida de las cuentas nuevas: mientras no termine (paso 8), el Inicio manda a ella.
export const inOnboarding = () => !!(user && user.onboarding && user.onboarding.step < 8);

// auth: si la pantalla exige sesión. root: no se puede volver atrás desde ella.
// tab: sección de la barra de abajo (sin parámetros).
// sheet: pantalla con ✕ que sube desde abajo (p. ej. Nuevo gasto).
const ROUTES = {
  "/entrar": { view: renderLogin, auth: false, root: true },
  "/crear-cuenta": { view: renderRegistro, auth: false },
  "/": { view: renderInicio, auth: true, root: true, tab: true, redirect: () => (inOnboarding() ? "/bienvenida" : null) },
  "/bienvenida": { view: renderOnboarding, auth: true, root: true },
  "/ver-tarjeta": { view: renderVerTarjeta, auth: true },
  "/ver-categoria": { view: renderVerCategoria, auth: true },
  "/historial": { view: renderHistorial, auth: true, tab: true },
  "/comparar": { view: renderComparar, auth: true, tab: true },
  "/pago": { view: renderPago, auth: true },
  "/conectar-apple-pay": { view: renderApplePay, auth: true },
  "/por-revisar": { view: renderPorRevisar, auth: true },
  "/tarjeta": { view: renderTarjetaForm, auth: true },
  "/categoria": { view: renderCategoriaForm, auth: true },
  "/presupuesto": { view: renderPresupuesto, auth: true, tab: true },
  "/nuevo-gasto": { view: renderNuevoGasto, auth: true, sheet: true },
  "/ajustes": { view: renderAjustes, auth: true },
  "/cambiar-contrasena": { view: renderCambiarContrasena, auth: true },
  "/categorias": { view: renderCategorias, auth: true },
  "/fijos": { view: renderFijos, auth: true },
  "/comercios": { view: renderComercios, auth: true },
  "/tarjetas": { view: renderTarjetas, auth: true },
};

async function boot() {
  // Necesario para que :active funcione en iOS (efecto al pulsar).
  document.addEventListener("touchstart", () => {}, { passive: true });
  // Filas y cifras que hacen de botón: también con teclado (Intro o espacio).
  document.addEventListener("keydown", (e) => {
    const b = e.target;
    if ((e.key !== "Enter" && e.key !== " ") || b.tagName === "BUTTON" || b.getAttribute?.("role") !== "button" || e.defaultPrevented) return;
    e.preventDefault();
    b.click();
  });
  let remembered = null;
  try {
    remembered = JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {}
  const check = api("/auth/me");

  if (remembered && remembered.id) {
    // Ya entró antes en este dispositivo: se abre al momento y se confirma la sesión por detrás.
    user = remembered;
    startNav(document.getElementById("app"), ROUTES, () => !!user);
    check
      .then((me) => {
        session.user = me.user;
        session.authMethod = me.authMethod;
        if (inOnboarding() && (location.hash.slice(1) || "/") === "/") go("/bienvenida");
        maybeNews();
      })
      .catch((err) => {
        // Sin conexión se queda como está; solo si el servidor dice que la sesión ya no vale se vuelve a Entrar.
        if (err.status === 401) {
          session.user = null;
          go("/entrar");
        }
      });
  } else {
    try {
      const me = await check;
      session.user = me.user;
      session.authMethod = me.authMethod;
    } catch {
      session.user = null;
    }
    startNav(document.getElementById("app"), ROUTES, () => !!user);
  }
  startServiceWorker(go);
  watchKeyboard();
  watchCortes();
  // Los gastos apuntados sin conexión salen al abrir la app, al volver a ella y al recuperar la red.
  const send = () => document.visibilityState === "visible" && sendQueue();
  check.then(send).catch(() => {});
  window.addEventListener("online", send);
  window.addEventListener("dipper:red", () => {
    if (net.offline) return;
    send();
    changed(); // lo que se veía eran datos guardados: se piden los de ahora
  });
  // El móvil no siempre avisa de que ha vuelto la red: mientras falte, se prueba cada 15 s con la app a la vista.
  setInterval(() => {
    if (document.visibilityState !== "visible" || !user) return;
    if (queued().some((x) => !x.error)) sendQueue();
    else if (net.offline) api("/auth/me").catch(() => {});
  }, 15000);
  document.addEventListener("visibilitychange", send);
  // Con sesión, este dispositivo vuelve a dar de alta sus avisos en el servidor (por si se perdieron).
  check.then((me) => me && me.user && syncPush()).catch(() => {});
}

boot();
