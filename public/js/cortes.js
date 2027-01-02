// Donde una lista se corta, se desvanece en vez de cortarse en seco, y solo por el lado en el que queda algo por ver.
// Vale para toda la app sin tocar cada pantalla: toda zona con scroll propio (.noscroll, [data-scroll]) lleva una máscara.
// Hacia los lados solo en la gráfica de Comparar: lo demás se sale por el borde de la pantalla, que no es un corte.
const LARGO = 28; // px del degradado

// Cuánto se desvanece por cada lado: crece según se aleja del tope, así no aparece de golpe.
const sides = (at, rest) => [Math.round(Math.max(0, Math.min(LARGO, at))), Math.round(Math.max(0, Math.min(LARGO, rest)))];

function mask(el, dir, a, b) {
  const was = el.dataset.corte || "";
  const now = a || b ? `${dir} ${a} ${b}` : "";
  if (was === now) return;
  el.dataset.corte = now;
  const value = now ? `linear-gradient(${dir}, transparent, #000 ${a}px, #000 calc(100% - ${b}px), transparent)` : "";
  el.style.webkitMaskImage = value;
  el.style.maskImage = value;
}

function measure(el) {
  const rest = el.scrollHeight - el.clientHeight;
  const [a, b] = rest > 1 && getComputedStyle(el).overflowY !== "visible" ? sides(el.scrollTop, rest - el.scrollTop) : [0, 0];
  if (el.matches(".grafica *")) {
    const side = el.scrollWidth - el.clientWidth;
    return mask(el, "to right", ...(side > 1 ? sides(el.scrollLeft, side - el.scrollLeft) : [0, 0]));
  }
  mask(el, "to bottom", a, b);
}

let asked = false;
// Vuelve a mirar todas las zonas a la vista. Hace falta llamarla si algo cambia de alto sin añadir ni quitar piezas.
export function cortes() {
  if (asked) return;
  asked = true;
  requestAnimationFrame(() => {
    asked = false;
    document.querySelectorAll("#app .noscroll, #app [data-scroll]").forEach(measure);
  });
}

export function watchCortes() {
  const app = document.getElementById("app");
  // scroll no sube por el árbol: se escucha al bajar.
  app.addEventListener("scroll", (e) => e.target instanceof Element && e.target.matches(".noscroll, [data-scroll]") && measure(e.target), { capture: true, passive: true });
  new MutationObserver(cortes).observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("resize", cortes);
  cortes();
}
