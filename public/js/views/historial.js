// Pantalla "Historial": los pagos en el orden en que se registraron, con dónde quedaron. Tocar uno abre su Pago.
import { api, onReturn, swr } from "../api.js";
import { emptyNote, movementGroups } from "../components.js";
import { busy, html, ICON } from "../dom.js";

export function renderHistorial() {
  const el = html(`
    <div class="screen" style="padding-bottom:0">
      <div class="topbar fija">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Historial</span>
        <span style="width:44px"></span>
      </div>
      <div style="padding:8px 0 max(16px, env(safe-area-inset-bottom))">
        <div style="margin:0 4px;font-size:13px;font-weight:600;color:var(--muted)">Todos los pagos, por orden de llegada</div>
        <div data-list></div>
        <button type="button" data-more class="btn btn-white" style="margin-top:14px" hidden>Ver más antiguos</button>
        <div class="error" role="alert"></div>
      </div>
    </div>
  `);

  const more = el.querySelector("[data-more]");
  let shown = [];
  let next = null;
  function draw(data) {
    next = data.next;
    more.hidden = !next;
    el.querySelector("[data-list]").replaceChildren(
      shown.length ? movementGroups(shown, { cats: data.categories, cards: data.cards, mode: "history" }) : emptyNote("Aún no hay pagos registrados.")
    );
  }

  more.addEventListener("click", async () => {
    busy(more, true);
    try {
      const data = await api("/history?antes=" + next);
      const top = el.scrollTop;
      shown = [...shown, ...data.charges];
      draw(data);
      el.scrollTop = top;
    } catch (err) {
      el.querySelector(".error").textContent = err.message;
    } finally {
      busy(more, false);
    }
  });

  const load = () => swr("/history", (data) => {
      shown = data.charges;
      draw(data);
    })
    .catch((err) => (el.querySelector(".error").textContent = err.message));

  load();
  onReturn(el, load);
  return el;
}
