// Pantalla "Entrar" (Login.dc.html). Sin Apple; Face ID ocupa el hueco del botón oscuro.
import { api } from "../api.js";
import { openSheet } from "../components.js";
import { go, session } from "../app.js";
import { busy, html, ICON, passwordToggle } from "../dom.js";
import { faceIdEnabledHere, faceIdError, loginWithFaceId, passkeySupported } from "../passkey.js";

export function renderLogin() {
  const showFaceId = passkeySupported() && faceIdEnabledHere();
  const el = html(`
    <div class="screen">
      <div class="deco" aria-hidden="true">
        <div class="lay" style="height:67%;--c:#CDB6FF;--sw:7s;--dl:0s;--sp:5s;--dir:normal"></div>
        <div class="lay" style="height:61.7%;--c:#FFA8D2;--sw:6s;--dl:-2s;--sp:4s;--dir:reverse"></div>
        <div class="lay" style="height:57.3%;--c:#98EBC6;--sw:5s;--dl:-1s;--sp:6s;--dir:normal"></div>
        <div class="lay" style="height:52.6%;--c:#CDF56B;--sw:6s;--dl:-3s;--sp:4s;--dir:reverse"></div>
      </div>

      <div style="position:relative;z-index:2;flex:none;margin-top:96px;padding:0 4px">
        <h1 style="margin:0;font-size:84px;font-weight:800;letter-spacing:-3.5px;line-height:1">Dipper</h1>
        <div style="margin-top:8px;font-size:18px;font-weight:600;line-height:1.3;max-width:220px;text-wrap:balance">Tus gastos del mes, a la vista.</div>
      </div>

      <form novalidate class="papel" style="position:relative;z-index:2;flex:1;min-height:0;margin-top:110px;display:flex;flex-direction:column;gap:12px">
        <label class="field">
          ${ICON.mail}
          <input name="email" type="email" autocomplete="username" autocapitalize="off" aria-label="Correo electrónico" placeholder="Correo electrónico">
        </label>
        <label class="field has-btn">
          ${ICON.lock}
          <input name="password" data-pw type="password" autocomplete="current-password" aria-label="Contraseña" placeholder="Contraseña">
          <button type="button" class="toggle" aria-label="Mostrar contraseña">Mostrar</button>
        </label>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
          <div class="error" role="alert"></div>
          <button type="button" data-forgot class="link-u" style="font-size:14px;font-weight:700;margin-left:auto">Olvidé mi contraseña</button>
        </div>

        <button type="submit" class="btn btn-lima" style="margin-top:auto">Entrar</button>

        ${showFaceId ? `
        <div class="divider"><span></span>o<span></span></div>
        <button type="button" data-faceid class="btn btn-dark" style="margin-bottom:16px">Entrar con Face ID</button>
        ` : `<div style="height:16px"></div>`}

        <div style="text-align:center;font-size:16px;font-weight:600;padding-bottom:6px">
          ¿Primera vez? <a href="#/crear-cuenta" class="hit" style="font-weight:800;text-decoration:underline">Crear cuenta</a>
        </div>
      </form>
    </div>
  `);

  const form = el.querySelector("form");
  const error = el.querySelector(".error");
  const submit = form.querySelector("button[type=submit]");
  passwordToggle(el);

  form.addEventListener("input", () => (error.textContent = ""));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || !password) {
      error.textContent = "Escribe tu correo y tu contraseña.";
      return;
    }
    busy(submit, true);
    try {
      session.user = (await api("/auth/login", { email, password })).user;
      session.justLoggedIn = true;
      session.authMethod = "password";
      go("/");
    } catch (err) {
      error.textContent = err.message;
    } finally {
      busy(submit, false);
    }
  });

  // "Olvidé mi contraseña": con el código de recuperación (Ajustes) se pone una nueva; con Face ID, basta con entrar.
  el.querySelector("[data-forgot]").addEventListener("click", () => {
    error.textContent = "";
    const { bg, sheet, close } = openSheet("Contraseña nueva", "Con el código de recuperación que guardaste al crearlo en Ajustes.");
    sheet.append(
      html(`
        <form novalidate style="margin-top:16px;display:flex;flex-direction:column;gap:10px">
          <label class="field">
            ${ICON.mail}
            <input name="email" type="email" autocomplete="username" autocapitalize="off" aria-label="Correo electrónico" placeholder="Correo electrónico">
          </label>
          <label class="field">
            ${ICON.key}
            <input name="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" aria-label="Código de recuperación" placeholder="XXXX-XXXX-XXXX-XXXX">
          </label>
          <label class="field has-btn">
            ${ICON.lock}
            <input name="next" data-pw type="password" autocomplete="new-password" aria-label="Contraseña nueva" placeholder="Nueva, mínimo 8 letras">
            <button type="button" class="toggle" aria-label="Mostrar contraseña">Mostrar</button>
          </label>
          <div class="error" role="alert"></div>
          <button type="submit" class="btn btn-lima" style="margin-top:6px">Cambiar y entrar</button>
          ${showFaceId ? `<button type="button" data-face class="btn btn-white">Entrar con Face ID</button>` : ""}
          <div style="font-size:13px;font-weight:500;line-height:1.35;color:var(--muted);text-align:center">¿Sin código? Si tienes Face ID en tu iPhone, entra con él y cámbiala en Ajustes.</div>
        </form>
      `)
    );
    passwordToggle(sheet);
    const f = sheet.querySelector("form");
    const err = sheet.querySelector(".error");
    const ok = f.querySelector("[type=submit]");
    f.email.value = form.email.value;
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      err.textContent = "";
      if (!f.email.value.trim() || !f.code.value.trim()) return (err.textContent = "Escribe tu correo y el código.");
      busy(ok, true);
      try {
        session.user = (await api("/auth/recover", { email: f.email.value.trim(), code: f.code.value, next: f.next.value })).user;
        session.justLoggedIn = true;
        session.authMethod = "password";
        go("/");
      } catch (x) {
        err.textContent = x.message;
        busy(ok, false);
      }
    });
    const face = bg.querySelector("[data-face]");
    if (face) {
      face.addEventListener("click", () => {
        close();
        el.querySelector("[data-faceid]")?.click();
      });
    }
  });

  const faceBtn = el.querySelector("[data-faceid]");
  if (faceBtn) {
    faceBtn.addEventListener("click", async () => {
      error.textContent = "";
      busy(faceBtn, true);
      try {
        session.user = await loginWithFaceId();
        session.authMethod = "passkey";
        go("/");
      } catch (err) {
        error.textContent = faceIdError(err);
      } finally {
        busy(faceBtn, false);
      }
    });
  }

  return el;
}
