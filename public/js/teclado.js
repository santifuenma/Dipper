// El campo en el que se escribe queda siempre 16 px por encima del teclado. Si el iPhone ya lo ha subido, no se toca; si no,
// se sube la pantalla (o la hoja) lo justo, sin recolocar nada, y al cerrar el teclado vuelve a su sitio.
const GAP = 16;
let moved = null;

function settle() {
  const vv = window.visualViewport;
  const field = document.activeElement;
  const box = field && field.matches && field.matches("input:not([type=date]):not([type=checkbox]), textarea") ? field.closest(".sheet, .screen") : null;
  // Lo que está subida ahora mismo, aunque la animación vaya a medias.
  const before = moved ? parseFloat(getComputedStyle(moved).translate.split(" ")[1]) || 0 : 0;
  if (moved && moved !== box) {
    moved.style.translate = "";
    moved = null;
  }
  if (!box) return;
  const open = window.innerHeight - vv.height > 100;
  const bottom = field.getBoundingClientRect().bottom - (moved ? before : 0);
  const lift = open ? Math.max(0, bottom + GAP - (vv.offsetTop + vv.height)) : 0;
  if (!lift && !moved) return;
  moved = box;
  box.style.transition = "translate .25s cubic-bezier(.32,.72,0,1)";
  box.style.translate = lift ? `0 ${-lift}px` : "";
  if (!lift) moved = null;
}

export function watchKeyboard() {
  if (!window.visualViewport) return;
  window.visualViewport.addEventListener("resize", settle);
  document.addEventListener("focusin", () => setTimeout(settle, 50));
  document.addEventListener("focusout", () => setTimeout(settle, 50));
}
