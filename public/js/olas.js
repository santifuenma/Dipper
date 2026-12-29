// Olas de color a pantalla completa: tres capas con el borde ondulado suben hasta taparlo todo, asoma el icono y se retiran
// por el otro lado. Solo se mueven con transform. En Swift: tres formas con el mismo borde y un offset animado.
import { categoryIcon } from "./icons.js";

const IN = 400; // lo que tarda en subir cada capa
const OUT = 460; // y en retirarse
const GAP = 55; // lo que se lleva una capa a la siguiente

// box: dónde se pintan. down: bajan en vez de subir (al volver). covered se llama cuando no se ve nada de lo de detrás.
export function waves(box, { color, icon, down = false }, covered) {
  const bg = document.createElement("div");
  bg.className = "olas tinte";
  bg.setAttribute("aria-hidden", "true");
  bg.style.setProperty("--color", color);
  bg.innerHTML = `<div></div><div></div><div></div>${icon ? `<span>${categoryIcon(icon, 84, 1.8)}</span>` : ""}`;
  box.append(bg);
  const layers = [...bg.children].slice(0, 3);
  const before = down ? "-112%" : "112%";
  const after = down ? "112%" : "-112%";
  const ins = layers.map((l, i) =>
    l.animate([{ transform: `translateY(${before})` }, { transform: "translateY(0)" }], { duration: IN, delay: i * GAP, easing: "cubic-bezier(.45,.05,.2,1)", fill: "both" })
  );
  const mark = bg.querySelector("span");
  if (mark)
    mark.animate([{ transform: "scale(.2) rotate(-30deg)", opacity: 0 }, { transform: "scale(1.12) rotate(6deg)", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }], { duration: 380, delay: IN * 0.55, easing: "ease-out", fill: "both" });
  ins[2].finished
    .then(() => {
      if (!bg.isConnected) return; // otra transición la ha cortado
      covered();
      // La de delante se va primero y deja ver las otras dos por detrás.
      const outs = layers.map((l, i) =>
        l.animate([{ transform: "translateY(0)" }, { transform: `translateY(${after})` }], { duration: OUT, delay: 70 + (2 - i) * GAP, easing: "cubic-bezier(.6,0,.35,1)", fill: "forwards" })
      );
      if (mark) mark.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${down ? 90 : -90}px) scale(.7)`, opacity: 0 }], { duration: 260, delay: 60, easing: "ease-in", fill: "forwards" });
      return outs[0].finished.then(() => bg.remove());
    })
    .catch(() => {});
}
