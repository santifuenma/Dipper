// Pantalla "Gastos fijos" (Ajustes): los que se apuntan solos cada mes. Se crean en Nuevo gasto con "Cada mes".
import { api } from "../api.js";
import { emptyNote, listScreen, swipeList, swipeRow } from "../components.js";
import { html, ICON } from "../dom.js";
import { dayFull, euros } from "../format.js";
import { categoryIcon } from "../icons.js";

export function renderFijos() {
  const el = listScreen("Gastos fijos", "#/nuevo-gasto?repetir=1", "Añadir gasto fijo");
  const list = el.querySelector("[data-list]");
  const error = el.querySelector(".error");
  const rows = swipeList(el, list);
  const head = html(`<div style="margin:0 4px 2px;display:flex;justify-content:space-between;align-items:baseline;font-size:17px;font-weight:800"><span>Al mes</span><span data-total></span></div>`);
  api("/fixed")
    .then((data) => {
      if (!data.items.length) return list.replaceChildren(emptyNote("Alquiler, recibos, gimnasio… Se apuntan solos cada mes en su día."));
      let total = data.totalCents;
      const drawTotal = () => (head.querySelector("[data-total]").textContent = euros(total));
      drawTotal();
      rows.push(
        ...data.items.map((f) => {
          const cat = data.categories.find((c) => c.id === f.categoryId);
          const a = html(`
            <a data-press class="card-box" style="padding:10px 12px;display:flex;align-items:center;gap:12px">
              <span data-ic class="ic-circle" style="box-sizing:border-box"></span>
              <span style="flex:1;min-width:0">
                <span data-name style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
                <span data-sub style="display:block;font-size:13px;font-weight:500;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
              </span>
              <span data-amount style="flex:none;font-size:17px;font-weight:800"></span>
            </a>
          `);
          a.href = "#/nuevo-gasto?fijo=" + f.id;
          const ic = a.querySelector("[data-ic]");
          if (cat) {
            ic.style.background = cat.color;
            ic.innerHTML = categoryIcon(cat.icon, 20);
          } else {
            ic.style.border = "1.5px dashed var(--line-dash)";
            ic.innerHTML = ICON.alert;
          }
          a.querySelector("[data-name]").textContent = f.name;
          a.querySelector("[data-sub]").textContent = `Día ${f.day} · próximo ${dayFull(f.nextAt).toLowerCase()}`;
          a.querySelector("[data-amount]").textContent = euros(f.amountCents);
          return swipeRow(a, {
            editHref: a.href,
            onDelete: async () => {
              error.textContent = "";
              await api(`/fixed/${f.id}/delete`, {});
              total -= f.amountCents;
              drawTotal();
            },
            onError: (err) => (error.textContent = err.message),
          });
        })
      );
      list.replaceChildren(head, ...rows);
    })
    .catch((err) => (error.textContent = err.message));
  return el;
}
