// Pantalla "Comercios recordados" (Ajustes): los que Dipper coloca solos. Tocar uno cambia su categoría; deslizarlo, también lo olvida.
import { api } from "../api.js";
import { emptyNote, openSheet, swipeList, swipeRow } from "../components.js";
import { html, ICON } from "../dom.js";
import { categoryIcon } from "../icons.js";

export function renderComercios() {
  const el = html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/ajustes" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Comercios recordados</span>
        <span style="width:44px"></span>
      </div>
      <div style="flex:none;margin:8px 4px 0;font-size:15px;font-weight:500;line-height:1.35;color:var(--muted)">Sus pagos van solos a su categoría. Tócalo para cambiarla; deslízalo para olvidarlo.</div>
      <div data-list class="noscroll" style="flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:12px -20px 0;padding:0 20px 4px;display:flex;flex-direction:column;gap:8px"></div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const list = el.querySelector("[data-list]");
  const error = el.querySelector(".error");
  const rows = swipeList(el, list);
  let categories = [];

  function change(m, draw) {
    const { sheet, close } = openSheet(m.name, "¿A qué categoría van sus próximos pagos? Los que ya tienes no se mueven.");
    const box = html(`<div><div data-cats class="chips-fill noscroll" style="margin-top:16px;max-height:40dvh;overflow-y:auto;padding:3px 1px"></div><div class="error" role="alert" style="margin-top:10px"></div></div>`);
    box.querySelector("[data-cats]").append(
      ...categories.map((c) => {
        const b = document.createElement("button");
        const on = c.id === m.categoryId;
        b.type = "button";
        b.className = "chip" + (on ? " on" : "");
        b.setAttribute("aria-pressed", on ? "true" : "false");
        if (on) b.style.background = c.color;
        b.textContent = c.name;
        b.addEventListener("click", async () => {
          try {
            await api("/remembered", { key: m.key, categoryId: c.id });
            m.categoryId = c.id;
            draw();
            close();
          } catch (err) {
            box.querySelector(".error").textContent = err.message;
          }
        });
        return b;
      })
    );
    sheet.append(box);
  }

  const empty = () => list.replaceChildren(emptyNote("Aún no hay ninguno. Al confirmar un pago con «Recordar este comercio» aparecerá aquí."));

  api("/remembered")
    .then((data) => {
      categories = data.categories;
      let left = data.merchants.length;
      if (!left) return empty();
      rows.push(
        ...data.merchants.map((m) => {
          const a = html(`
            <button type="button" class="card-box" style="width:100%;padding:10px 12px;display:flex;align-items:center;gap:12px;text-align:left;color:var(--ink);cursor:pointer">
              <span data-ic class="ic-circle"></span>
              <span style="flex:1;min-width:0">
                <span data-name style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
                <span data-sub style="display:block;font-size:13px;font-weight:500;color:var(--muted)"></span>
              </span>
              <span style="flex:none;display:flex">${ICON.chevron}</span>
            </button>
          `);
          a.querySelector("[data-name]").textContent = m.name;
          const draw = () => {
            const c = categories.find((x) => x.id === m.categoryId);
            a.querySelector("[data-ic]").style.background = c.color;
            a.querySelector("[data-ic]").innerHTML = categoryIcon(c.icon, 20);
            a.querySelector("[data-sub]").textContent = `${c.name} · ${m.payments} ${m.payments === 1 ? "pago" : "pagos"}`;
          };
          draw();
          const row = swipeRow(a, {
            onEdit: () => change(m, draw),
            onDelete: async () => {
              error.textContent = "";
              await api("/remembered", { key: m.key, categoryId: null });
              if (!--left) setTimeout(empty, 400);
            },
            onError: (err) => (error.textContent = err.message),
          });
          a.addEventListener("click", (e) => {
            if (!e.defaultPrevented) change(m, draw);
          });
          return row;
        })
      );
      list.replaceChildren(...rows);
    })
    .catch((err) => (error.textContent = err.message));
  return el;
}
