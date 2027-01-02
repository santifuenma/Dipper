// Navegación con transiciones estilo iPhone y gesto de volver desde el borde izquierdo.
//   forward: la pantalla nueva entra desde la derecha
//   back:    la actual sale hacia la derecha
//   up/down: pantallas "sheet" (con ✕) suben y bajan desde abajo
//   tab:     entre las cuatro secciones de la barra de abajo: la burbuja se desliza y el contenido entra desde ese lado
//   wave:    al abrir una categoría, olas de su color llenan la pantalla y se retiran por arriba; al volver, bajan
//   fade:    al entrar o salir de la cuenta
// Solo se animan transform y opacity: los mueve la GPU, a los hercios de la pantalla. La pantalla de debajo se
// oscurece con una capa negra encima (.shade), no con un filtro, que obligaría a repintarla entera en cada fotograma.

import { waves } from "./olas.js";

const EASE = "cubic-bezier(.32,.72,0,1)";
const DURATION = 420;
const PARALLAX = -30; // % que se desplaza la pantalla de debajo
const DIM = 0.08; // cuánto se oscurece la pantalla de debajo
const EDGE = 24; // px desde el borde izquierdo donde empieza el gesto

let root, routes, isLoggedIn;
let stack = [];
let current = null; // { path, el }
const scrolls = new Map(); // ruta → por dónde iba la lista, para volver al mismo sitio
let tapped = null; // { path, color, icon }: el recuadro de color que se acaba de tocar
const waved = new Map(); // ruta → su color e icono, para volver con la misma ola
let adopted = null; // pantalla ya colocada por el gesto de volver

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const pathNow = () => location.hash.slice(1) || "/";

export function go(path) {
  if (pathNow() !== path) location.hash = path;
}

// Vuelve a la pantalla anterior (con animación de volver) o a `fallback` si no hay.
export function back(fallback = "/") {
  go(stack.length > 1 ? stack[stack.length - 2] : fallback);
}

// "/tarjeta?id=3" -> { route, params }
function resolve(full) {
  const [base, qs] = full.split("?");
  const route = routes[base];
  // Una sección abierta con filtro (p. ej. los pagos de una tarjeta) es un detalle: entra desde la derecha y se vuelve.
  return { route, params: new URLSearchParams(qs || ""), tab: !!route && !!route.tab && !qs };
}

// Lo que se desplaza en una pantalla: su cuerpo, si lo tiene (Historial, Comparar y Ajustes), o ella entera.
export const scroller = (el) => el.querySelector(":scope > .cuerpo") || el;

// Al volver, la lista sigue por donde iba. Los datos pueden tardar un poco: se reintenta hasta que haya alto.
function restoreScroll(el, path) {
  const y = scrolls.get(path);
  if (!y) return;
  const box = scroller(el);
  let tries = 60;
  const stop = () => (tries = 0);
  el.addEventListener("touchstart", stop, { passive: true, once: true });
  const step = () => {
    box.scrollTop = y;
    if (tries-- > 0 && box.scrollTop < y - 1) requestAnimationFrame(step);
  };
  step();
}

export function startNav(rootEl, routeTable, loggedIn) {
  root = rootEl;
  routes = routeTable;
  isLoggedIn = loggedIn;
  window.addEventListener("hashchange", onRoute);
  // Cualquier enlace con data-back vuelve a la pantalla anterior; su href es el destino si no hay anterior.
  root.addEventListener("click", (e) => {
    const a = e.target.closest("[data-back]");
    if (!a) return;
    e.preventDefault();
    back((a.getAttribute("href") || "#/").slice(1));
  });
  // Un enlace con data-ola="#color" abre su pantalla con olas de ese color.
  root.addEventListener("click", (e) => {
    const a = e.target.closest("[data-ola]");
    tapped = a && !e.defaultPrevented ? { path: a.getAttribute("href").slice(1), color: a.dataset.ola, icon: a.dataset.olaIcon } : null;
  });
  setupSwipeBack();
  onRoute();
}

function redirect(path) {
  location.replace("#" + path);
  if (pathNow() === path) onRoute();
}

function onRoute() {
  const path = pathNow();
  const { route, params, tab } = resolve(path);
  const logged = isLoggedIn();
  if (!route) return redirect(logged ? "/" : "/entrar");
  if (route.auth && !logged) return redirect("/entrar");
  if (!route.auth && logged) return redirect("/");
  // Una pantalla puede mandar a otra (el Inicio manda a la bienvenida mientras no esté terminada).
  if (route.redirect) {
    const to = route.redirect();
    if (to) return redirect(to);
  }
  if (current && current.path === path) return;

  if (adopted && adopted.path === path) {
    stack.pop();
    current.el.remove();
    current = adopted;
    adopted = null;
    return;
  }

  let mode;
  const prev = current && resolve(current.path).route;
  if (!current) {
    mode = "none";
    stack = [path];
  } else if (prev.auth !== route.auth) {
    mode = "fade";
    stack = [path];
  } else if (tab && resolve(current.path).tab) {
    mode = "tab";
    stack = [path];
  } else if (stack[stack.length - 2] === path) {
    mode = prev.sheet ? "down" : "back";
    stack.pop();
  } else if (tab) {
    mode = prev.sheet ? "down" : "back"; // a una sección se vuelve; no se apila sobre lo que había
    stack = [path];
  } else {
    mode = route.sheet ? "up" : "forward";
    stack.push(path);
  }

  let wave = null;
  if (mode === "forward") {
    if (tapped && tapped.path === path) waved.set(path, (wave = tapped));
    else waved.delete(path);
  } else if (mode === "back") wave = waved.get(current.path) || null;
  tapped = null;

  const el = route.view(params);
  const old = current && current.el;
  if (mode === "forward" || mode === "up") scrolls.set(current.path, scroller(old).scrollTop);
  current = { path, el };
  if (wave && !reduced()) waveTransition(old, el, wave, mode === "back");
  else transition(old, el, mode);
  if (mode === "back" || mode === "down") restoreScroll(el, path);
}

function addShade(under, opacity) {
  const s = document.createElement("div");
  s.className = "shade";
  s.style.zIndex = 2;
  s.style.opacity = opacity;
  under.after(s);
  return s;
}

function settle(el) {
  for (const a of el.getAnimations()) a.cancel();
  el.style.zIndex = "";
  el.style.transform = "";
}

// Si había otra transición a medias, se termina de golpe.
function finishOthers(oldEl) {
  for (const child of [...root.children]) {
    if (child !== oldEl) child.remove();
  }
  if (!oldEl) return;
  oldEl.style.visibility = "";
  for (const a of oldEl.getAnimations()) a.finish();
}

// La pantalla nueva espera escondida (ya con su tamaño, cargando) y se cambia cuando las olas lo tapan todo.
function waveTransition(oldEl, newEl, { color, icon }, down) {
  finishOthers(oldEl);
  newEl.style.visibility = "hidden";
  root.appendChild(newEl);
  waves(root, { color, icon, down }, () => {
    newEl.style.visibility = "";
    oldEl.remove();
    // Lo de dentro sube un poco detrás de la ola.
    for (const [i, part] of [...newEl.children].entries()) {
      if (part.matches(".tabs, .sheet-bg")) continue;
      part.animate([{ translate: `0 ${down ? -28 : 36}px` }, { translate: "0 0" }], { duration: 520, delay: i * 40, easing: "cubic-bezier(.2,1.1,.4,1)", fill: "backwards" });
    }
  });
}

// La burbuja sale de donde estaba: su borde de delante corre primero, el de atrás lo alcanza y se asienta con rebote. Los iconos
// pasan a su sitio nuevo, el nombre asoma y el contenido entra desde el lado de la sección. Si se toca otra a medio camino, sigue desde ahí.
function slideTabs(oldEl, newEl) {
  const parts = (el) => {
    const tabs = [...el.querySelectorAll(".tab")];
    return { at: tabs.findIndex((t) => t.matches("[aria-current]")), icons: tabs.map((t) => t.querySelector("svg")), light: el.querySelector(".tab-luz") };
  };
  const from = parts(oldEl);
  const to = parts(newEl);
  const dir = Math.sign(to.at - from.at);
  const a = from.light.getBoundingClientRect();
  const b = to.light.getBoundingClientRect();
  // Un fotograma de la burbuja a partir de sus dos bordes (con el origen a la izquierda).
  const shape = (left, right, tall = 1) => ({ transform: `translateX(${left - b.left}px) scale(${(right - left) / b.width}, ${tall})` });
  const lag = (p, q) => p + (q - p) * 0.35;
  const middle = dir > 0 ? shape(lag(a.left, b.left), b.right, 0.86) : shape(b.left, lag(a.right, b.right), 0.86);
  to.light.animate(
    [shape(a.left, a.right), { ...middle, offset: 0.38 }, { ...shape(b.left + 3 * dir, b.right + 3 * dir, 1.04), offset: 0.74 }, { transform: "none" }],
    { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" }
  );
  const spots = [from, to].map((p) => p.icons.map((s) => s.getBoundingClientRect().left));
  to.icons.forEach((icon, i) => {
    icon.animate([{ translate: `${spots[0][i] - spots[1][i]}px 0` }, { translate: "0 0" }], { duration: 420, easing: "cubic-bezier(.3,1.2,.4,1)" });
  });
  to.icons[to.at].animate([{ transform: "rotate(-14deg) scale(.8)" }, { transform: "rotate(8deg) scale(1.15)", offset: 0.6 }, { transform: "none" }], { duration: 460, delay: 80, easing: "ease-out", fill: "backwards" });
  newEl.querySelector(".tab[aria-current] > span").animate([{ opacity: 0, translate: "-10px 0" }, { opacity: 1, translate: "0 0" }], { duration: 260, delay: 240, easing: "ease-out", fill: "backwards" });
  [...newEl.children].filter((p) => !p.matches(".tabs")).flatMap((p) => (p.matches(".cuerpo") ? [...p.children] : p)).forEach((part, i) =>
    part.animate([{ opacity: 0, translate: `${dir * 36}px 0` }, { opacity: 1, translate: "0 0" }], { duration: 380, delay: Math.min(i, 5) * 35, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" })
  );
}

function transition(oldEl, newEl, mode) {
  finishOthers(oldEl);

  root.appendChild(newEl);
  if (!oldEl) return;
  if (mode === "tab" && !reduced()) slideTabs(oldEl, newEl);
  if (mode === "none" || mode === "tab" || reduced()) {
    oldEl.remove();
    return;
  }

  const opts = { duration: DURATION, easing: EASE, fill: "both" };
  const under = { transform: `translateX(${PARALLAX}%)` };
  const flat = { transform: "translateX(0)" };
  let top, bottom, topFrames, bottomFrames;

  switch (mode) {
    case "forward":
      top = newEl; bottom = oldEl;
      topFrames = [{ transform: "translateX(100%)" }, { transform: "translateX(0)" }];
      bottomFrames = [flat, under];
      break;
    case "back":
      top = oldEl; bottom = newEl;
      topFrames = [{ transform: "translateX(0)" }, { transform: "translateX(100%)" }];
      bottomFrames = [under, flat];
      break;
    case "up":
      top = newEl; bottom = oldEl;
      topFrames = [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }];
      bottomFrames = [{ transform: "scale(1)" }, { transform: "scale(.94)" }];
      break;
    case "down":
      top = oldEl; bottom = newEl;
      topFrames = [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }];
      bottomFrames = [{ transform: "scale(.94)" }, { transform: "scale(1)" }];
      break;
    default: // fade
      top = newEl; bottom = oldEl;
      topFrames = [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "translateY(0)" }];
      bottomFrames = [{ opacity: 1 }, { opacity: 0 }];
  }

  top.style.zIndex = 3;
  bottom.style.zIndex = 1;
  top.style.boxShadow = mode === "fade" ? "" : "0 0 40px rgba(27,27,31,.12)";
  const a = top.animate(topFrames, opts);
  const b = bottom.animate(bottomFrames, opts);
  let shade = null;
  if (mode !== "fade") {
    const darken = mode === "forward" || mode === "up";
    shade = addShade(bottom, 0);
    shade.animate([{ opacity: darken ? 0 : DIM }, { opacity: darken ? DIM : 0 }], opts);
  }
  Promise.all([a.finished, b.finished])
    .then(() => {
      if (shade) shade.remove();
      oldEl.remove();
      newEl.style.boxShadow = "";
      settle(newEl);
    })
    .catch(() => {});
}

function setupSwipeBack() {
  let g = null;

  root.addEventListener("touchstart", (e) => {
    if (!current || e.touches.length !== 1 || root.querySelector(".shade, .olas")) return; // con una transición a medias, no
    const { route } = resolve(current.path);
    if (route.root || route.sheet || resolve(current.path).tab || stack.length < 2) return;
    const t = e.touches[0];
    if (t.clientX > EDGE) return;
    g = { x0: t.clientX, y0: t.clientY, started: false, under: null, lastX: t.clientX, lastT: e.timeStamp, v: 0 };
  }, { passive: true });

  root.addEventListener("touchmove", (e) => {
    if (!g) return;
    const t = e.touches[0];
    const dx = t.clientX - g.x0;
    const dy = t.clientY - g.y0;
    if (!g.started) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; }
      if (dx < 8) return;
      g.started = true;
      const prevPath = stack[stack.length - 2];
      g.prevPath = prevPath;
      const prev = resolve(prevPath);
      g.under = prev.route.view(prev.params);
      g.under.style.zIndex = 1;
      current.el.style.zIndex = 3;
      current.el.style.boxShadow = "0 0 40px rgba(27,27,31,.12)";
      root.insertBefore(g.under, current.el);
      restoreScroll(g.under, prevPath);
      g.shade = addShade(g.under, DIM);
    }
    e.preventDefault();
    const dt = Math.max(1, e.timeStamp - g.lastT);
    g.v = (t.clientX - g.lastX) / dt;
    g.lastX = t.clientX;
    g.lastT = e.timeStamp;
    const p = Math.max(0, Math.min(1, dx / root.clientWidth));
    current.el.style.transform = `translateX(${p * 100}%)`;
    g.under.style.transform = `translateX(${PARALLAX * (1 - p)}%)`;
    g.shade.style.opacity = DIM * (1 - p);
  }, { passive: false });

  const end = () => {
    if (!g) return;
    const gesture = g;
    g = null;
    if (!gesture.started) return;
    const el = current.el;
    const under = gesture.under;
    const p = (gesture.lastX - gesture.x0) / root.clientWidth;
    const complete = p > 0.35 || gesture.v > 0.5;
    // Al soltar sigue a la velocidad del dedo: un gesto rápido termina antes.
    const left = (complete ? 1 - p : p) * root.clientWidth;
    const speed = complete ? gesture.v : -gesture.v;
    const opts = { duration: speed > 0.1 ? Math.max(160, Math.min(320, (left / speed) * 2)) : 300, easing: EASE, fill: "forwards" };

    const a = el.animate(
      [{ transform: el.style.transform }, { transform: complete ? "translateX(100%)" : "translateX(0)" }],
      opts
    );
    under.animate(
      [
        { transform: under.style.transform },
        { transform: complete ? "translateX(0)" : `translateX(${PARALLAX}%)` },
      ],
      opts
    );
    gesture.shade.animate([{ opacity: gesture.shade.style.opacity }, { opacity: complete ? 0 : DIM }], opts);
    a.finished.then(() => {
      gesture.shade.remove();
      if (complete) {
        settle(under);
        adopted = { path: gesture.prevPath, el: under };
        location.hash = gesture.prevPath;
      } else {
        under.remove();
        settle(el);
        el.style.boxShadow = "";
      }
    });
  };
  root.addEventListener("touchend", end);
  root.addEventListener("touchcancel", end);
}
