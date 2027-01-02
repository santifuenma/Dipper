// Pantalla "Ajustes" (nueva, acordada; estilo del zip): cuenta, categorías, Apple Pay, Face ID, salir y borrar la cuenta.
import { closeSheet, dots, openSheet } from "../components.js";
import { api } from "../api.js";
import { go, session } from "../app.js";
import { busy, html, ICON, passwordToggle } from "../dom.js";
import { resetApplePayGuide } from "./applepay.js";
import { appVersion, disablePush, enablePush, pushEnabledHere, pushSupported, testPush } from "../push.js";
import { enableFaceId, faceIdEnabledHere, faceIdError, passkeySupported } from "../passkey.js";
import { appear } from "../suave.js";

function row(icon, color, title, sub) {
  const r = html(`
    <a style="cursor:pointer;transition:background .2s">
      <span class="ic-circle" style="background:${color}">${icon}</span>
      <span style="flex:1;min-width:0">
        <span data-title style="display:block;font-size:16px;font-weight:700"></span>
        <span data-sub style="display:block;font-size:13px;font-weight:500;color:var(--muted)"></span>
      </span>
      <span data-end style="flex:none;display:flex;align-items:center">${ICON.chevron}</span>
    </a>
  `);
  r.querySelector("[data-title]").textContent = title;
  r.querySelector("[data-sub]").textContent = sub;
  return r;
}

const LOOKS = [["claro", "Claro"], ["oscuro", "Oscuro"], ["auto", "Automático"]];

// Aspecto: se aplica al tocar, con la hoja abierta para ver cómo queda. Se guarda en este dispositivo.
function lookSheet(onChange) {
  const { sheet } = openSheet("Aspecto", "Automático usa el mismo que tu iPhone.");
  const box = html(`<div role="group" aria-label="Aspecto" style="margin-top:16px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px"></div>`);
  const chips = LOOKS.map(([id, label]) => {
    const b = html(`<button type="button" class="chip" style="height:44px;padding:0 4px"></button>`);
    b.textContent = label;
    b.addEventListener("click", () => {
      window.aspecto.set(id);
      draw();
      onChange();
    });
    return b;
  });
  const draw = () =>
    chips.forEach((b, i) => {
      const on = LOOKS[i][0] === window.aspecto.get();
      b.classList.toggle("on", on);
      b.classList.toggle("papel", on);
      b.style.background = on ? "var(--lima)" : "";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  draw();
  box.append(...chips);
  sheet.append(box);
}

function recoverySheet(onCreated) {
  const faceId = session.authMethod === "passkey";
  const { sheet, close } = openSheet(
    "Código de recuperación",
    "Con él puedes poner una contraseña nueva si olvidas la tuya. Solo lo verás una vez" + (session.user.recovery ? " y el anterior deja de valer." : ".")
  );
  const form = html(`
    <form novalidate>
      ${faceId ? "" : `
      <label class="field has-btn" style="margin-top:16px">
        ${ICON.lock}
        <input name="password" data-pw type="password" autocomplete="current-password" aria-label="Contraseña" placeholder="Tu contraseña">
        <button type="button" class="toggle" aria-label="Mostrar contraseña">Mostrar</button>
      </label>`}
      <div class="error" role="alert" style="margin-top:10px"></div>
      <button type="submit" class="btn btn-lima" style="margin-top:16px">Crear código</button>
    </form>
  `);
  if (!faceId) passwordToggle(form);
  sheet.append(form);
  const error = form.querySelector(".error");
  const submit = form.querySelector("[type=submit]");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.textContent = "";
    busy(submit, true);
    try {
      const { code } = await api("/auth/recovery-code", { password: faceId ? undefined : form.password.value });
      session.user = { ...session.user, recovery: true };
      onCreated();
      const done = html(`
        <div>
          <div data-code style="margin-top:16px;padding:16px 8px;border:1.5px dashed var(--line-dash);border-radius:16px;background:var(--bg);text-align:center;font-size:22px;font-weight:800;letter-spacing:.5px;white-space:nowrap;-webkit-user-select:text;user-select:text"></div>
          <div class="error" role="alert" style="margin-top:10px"></div>
          <button type="button" data-copy class="btn btn-lima" style="margin-top:16px">Copiar código</button>
          <button type="button" data-ok class="btn btn-white" style="margin-top:10px">Ya lo he guardado</button>
        </div>
      `);
      done.querySelector("[data-code]").textContent = code;
      done.querySelector("[data-copy]").addEventListener("click", async (ev) => {
        try {
          await navigator.clipboard.writeText(code);
          ev.target.textContent = "Copiado";
        } catch {
          done.querySelector(".error").textContent = "No se pudo copiar. Mantén pulsado el código.";
        }
      });
      done.querySelector("[data-ok]").addEventListener("click", close);
      sheet.querySelector("[data-sheet-text]").textContent = "Guárdalo en tus contraseñas o en papel. No podrás volver a verlo.";
      form.replaceWith(done);
    } catch (err) {
      error.textContent = err.message;
      busy(submit, false);
    }
  });
}

export function renderAjustes() {
  const el = html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Ajustes</span>
        <span style="width:44px"></span>
      </div>

      <div class="cuerpo noscroll">
        <div style="flex:none;padding:8px 0 12px">
          <div class="card-box" style="border-radius:28px;padding:16px 18px;display:flex;align-items:center;gap:14px">
            <span aria-hidden="true" style="display:flex;padding-left:8px;flex:none">
              ${dots(26)}
            </span>
            <span style="min-width:0">
              <span data-name style="display:block;font-size:22px;font-weight:800;letter-spacing:-.4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
              <span data-email style="display:block;font-size:14px;font-weight:500;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
            </span>
          </div>
          <div data-rows></div>
        </div>

        <div data-error-bar class="error" role="alert" style="position:sticky;bottom:0;z-index:3;padding:8px 4px;background:var(--bg)"></div>
        <button type="button" data-logout class="btn btn-white" style="margin-top:8px">Salir</button>
        <button type="button" data-delete-account class="link-u" style="flex:none;align-self:center;margin-top:20px;font-size:14px;color:var(--danger)">Borrar cuenta</button>
      </div>
      <div data-version hidden style="flex:none;text-align:center;margin-top:16px;font-size:12px;font-weight:600;color:var(--faint)"></div>
    </div>
  `);

  appVersion().then((v) => {
    if (!v) return;
    const d = el.querySelector("[data-version]");
    d.textContent = "Versión " + v;
    d.hidden = false;
  });

  el.querySelector("[data-name]").textContent = session.user.name;
  el.querySelector("[data-email]").textContent = session.user.email;
  const error = el.querySelector(".error");
  const rows = el.querySelector("[data-rows]");

  const cats = row(ICON.categories, "#CDF56B", "Categorías", "Crear, editar y borrar");
  cats.href = "#/categorias";
  const pay = row(ICON.applePay, "#FFC93C", "Conectar Apple Pay", "Tu enlace y los pasos del atajo");
  pay.href = "#/conectar-apple-pay";
  const pass = row(ICON.lock, "#CDB6FF", "Cambiar contraseña", "Con Face ID no hace falta la actual");
  pass.href = "#/cambiar-contrasena";
  const cardsRow = row(ICON.card, "#A9D8FF", "Tarjetas", "Añadir, editar y borrar");
  cardsRow.href = "#/tarjetas";
  // Código de recuperación: se enseña una sola vez y sirve para poner una contraseña nueva desde Entrar.
  const code = row(ICON.key, "#A9D8FF", "Código de recuperación", "");
  code.setAttribute("role", "button");
  code.tabIndex = 0;
  const drawCode = () => (code.querySelector("[data-sub]").textContent = session.user.recovery ? "Creado. Tócalo para hacer otro" : "Por si olvidas la contraseña");
  drawCode();
  code.addEventListener("click", (e) => {
    e.preventDefault();
    recoverySheet(drawCode);
  });
  const shops = row(ICON.store, "#FFA8D2", "Comercios recordados", "Dipper ya sabe su categoría");
  shops.href = "#/comercios";
  const fixed = row(ICON.repeat, "#CDB6FF", "Gastos fijos", "Se apuntan solos cada mes");
  fixed.href = "#/fijos";
  // Todos los pagos en un CSV. En el iPhone se ofrece compartirlo (guardar en Archivos, correo…); si no, se descarga.
  const down = row(ICON.download, "#98EBC6", "Descargar mis pagos", "Un archivo para Excel o Numbers");
  down.setAttribute("role", "button");
  down.tabIndex = 0;
  down.querySelector("[data-end]").replaceChildren();
  down.addEventListener("click", async (e) => {
    e.preventDefault();
    error.textContent = "";
    busy(down, true);
    try {
      const res = await fetch("/api/export");
      if (!res.ok) throw new Error();
      const file = new File([await res.blob()], "dipper-pagos.csv", { type: "text/csv" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
    } catch (err) {
      if (err.name !== "AbortError") error.textContent = "No se pudo descargar. Inténtalo de nuevo.";
    } finally {
      busy(down, false);
    }
  });
  const look = row(ICON.contrast, "#FFC93C", "Aspecto", "");
  look.setAttribute("role", "button"); look.tabIndex = 0;
  const drawLook = () => (look.querySelector("[data-sub]").textContent = LOOKS.find(([id]) => id === window.aspecto.get())[1]);
  drawLook();
  look.addEventListener("click", () => lookSheet(drawLook));
  // Filas por grupos, con su título.
  const group = (title, ...items) => {
    const l = html(`<div class="label" style="margin:20px 0 8px"></div>`);
    l.textContent = title;
    const box = html(`<div class="card-box grupo"></div>`);
    box.append(...items.filter(Boolean));
    rows.append(l, box);
  };

  // Volver a ver la guía de bienvenida (vuelve al primer paso y a enseñar los globos del Inicio).
  const guide = row(ICON.info, "#FFA8D2", "Guía de bienvenida", "Volver a ver cómo se usa Dipper");
  guide.setAttribute("role", "button"); guide.tabIndex = 0;
  guide.addEventListener("click", async (e) => {
    e.preventDefault();
    busy(guide, true);
    try {
      resetApplePayGuide();
      const ob = await api("/onboarding", { restart: true });
      session.user = { ...session.user, onboarding: { step: ob.step, tour: ob.tour, reminder: ob.reminder } };
      go("/bienvenida");
    } catch (err) {
      error.textContent = err.message;
    } finally {
      busy(guide, false);
    }
  });

  let face = null;
  if (passkeySupported()) {
    face = row(ICON.faceId, "#98EBC6", "Face ID", "");
    face.setAttribute("role", "button"); face.tabIndex = 0;
    const draw = () => {
      const on = faceIdEnabledHere();
      face.querySelector("[data-sub]").textContent = on ? "Activado en este iPhone" : "Entrar sin escribir la contraseña";
      face.querySelector("[data-end]").innerHTML = on
        ? '<span class="papel" style="font-size:13px;font-weight:800;padding:5px 11px;border-radius:99px;background:#CDF56B;border:1.5px solid var(--line)">Activado</span>'
        : '<span class="papel" style="font-size:13px;font-weight:800;padding:5px 11px;border-radius:99px;background:var(--surface);border:1.5px solid var(--line)">Activar</span>';
    };
    draw();
    face.addEventListener("click", async (e) => {
      e.preventDefault();
      if (faceIdEnabledHere()) return;
      error.textContent = "";
      busy(face, true);
      try {
        await enableFaceId();
        draw();
      } catch (err) {
        error.textContent = faceIdError(err);
      } finally {
        busy(face, false);
      }
    });
  }

  // Avisos: una notificación por cada pago nuevo, si dejan de llegar y el resumen de los lunes (este se quita aparte). Solo con la app instalada en la pantalla de inicio.
  const avisos = row(ICON.bell, "#FFC2A1", "Avisos de pagos", "");
  avisos.setAttribute("role", "button"); avisos.tabIndex = 0;
  const pill = (on) =>
    `<span class="papel" style="font-size:13px;font-weight:800;padding:5px 11px;border-radius:99px;background:${on ? "#CDF56B" : "var(--surface)"};border:1.5px solid var(--line)">${on ? "Activado" : "Activar"}</span>`;
  let test = null;
  let week = null;
  if (!pushSupported()) {
    avisos.querySelector("[data-sub]").textContent = "Instala Dipper en la pantalla de inicio (iOS 16.4 o más)";
    avisos.querySelector("[data-end]").innerHTML = "";
  } else {
    test = row(ICON.bell, "var(--surface)", "Enviar aviso de prueba", "Para comprobar que llegan");
    test.setAttribute("role", "button"); test.tabIndex = 0;
    test.querySelector("[data-end]").innerHTML = "";
    test.hidden = true;
    week = row(ICON.calendar, "#A9D8FF", "Resumen semanal", "Los lunes por la mañana");
    week.setAttribute("role", "button"); week.tabIndex = 0;
    week.hidden = true;
    let weekly = null; // null: aún no se sabe
    let on = false;
    let canTest = false; // solo el entorno de pruebas
    const draw = () => {
      avisos.querySelector("[data-sub]").textContent = on ? "De cada pago, y si dejan de llegar" : "Uno por cada pago nuevo";
      avisos.querySelector("[data-end]").innerHTML = pill(on);
      for (const [r, off] of [[test, !(on && canTest)], [week, !on || weekly === null]]) {
        if (r.hidden && !off) appear(r);
        r.hidden = off;
      }
      week.querySelector("[data-end]").innerHTML = pill(weekly);
    };
    api("/push/key")
      .then((r) => {
        canTest = !!r.test;
        weekly = r.weekly !== false;
        draw();
      })
      .catch(() => {});
    pushEnabledHere().then((v) => {
      on = v;
      draw();
    });
    draw();
    avisos.addEventListener("click", async (e) => {
      e.preventDefault();
      error.textContent = "";
      busy(avisos, true);
      try {
        if (on) await disablePush();
        else await enablePush();
        on = await pushEnabledHere();
        draw();
      } catch (err) {
        error.textContent = err.message;
      } finally {
        busy(avisos, false);
      }
    });
    week.addEventListener("click", async (e) => {
      e.preventDefault();
      error.textContent = "";
      busy(week, true);
      try {
        weekly = (await api("/push/weekly", { on: !weekly })).weekly;
        draw();
      } catch (err) {
        error.textContent = err.message;
      } finally {
        busy(week, false);
      }
    });
    test.addEventListener("click", async (e) => {
      e.preventDefault();
      error.textContent = "";
      busy(test, true);
      try {
        const { sent } = await testPush();
        if (!sent) error.textContent = "No se ha podido enviar el aviso. Prueba a desactivarlos y activarlos otra vez.";
      } catch (err) {
        error.textContent = err.message;
      } finally {
        busy(test, false);
      }
    });
  }

  // Lo que más se toca, arriba; salir y borrar la cuenta, al final del todo.
  group("Tu dinero", cardsRow, cats, fixed, shops);
  group("Apple Pay", pay, avisos, week, test);
  group("La app", look, down, guide);
  group("Acceso", face, pass, code);

  // Borrar la cuenta: hoja con la explicación y, si se entró con contraseña, la contraseña.
  el.querySelector("[data-delete-account]").addEventListener("click", () => {
    const faceId = session.authMethod === "passkey";
    const bg = html(`
      <div class="sheet-bg">
        <form class="sheet" novalidate role="dialog" aria-modal="true" aria-labelledby="del-title">
          <div id="del-title" style="font-size:28px;font-weight:800;letter-spacing:-.8px;line-height:1.05">¿Borrar tu cuenta?</div>
          <div style="margin-top:10px;font-size:16px;font-weight:500;line-height:1.4;color:var(--muted)">Se borran para siempre tus pagos, tarjetas, categorías y presupuesto. No se puede deshacer.</div>
          ${faceId ? "" : `
          <label class="field has-btn" style="margin-top:16px">
            ${ICON.lock}
            <input name="password" data-pw type="password" autocomplete="current-password" aria-label="Contraseña" placeholder="Tu contraseña">
            <button type="button" class="toggle" aria-label="Mostrar contraseña">Mostrar</button>
          </label>`}
          <div class="error" role="alert" style="margin-top:10px"></div>
          <button type="submit" data-confirm class="btn btn-white" style="margin-top:18px;color:var(--danger)">Borrar mi cuenta</button>
          <button type="button" data-cancel class="btn btn-lima" style="margin-top:10px">Cancelar</button>
        </form>
      </div>
    `);
    const form = bg.querySelector("form");
    const err = bg.querySelector(".error");
    const confirm = bg.querySelector("[data-confirm]");
    if (!faceId) passwordToggle(bg);
    const close = () => closeSheet(bg);
    bg.querySelector("[data-cancel]").addEventListener("click", close);
    bg.addEventListener("click", (e) => {
      if (e.target === bg) close();
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      err.textContent = "";
      if (!faceId && !form.password.value) {
        err.textContent = "Escribe tu contraseña.";
        return;
      }
      busy(confirm, true);
      try {
        await api("/auth/delete-account", { password: faceId ? undefined : form.password.value });
        try {
          const kept = window.aspecto.get();
          localStorage.clear();
          window.aspecto.set(kept); // el aspecto es del dispositivo, no de la cuenta
        } catch {}
        session.user = null;
        bg.remove();
        go("/entrar");
      } catch (error) {
        err.textContent = error.message;
        busy(confirm, false);
      }
    });
    document.getElementById("app").append(bg);
  });

  el.querySelector("[data-logout]").addEventListener("click", async () => {
    try {
      await api("/auth/logout", {});
    } catch {}
    session.user = null;
    go("/entrar");
  });

  return el;
}
