// Pantalla "Categorías" (Ajustes › Categorías): tocar una la edita; deslizarla deja ver Editar y Borrar.
import { api, onReturn } from "../api.js";
import { busy, html, ICON } from "../dom.js";
import { eurosInt, monthLabel } from "../format.js";
import { categoryIcon } from "../icons.js";
import { endCategorySheet, listScreen, swipeList, swipeRow } from "../components.js";

// Categorías: igual que Tarjetas. Una con pagos se puede terminar (deja de salir desde un mes) o borrar (vuelven a Por revisar).
// Las terminadas van debajo de "Añadir categoría", con Recuperar.
export function renderCategorias() {
  const el = listScreen("Categorías", "#/categoria", "Añadir categoría");
  const list = el.querySelector("[data-list]");
  const error = el.querySelector(".error");
  const rows = swipeList(el, list);
  const ended = html(`<div hidden style="flex:none;margin:24px 0 16px"><div class="label" style="margin-bottom:8px">Terminadas</div><div data-e style="display:flex;flex-direction:column;gap:10px"></div></div>`);
  el.append(ended);
  function endedRow(c) {
    const r = html(`
      <div class="card-box" style="padding:10px 12px;display:flex;align-items:center;gap:12px">
        <a data-press style="flex:1;min-width:0;display:flex;align-items:center;gap:12px">
          <span data-ic class="ic-circle"></span>
          <span style="flex:1;min-width:0">
            <span data-name style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
            <span data-sub style="display:block;font-size:13px;font-weight:500;color:var(--muted)"></span>
          </span>
        </a>
        <button type="button" data-back-on class="chip">Recuperar</button>
      </div>
    `);
    r.querySelector("a").href = "#/categoria?id=" + c.id;
    const ic = r.querySelector("[data-ic]");
    ic.style.background = c.color;
    ic.innerHTML = categoryIcon(c.icon, 20);
    r.querySelector("[data-name]").textContent = c.name;
    r.querySelector("[data-sub]").textContent = `hasta ${monthLabel(c.lastMonth)}` + (c.lastSpentCents > 0 ? ` · ${eurosInt(c.lastSpentCents)} €` : "");
    const b = r.querySelector("button");
    b.setAttribute("aria-label", "Recuperar " + c.name);
    b.addEventListener("click", async () => {
      busy(b, true);
      error.textContent = "";
      try {
        await api(`/categories/${c.id}/restore`, {});
        load();
      } catch (err) {
        error.textContent = err.message;
        busy(b, false);
      }
    });
    return r;
  }

  const load = () => api("/categories")
    .then(({ categories }) => {
      ended.hidden = !categories.some((c) => c.lastMonth);
      ended.querySelector("[data-e]").replaceChildren(...categories.filter((c) => c.lastMonth).map(endedRow));
      rows.splice(0, rows.length, ...categories.filter((c) => !c.lastMonth).map((c) => {
        const a = html(`
          <a data-press class="card-box" style="padding:10px 12px;display:flex;align-items:center;gap:12px">
            <span data-ic class="ic-circle"></span>
            <span data-name style="flex:1;min-width:0;font-size:16px;font-weight:700"></span>
            <span style="flex:none;display:flex">${ICON.chevron}</span>
          </a>
        `);
        a.href = "#/categoria?id=" + c.id;
        const ic = a.querySelector("[data-ic]");
        ic.style.background = c.color;
        ic.innerHTML = categoryIcon(c.icon, 20);
        a.querySelector("[data-name]").textContent = c.name;
        return swipeRow(a, {
          editHref: "#/categoria?id=" + c.id,
          onAsk: c.charges ? () => endCategorySheet(c, load) : null,
          onDelete: () => {
            error.textContent = "";
            return api(`/categories/${c.id}/delete`, {});
          },
          onError: (err) => (error.textContent = err.message),
        });
      }));
      list.replaceChildren(...rows);
    })
    .catch((err) => (error.textContent = err.message));
  load();
  onReturn(el, load);
  return el;
}
