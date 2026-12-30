// Al escribir, lo que hace falta queda por encima del teclado sin que la pantalla de detrás se mueva.
//   · En una hoja sube la hoja entera, con su botón; si no cabe, lo justo para ver el campo. El iPhone, por su cuenta, empujaría
//     toda la app: se evita (ver hold).
//   · En una pantalla, el campo queda 16 px por encima. Si el iPhone ya lo ha subido, no se toca; si la ha subido sin hacer falta
//     (el campo ya se veía), vuelve a su sitio.
// Al cerrar el teclado todo vuelve a su sitio.
const GAP = 16;
const TOP = 12; // hueco que se deja arriba cuando la hoja es alta
const KEY = "dipper_teclado"; // alto del teclado la última vez: el iPhone lo dice tarde, y así la hoja sube a la vez que él
const FIELD = "input:not([type=date]):not([type=checkbox]):not([type=radio]), textarea";
let moved = null;
let check = null; // mientras algo está subido se comprueba que el teclado sigue: el iPhone no siempre avisa de que se ha ido
let guess = 0; // hasta cuándo vale el alto recordado mientras llega el de verdad

const remembered = () => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
};

// Dónde empieza el teclado, o null si no está.
function keyboardTop() {
  const vv = window.visualViewport;
  const high = window.innerHeight - vv.height;
  if (high > 100) {
    try {
      localStorage.setItem(KEY, Math.round(high));
    } catch {}
    return vv.offsetTop + vv.height;
  }
  return Date.now() < guess && remembered() ? window.innerHeight - remembered() : null;
}

// Cuánto hay que subir la hoja. Se mide en reposo (offsetTop), porque puede estar aún entrando.
function sheetLift(sheet, field, top) {
  const start = sheet.offsetParent.getBoundingClientRect().top + sheet.offsetTop;
  const fieldEnd = start + field.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
  const whole = Math.min(start + sheet.offsetHeight - top, start - TOP);
  return Math.max(0, whole, fieldEnd + GAP - top);
}

function settle() {
  clearTimeout(check);
  const field = document.activeElement;
  const box = field && field.matches && field.matches(FIELD) ? field.closest(".sheet, .screen") : null;
  // Lo que está subida ahora mismo, aunque la animación vaya a medias.
  const before = moved ? parseFloat(getComputedStyle(moved).translate.split(" ")[1]) || 0 : 0;
  if (moved && moved !== box) {
    moved.style.translate = "";
    moved = null;
  }
  if (!box) {
    if (window.scrollY) window.scrollTo(0, 0); // por si el iPhone dejó la app a medio subir
    return;
  }
  const top = keyboardTop();
  if (top !== null && box.matches(".screen")) unpush(field, before);
  let lift = 0;
  if (top !== null) lift = box.matches(".sheet") ? sheetLift(box, field, top) : Math.max(0, field.getBoundingClientRect().bottom - before + GAP - top);
  if (!lift && !moved) return;
  moved = box;
  box.style.transition = "translate .25s cubic-bezier(.32,.72,0,1)";
  box.style.translate = lift ? `0 ${-lift}px` : "";
  if (lift) check = setTimeout(settle, 300);
  else moved = null;
}

// La pantalla se ha movido, pero el campo cabía sin moverla: se devuelve arriba para que se vea lo que se escribe.
function unpush(field, before) {
  const vv = window.visualViewport;
  if (!(window.scrollY > 0 || vv.offsetTop > 0)) return;
  const end = field.getBoundingClientRect().bottom - before - document.querySelector("#app").getBoundingClientRect().top;
  if (end + GAP <= vv.height) window.scrollTo(0, 0);
}

// Safari empuja la página entera si el campo va a quedar tapado. Mientras decide, se le hace creer que está arriba del todo.
function hold(field) {
  field.style.transform = "translateY(-2000px)";
  requestAnimationFrame(() => (field.style.transform = ""));
}

export function watchKeyboard() {
  if (!window.visualViewport) return;
  const touch = matchMedia("(pointer: coarse)").matches;
  window.visualViewport.addEventListener("resize", settle);
  window.visualViewport.addEventListener("scroll", settle);
  document.addEventListener("focusin", (e) => {
    if (touch && e.target.matches(FIELD) && e.target.closest(".sheet")) {
      hold(e.target);
      guess = Date.now() + 700;
      setTimeout(settle, 750); // con un teclado externo no sale el de la pantalla: la hoja vuelve a bajar
    }
    setTimeout(settle, 50);
  });
  document.addEventListener("focusout", () => setTimeout(settle, 50));
  // Al salir de Dipper el teclado se va y no vuelve solo: se suelta el campo para que la hoja baje. Lo escrito se queda.
  document.addEventListener("visibilitychange", () => {
    const field = document.activeElement;
    if (touch && document.hidden && field && field.matches(FIELD)) field.blur();
  });
}
