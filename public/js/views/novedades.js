// "Novedades de Dipper": tapa la pantalla la primera vez que se entra tras una actualización. Los textos y a quién le toca los
// decide el servidor (src/news.js). En Swift: una hoja a pantalla completa con los mismos datos.
import { api } from "../api.js";
import { inOnboarding, session } from "../app.js";
import { dots } from "../components.js";
import { html, ICON, iconSize } from "../dom.js";
import { categoryIcon } from "../icons.js";

let busy = false; // pidiéndolas o a la vista

// Solo en Inicio: quien abre un aviso o está apuntando un gasto las verá cuando vuelva.
const canShow = () => {
  const u = session.user;
  return !!(u && u.news && !inOnboarding() && !(u.onboarding && u.onboarding.tour) && (location.hash.slice(1) || "/") === "/");
};

export async function maybeNews() {
  if (busy || !canShow()) return;
  busy = true;
  try {
    const news = await api("/news");
    if (canShow()) await show(news);
  } catch {
    // sin conexión: la próxima vez
  } finally {
    busy = false;
  }
}

function show({ id, items }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = html(`
    <div class="novedades" role="dialog" aria-modal="true" aria-labelledby="novedades-titulo">
      <div class="noscroll">
        <span aria-hidden="true" style="display:flex;padding-left:8px">${dots(28, { ring: "var(--bg)" })}</span>
        <h1 id="novedades-titulo">Novedades<br>de Dipper</h1>
        <ul></ul>
      </div>
      <button type="button" class="btn btn-lima">Continuar</button>
    </div>
  `);
  el.querySelector("ul").append(
    ...items.map((x) => {
      const li = html(`<li><span class="ic-circle"></span><div><b></b><p></p></div></li>`);
      const ic = li.querySelector(".ic-circle");
      ic.style.background = x.color;
      ic.innerHTML = ICON[x.icon] ? iconSize(ICON[x.icon], 24) : categoryIcon(x.icon, 24);
      li.querySelector("b").textContent = x.title;
      li.querySelector("p").textContent = x.text;
      return li;
    })
  );
  document.getElementById("app").append(el);
  const ok = el.querySelector(".btn");
  ok.focus({ preventScroll: true });
  if (!still) {
    // Sube la pantalla y cada novedad entra detrás de la anterior.
    el.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.32,.72,0,1)" });
    [el.querySelector("h1"), ...el.querySelectorAll("li")].forEach((x, i) => {
      const o = { duration: 460, delay: 260 + i * 80, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" };
      x.animate([{ opacity: 0, translate: "0 26px" }, { opacity: 1, translate: "0 0" }], o);
      x.querySelector(".ic-circle")?.animate([{ scale: ".3", rotate: "-25deg" }, { scale: "1", rotate: "0deg" }], { ...o, duration: 560, easing: "cubic-bezier(.3,1.7,.5,1)" });
    });
  }
  return new Promise((done) =>
    ok.addEventListener(
      "click",
      () => {
        session.user = { ...session.user, news: false };
        api("/news", { seen: id }).catch(() => {}); // si no llega, volverán a salir: mejor eso que perderlas
        const end = () => {
          el.remove();
          done();
        };
        if (still) return end();
        el.style.pointerEvents = "none";
        el.animate([{ transform: "none" }, { transform: "translateY(102%)" }], { duration: 380, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" }).finished.then(end, end);
      },
      { once: true }
    )
  );
}
