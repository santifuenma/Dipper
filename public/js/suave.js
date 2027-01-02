// Cuando algo cambia dentro de una pantalla que ya se está viendo, nada salta: lo que estaba se desliza a su sitio nuevo, lo que
// aparece entra fundiéndose, lo que se va se desvanece y lo que cambia de contenido se funde con lo anterior.
//   smooth(root, parts, change)  root: lo que contiene las piezas (o la pantalla que se desplaza); change: pinta lo nuevo, de una vez.
// Una pieza con [data-sigue] no se funde al cambiar por dentro: se ocupa ella (barras, cifras que cuentan).
// El padre de cada pieza tiene que tener position, para colocar encima la copia de lo que se va.
const EASE = "cubic-bezier(.2,.9,.3,1)";
const MOVE = 420;
const OUT = 130; // lo viejo se va primero, para que no se lean dos textos a la vez
const IN = 240;
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Algo que aparece de nuevas: sube un poco mientras se funde.
export const appear = (el, y = 12) => still() || el.animate([{ opacity: 0, translate: `0 ${y}px` }, { opacity: 1, translate: "0 0" }], { duration: MOVE, easing: EASE });

// Cambio de mes: todo entra desde ese lado. side: 1 (siguiente) o -1.
export function enterFrom(side, parts) {
  if (still()) return;
  for (const [i, p] of parts.entries())
    p.animate([{ opacity: 0, translate: `${side * 48}px 0` }, { opacity: 1, translate: "0 0" }], { duration: MOVE, delay: i * 40, easing: EASE, fill: "backwards" });
}

export function smooth(root, parts, change) {
  if (!root.isConnected || still()) return void change();
  const look = () => {
    const origin = root.getBoundingClientRect();
    return new Map(
      parts.map((el) => {
        const r = el.getBoundingClientRect();
        const p = el.parentNode.getBoundingClientRect();
        // Respecto a su padre, que también puede moverse; a las primeras se les suma lo que se haya movido la pantalla.
        return [el, { seen: r.height > 0, x: r.left - p.left, y: r.top - p.top + (el.parentNode === root ? origin.top : 0), width: r.width, height: r.height }];
      })
    );
  };
  const before = look();
  const old = new Map(parts.filter((el) => before.get(el).seen).map((el) => [el, { copy: el.cloneNode(true), text: el.innerHTML }]));
  for (const el of parts) for (const a of el.moving || []) a.cancel();
  change();
  const after = look();
  const room = new Map(parts.map((el) => [el.parentNode, el.parentNode.scrollHeight]));
  for (const el of parts) {
    const a = before.get(el);
    const b = after.get(el);
    const swapped = a.seen && (!b.seen || (!("sigue" in el.dataset) && old.get(el).text !== el.innerHTML));
    const dx = a.seen && b.seen ? a.x - b.x : 0;
    const dy = a.seen && b.seen ? a.y - b.y : 0;
    if (swapped) ghost(root, el, old.get(el).copy, a, b.seen ? b : null, room.get(el.parentNode));
    if (!b.seen) continue;
    if (!a.seen) el.moving = [appear(el)];
    else {
      el.moving = [];
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) el.moving.push(el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: MOVE, easing: EASE }));
      if (swapped) el.moving.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: IN, delay: OUT - 30, easing: "ease-out", fill: "backwards" }));
    }
  }
}

// La copia de lo que había, encima y sin ocupar sitio, hasta que se desvanece. Va al final: quien busque la pieza encuentra antes la de verdad.
function ghost(root, el, copy, a, b, room) {
  const parent = el.parentNode;
  const top = a.y - (parent === root ? parent.getBoundingClientRect().top : 0) + parent.scrollTop;
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.dataset.copia = "";
  Object.assign(copy.style, { position: "absolute", zIndex: 0, margin: 0, boxSizing: "border-box", left: a.x + "px", top: top + "px", right: "auto", bottom: "auto", width: a.width + "px", height: Math.max(0, Math.min(a.height, room - top)) + "px", overflow: "hidden", pointerEvents: "none" });
  parent.append(copy);
  const gone = () => copy.remove();
  copy.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: `0 ${b ? b.y - a.y : 0}px` }], { duration: OUT, easing: "ease-out", fill: "forwards" }).finished.then(gone, gone);
}
