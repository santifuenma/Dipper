// Pantalla "Conectar Apple Pay" (ApplePay.dc.html). Mismo diseño.
// La guía del atajo (applePayGuide) es una pieza aparte que también usa la Bienvenida. Explica el montaje real de Dipper:
// una automatización "Transacción" que añade cada pago a una cola (dipper-cola.txt en iCloud) y un atajo aparte,
// DIPPER SEND, que envía la cola a Dipper y la vacía (dentro de la automatización iOS corta las peticiones de red).
import { api } from "../api.js";
import { go } from "../app.js";
import { busy, html, ICON } from "../dom.js";
import { when } from "../format.js";

const KEY = "dipper_ap_guide";
const JSON_TEMPLATE = '{"importe":"[Cantidad]","comercio":"[Comercio]","tarjeta":"[Tarjeta o pase]","fecha":"[Fecha]"}';

const PART_A = { n: "1", name: "Atajo DIPPER SEND", color: "#FFC93C" };
const PART_B = { n: "2", name: "Automatización", color: "#98EBC6" };

// kind: "link" = enlace personal con botón de copiar; "json" = texto para pegar; "open" = botón que abre Atajos.
const STEPS = [
  { part: PART_A, title: "Copia tu enlace personal", body: "Une tus pagos con tu cuenta. No lo compartas con nadie.", kind: "link" },
  { part: PART_A, title: "Crea el atajo DIPPER SEND", body: "En Atajos toca + (arriba a la derecha) y ponle de nombre DIPPER SEND.", kind: "open" },
  { part: PART_A, title: "Lee los pagos guardados", body: "Añade la acción Obtener archivo y elige dipper-cola.txt, en iCloud Drive › Atajos." },
  { part: PART_A, title: "Envíalos a Dipper", body: "Añade la acción Obtener contenido de URL: pega tu enlace, método POST y cuerpo JSON con un campo cola cuyo valor sea el texto del archivo.", kind: "link" },
  { part: PART_A, title: "Vacía el archivo", body: "Añade la acción Guardar archivo: el mismo dipper-cola.txt, vacío y sobrescribiendo. Así ningún pago se envía dos veces." },
  { part: PART_B, title: "Crea la automatización", body: "En Atajos ve a Automatización, toca +, elige Transacción, marca tus tarjetas y pon Ejecutar inmediatamente." },
  { part: PART_B, title: "Guarda cada pago", body: "Añade la acción Añadir al archivo en dipper-cola.txt con este texto y un salto de línea. En cada [corchete], toca y elige la variable del pago.", kind: "json" },
  { part: PART_B, title: "Envía el pago", body: "Añade la acción Ejecutar atajo y elige DIPPER SEND. Listo: haz un pago con Apple Pay y aparecerá en Dipper." },
];

const loadIndex = () => {
  try {
    const i = Number(localStorage.getItem(KEY));
    return Number.isInteger(i) && i >= 0 && i < STEPS.length ? i : 0;
  } catch {
    return 0;
  }
};
const saveIndex = (i) => {
  try {
    localStorage.setItem(KEY, String(i));
  } catch {}
};

// Para empezar la guía desde el principio (Ajustes › Guía de bienvenida).
export function resetApplePayGuide() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

const mask = (token) => token.slice(0, 8) + "••••••" + token.slice(-3);

// Guía de 8 pasos, uno por pantalla. El paso en el que vas se recuerda en el dispositivo (al abrir Atajos la app sale
// y puede recargarse al volver). La navegación la ponen quienes la usan: next(), prev(), isFirst(), isLast().
// onChange(): tras cada cambio de paso; onError(texto): avisa de un fallo (p. ej. no se pudo copiar).
export function applePayGuide({ onChange = () => {}, onError = () => {} } = {}) {
  let i = loadIndex();
  let link = null;

  const el = html(`
    <div class="card-box" style="border-radius:28px;padding:16px 18px;display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <span data-part class="papel" style="font-size:13px;font-weight:800;padding:5px 12px;border-radius:99px;border:1.5px solid var(--line);white-space:nowrap"></span>
        <span data-dots role="img" style="display:flex;gap:5px"></span>
      </div>
      <div data-title style="font-size:24px;font-weight:800;letter-spacing:-.6px;line-height:1.1"></div>
      <div data-body style="font-size:15px;font-weight:500;line-height:1.4;color:var(--muted)"></div>
      <div data-extra style="display:flex;align-items:center;gap:8px"></div>
    </div>
  `);
  const q = (s) => el.querySelector(s);

  const pillButton = (label, onClick) => {
    const b = html(`<button type="button" data-press class="papel" style="flex:none;height:40px;box-sizing:border-box;padding:0 16px;border:1.5px solid var(--line);border-radius:99px;background:var(--surface);font-size:14px;font-weight:800;color:var(--ink);cursor:pointer"></button>`);
    b.textContent = label;
    b.addEventListener("click", () => onClick(b));
    return b;
  };

  // Copia un texto y avisa en el propio botón.
  async function copy(text, button, label) {
    onError("");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return onError("No se pudo copiar. Mantén pulsado el texto para copiarlo.");
    }
    button.textContent = "Copiado";
    button.style.background = "#CDF56B";
    setTimeout(() => {
      button.textContent = label;
      button.style.background = "var(--surface)";
    }, 1600);
  }

  function box(text, mono) {
    const b = html(`<span style="flex:1;min-width:0;box-sizing:border-box;padding:9px 12px;border:1.5px dashed var(--line-dash);border-radius:16px;background:var(--bg);font-size:${mono ? 13 : 14}px;font-weight:700;letter-spacing:${mono ? 0 : 0.4}px;line-height:1.35;overflow-wrap:anywhere"></span>`);
    b.textContent = text;
    return b;
  }

  function draw() {
    const s = STEPS[i];
    const part = q("[data-part]");
    part.textContent = `${s.part.n} · ${s.part.name}`;
    part.style.background = s.part.color;
    q("[data-dots]").setAttribute("aria-label", `Paso ${i + 1} de ${STEPS.length}`);
    q("[data-dots]").replaceChildren(
      ...STEPS.map((_, k) => {
        const d = document.createElement("span");
        d.style.cssText = `width:7px;height:7px;border-radius:50%;background:${k === i ? "var(--ink)" : k < i ? "var(--line-dash)" : "var(--track)"}`;
        return d;
      })
    );
    q("[data-title]").textContent = s.title;
    // El nombre del archivo no se parte en dos líneas.
    q("[data-body]").innerHTML = s.body.replace("dipper-cola.txt", `<span style="white-space:nowrap">$&</span>`);
    const extra = q("[data-extra]");
    extra.replaceChildren();
    if (s.kind === "link") {
      extra.append(box(link ? mask(link.token) : "…"), pillButton("Copiar enlace", (b) => link && copy(link.link, b, "Copiar enlace")));
    } else if (s.kind === "json") {
      extra.style.flexDirection = "column";
      extra.style.alignItems = "stretch";
      extra.append(box(JSON_TEMPLATE, true), pillButton("Copiar texto", (b) => copy(JSON_TEMPLATE, b, "Copiar texto")));
      extra.lastChild.style.alignSelf = "flex-start";
    } else if (s.kind === "open") {
      extra.append(pillButton("Abrir Atajos", () => (window.location.href = "shortcuts://")));
    }
    if (s.kind !== "json") {
      extra.style.flexDirection = "";
      extra.style.alignItems = "center";
    }
    extra.hidden = !s.kind;
    onChange();
  }

  function move(d) {
    const n = i + d;
    if (n < 0 || n >= STEPS.length) return false;
    i = n;
    saveIndex(i);
    draw();
    return true;
  }

  draw();
  api("/applepay")
    .then((data) => {
      link = data;
      draw();
    })
    .catch((err) => onError(err.message));

  return {
    el,
    next: () => move(1),
    prev: () => move(-1),
    isFirst: () => i === 0,
    isLast: () => i === STEPS.length - 1,
    // Enlace recién cambiado: se vuelve al paso en que se copia.
    setLink: (data) => {
      link = data;
      i = 0;
      saveIndex(i);
      draw();
    },
  };
}

// Recuadro con el estado real de la conexión: qué ha llegado del atajo y cuándo. check() vuelve a preguntar;
// mientras se ve, se pregunta solo cada 5 s y al volver a la app (justo después de pagar).
export function connectionBox({ onState = () => {} } = {}) {
  const el = html(`
    <div role="status" style="box-sizing:border-box;min-height:64px;display:flex;gap:12px;align-items:center;padding:10px 14px;border:1.5px dashed var(--line-dash);border-radius:20px">
      <span data-ic class="ic-circle" style="width:36px;height:36px;box-sizing:border-box"></span>
      <span style="flex:1;min-width:0">
        <span data-t style="display:block;font-size:15px;font-weight:800"></span>
        <span data-s style="display:block;margin-top:1px;font-size:13px;font-weight:600;line-height:1.3;color:var(--muted)"></span>
      </span>
    </div>
  `);
  const show = (icon, color, title, sub) => {
    const ic = el.querySelector("[data-ic]");
    ic.innerHTML = icon;
    ic.style.background = color;
    el.querySelector("[data-t]").textContent = title;
    el.querySelector("[data-s]").textContent = sub;
  };
  const paint = (c) => {
    if (c.state === "ok") show(ICON.check, "#CDF56B", "Conectado", `Último pago recibido: ${when(c.lastPaymentAt)}`);
    else if (c.state === "quiet") show(ICON.alert, "#FFC93C", `Hace ${c.quietDays} días que no llega nada`, "¿Has pagado con Apple Pay? Abre Atajos y ejecuta DIPPER SEND: si falla, te dirá por qué.");
    else if (c.state === "error") show(ICON.alert, "#FFC2A1", `Fallo del atajo · ${when(c.lastAttemptAt)}`, c.problem);
    else if (c.state === "empty") show(ICON.clock, "#FFC93C", "El atajo funciona. Falta el primer pago", "Paga algo con Apple Pay y aparecerá aquí.");
    else show(ICON.clock, "#A9D8FF", "Esperando tu primer pago", "Solo llegan los pagos con Apple Pay. Los demás los añades tú.");
    onState(c);
  };
  show(ICON.clock, "#A9D8FF", "Comprobando la conexión…", "");
  const check = async () => {
    try {
      const c = await api("/applepay/status");
      if (el.isConnected || !timer) paint(c);
      return c;
    } catch (err) {
      show(ICON.alert, "#FFC2A1", "No se pudo comprobar", err.message);
      return null;
    }
  };
  let timer = null;
  check();
  let seen = false;
  timer = setInterval(() => {
    if (el.isConnected) {
      seen = true;
      if (document.visibilityState === "visible") check();
    } else if (seen) clearInterval(timer);
  }, 5000);
  return { el, check };
}

// Pantalla "Conectar Apple Pay" (Ajustes, recordatorio del Inicio).
export function renderApplePay() {
  const el = html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/ajustes" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Conectar Apple Pay</span>
        <span style="width:44px"></span>
      </div>

      <div data-status style="flex:none;margin-top:10px"></div>
      <div class="noscroll" style="flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:12px -20px 0;padding:0 20px 4px">
        <div data-guide></div>
      </div>
      <div class="error" role="alert"></div>

      <div style="flex:none;margin-top:10px;display:flex;gap:10px">
        <button type="button" data-prev class="btn btn-white" style="flex:1">Anterior</button>
        <button type="button" data-main class="btn btn-lima" style="flex:1"></button>
      </div>
      <button type="button" data-renew class="link-u" style="flex:none;align-self:center;margin-top:8px;font-size:14px"></button>
    </div>
  `);

  const q = (s) => el.querySelector(s);
  const main = q("[data-main]");
  const prev = q("[data-prev]");
  const renew = q("[data-renew]");
  const error = q(".error");
  const status = connectionBox();
  q("[data-status]").append(status.el);

  let guide = null; // onChange se llama ya en el primer dibujo, antes de que exista
  const sync = () => {
    if (!guide) return;
    main.textContent = guide.isLast() ? "Comprobar" : "Siguiente";
    prev.hidden = guide.isFirst();
  };
  guide = applePayGuide({ onChange: sync, onError: (msg) => (error.textContent = msg) });
  q("[data-guide]").replaceWith(guide.el);
  sync();

  main.addEventListener("click", async () => {
    if (!guide.isLast()) return guide.next();
    busy(main, true);
    const c = await status.check();
    busy(main, false);
    if (c && c.state === "ok") return go("/");
    error.textContent = c && c.state === "none" ? "Aún no ha llegado nada. Haz un pago o ejecuta DIPPER SEND." : "";
  });
  prev.addEventListener("click", () => {
    error.textContent = "";
    guide.prev();
  });

  // Enlace nuevo: dos toques, porque hay que volver a pegarlo en el atajo.
  let sure = false;
  const drawRenew = () => {
    renew.textContent = sure ? "Toca otra vez: el atajo dejará de funcionar" : "Cambiar mi enlace";
    renew.style.color = sure ? "var(--danger)" : "";
  };
  drawRenew();
  renew.addEventListener("click", async () => {
    if (!sure) {
      sure = true;
      return drawRenew();
    }
    busy(renew, true);
    try {
      guide.setLink(await api("/applepay/renew", {}));
      renew.textContent = "Enlace nuevo listo: pégalo en DIPPER SEND";
      renew.style.color = "";
      sure = false;
    } catch (err) {
      error.textContent = err.message;
    } finally {
      busy(renew, false);
    }
  });

  return el;
}
