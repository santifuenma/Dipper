// Al escribir, lo que hace falta queda por encima del teclado sin que la pantalla de detrás se mueva.
//   · Una hoja que se abre para escribir aparece ya por encima del teclado y no se mueve (writeIn).
//   · Si el campo se toca después, sube la hoja entera, con su botón; si no cabe, lo justo para ver el campo. El iPhone, por su
//     cuenta, empujaría toda la app: se evita (ver hold).
//   · En una pantalla, el campo queda 16 px por encima. Si el iPhone ya lo ha subido, no se toca; si la ha subido sin hacer falta
//     (el campo ya se veía), vuelve a su sitio.
// Al cerrar el teclado todo vuelve a su sitio.
const GAP = 16;
const TOP = 12; // hueco que se deja arriba cuando la hoja es alta
const WAIT = 1200; // lo que se espera a que salga el teclado antes de darlo por perdido (teclado externo)
const KEY = "dipper_teclado"; // alto del teclado la última vez: el iPhone lo dice tarde, y así la hoja sube a la vez que él
const FIELD = "input:not([type=date]):not([type=checkbox]):not([type=radio]), textarea";
const MOVE = "translate .25s cubic-bezier(.32,.72,0,1)";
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

// Alto del teclado que hay ahora, o 0.
function keyboardHeight() {
  const high = window.innerHeight - window.visualViewport.height;
  if (high <= 100) return 0;
  try {
    localStorage.setItem(KEY, Math.round(high));
  } catch {}
  return high;
}

// Alto con el que se coloca la hoja. Mientras el teclado sale se usa el de la última vez y no se hace caso de las medidas a medias
// del iPhone: solo se corrige si el de verdad la taparía o, ya quieto, si es bastante más bajo.
let used = 0;
function sheetHeight() {
  const real = keyboardHeight();
  const waiting = Date.now() < guess;
  if (real) {
    if (!used || real > used + 4 || (!waiting && used - real > 60)) used = real;
  } else if (!waiting) used = 0;
  else if (!used) used = remembered() || Math.round(window.innerHeight * 0.49);
  return used;
}

// Cuánto hay que subir la hoja. Se mide en reposo (offsetTop), porque puede estar aún entrando.
function sheetLift(sheet, field, top) {
  const start = sheet.offsetTop;
  const fieldEnd = start + field.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
  const whole = Math.min(start + sheet.offsetHeight - top, start - TOP);
  return Math.max(0, whole, fieldEnd + GAP - top);
}

// Abre el teclado en una hoja recién abierta (se llama en el mismo toque, con la hoja ya completa: si no, el iPhone no lo saca).
// La hoja aparece directamente en su sitio definitivo, por encima del teclado, y ya no se mueve.
export function writeIn(input) {
  const sheet = input.closest(".sheet");
  if (sheet && window.visualViewport && matchMedia("(pointer: coarse)").matches) {
    guess = Date.now() + WAIT;
    used = 0;
    const lift = sheetLift(sheet, input, window.innerHeight - sheetHeight());
    sheet.classList.add("escribir");
    sheet.style.transition = "none";
    sheet.style.translate = lift ? `0px ${-lift}px` : "";
    moved = lift ? sheet : null;
    clearTimeout(check);
    check = setTimeout(settle, WAIT + 50);
  }
  input.focus({ preventScroll: true });
}

function settle() {
  clearTimeout(check);
  const field = document.activeElement;
  const box = field && field.matches && field.matches(FIELD) ? field.closest(".sheet, .screen") : null;
  // Lo que está subida ahora mismo, aunque la animación vaya a medias.
  const before = moved ? parseFloat(getComputedStyle(moved).translate.split(" ")[1]) || 0 : 0;
  if (moved && moved !== box) {
    moved.style.transition = MOVE;
    moved.style.translate = "";
    moved = null;
    used = 0;
  }
  if (!box) {
    if (window.scrollY) window.scrollTo(0, 0); // por si el iPhone dejó la app a medio subir
    return;
  }
  const isSheet = box.matches(".sheet");
  const vv = window.visualViewport;
  const high = isSheet ? sheetHeight() : keyboardHeight();
  const top = !high ? null : isSheet ? window.innerHeight - high : vv.offsetTop + vv.height;
  if (top !== null && !isSheet) unpush(field, before);
  else if (isSheet && (window.scrollY > 0 || vv.offsetTop > 0)) window.scrollTo(0, 0); // en una hoja nunca hace falta empujar la app
  let lift = 0;
  if (top !== null) lift = isSheet ? sheetLift(box, field, top) : Math.max(0, field.getBoundingClientRect().bottom - before + GAP - top);
  if (!lift && !moved) return;
  moved = box;
  // Si ya está donde toca, ni se roza.
  const to = lift ? `0px ${-lift}px` : "";
  if (box.style.translate !== to) {
    box.style.transition = MOVE;
    box.style.translate = to;
  }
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
      if (!e.target.closest(".escribir")) hold(e.target); // en las que ya nacen en su sitio no hace falta
      guess = Date.now() + WAIT;
      setTimeout(settle, WAIT + 50); // con un teclado externo no sale el de la pantalla: la hoja vuelve a bajar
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
