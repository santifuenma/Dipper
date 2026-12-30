// Pantalla "Gastos fijos" (Ajustes y Presupuesto): los que se apuntan solos cada mes, en un calendario y en lista. Se crean en
// Nuevo gasto con "Cada mes".
import { api } from "../api.js";
import { drawEuros, emptyNote, swipeList, swipeRow } from "../components.js";
import { html, ICON } from "../dom.js";
import { euros, monthLabel, nameOf } from "../format.js";
import { categoryIcon } from "../icons.js";

export function renderFijos() {
  const el = html(`
    <div class="screen fijos">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Gastos fijos</span>
        <span style="width:44px"></span>
      </div>
      <div data-all hidden>
        <div data-total class="euros"><span></span><em>€</em></div>
        <div data-what>cada mes</div>
        <div data-cal class="card-box" role="group"></div>
      </div>
      <div data-list class="noscroll"></div>
      <div class="error" role="alert"></div>
      <a href="#/nuevo-gasto?repetir=1" data-press class="btn btn-lima">Añadir gasto fijo</a>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const list = q("[data-list]");
  const error = q(".error");
  const rows = swipeList(el, list);
  let data;
  let items = [];
  let picked = null; // día tocado en el calendario

  const title = (f) => nameOf({ concept: f.concept, merchant: f.name });
  const cat = (f) => data.categories.find((c) => c.id === f.categoryId);

  function draw() {
    q("[data-all]").hidden = !items.length;
    if (!items.length) return list.replaceChildren(emptyNote("Alquiler, recibos, gimnasio… Se apuntan solos cada mes en su día."));
    drawEuros(q("[data-total]"), items.reduce((a, f) => a + f.amountCents, 0), "0,00");
    drawDays();
  }

  // El mes de ahora: con el color de su categoría, los días en que se cobra algo.
  function drawDays() {
    const { days, firstWeekday, today, month } = data.calendar;
    const cal = q("[data-cal]");
    cal.setAttribute("aria-label", monthLabel(month));
    cal.replaceChildren(...[..."LMXJVSD"].map((d) => html(`<small aria-hidden="true">${d}</small>`)));
    for (let d = 1; d <= days; d++) {
      const mine = items.filter((f) => f.monthDay === d);
      const cell = document.createElement(mine.length ? "button" : "span");
      cell.textContent = d;
      if (d === 1) cell.style.gridColumnStart = firstWeekday + 1;
      if (d === today) cell.className = "hoy";
      if (mine.length) {
        const color = mine.map(cat).find(Boolean)?.color;
        cell.type = "button";
        cell.classList.add(color ? "papel" : "sin");
        if (color) cell.style.background = color;
        cell.setAttribute("aria-label", `Día ${d}, ${mine.map((f) => title(f)).join(" y ")}`);
        cell.setAttribute("aria-pressed", picked === d ? "true" : "false");
        cell.addEventListener("click", () => pick(picked === d ? null : d));
      }
      cal.append(cell);
    }
  }

  // Tocar un día señala abajo lo que se cobra ese día.
  function pick(day) {
    picked = day;
    for (const b of el.querySelectorAll("[data-cal] > button")) b.setAttribute("aria-pressed", String(Number(b.textContent) === day));
    let first = null;
    for (const r of rows) {
      const on = r.isConnected && r.fixed.monthDay === day; // las borradas ya no están
      r.classList.toggle("on", on);
      if (on && !first) first = r;
    }
    if (first) list.scrollTo({ top: first.offsetTop - list.offsetTop - 8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function row(f) {
    const c = cat(f);
    const a = html(`
      <a>
        <span data-ic class="ic-circle"></span>
        <span data-n><b></b><small></small></span>
        <strong></strong>
      </a>
    `);
    a.href = "#/nuevo-gasto?fijo=" + f.id;
    const ic = a.querySelector("[data-ic]");
    if (c) ic.style.background = c.color;
    else ic.classList.add("sin");
    ic.innerHTML = c ? categoryIcon(c.icon, 20) : ICON.alert;
    a.querySelector("b").textContent = title(f);
    a.querySelector("small").textContent = "El día " + f.day + (f.endMonth ? " · hasta " + monthLabel(f.endMonth) : "");
    a.querySelector("strong").textContent = euros(f.amountCents);
    const r = swipeRow(a, {
      editHref: a.href,
      onDelete: async () => {
        error.textContent = "";
        await api(`/fixed/${f.id}/delete`, {});
        items = items.filter((x) => x !== f);
        if (items.length) draw();
        else setTimeout(draw, 600); // cuando la fila termina de irse
      },
      onError: (err) => (error.textContent = err.message),
    });
    r.fixed = f;
    return r;
  }

  api("/fixed")
    .then((d) => {
      data = d;
      items = d.items;
      rows.push(...items.map(row));
      const box = html(`<div class="card-box"></div>`);
      box.append(...rows);
      list.replaceChildren(box);
      draw();
    })
    .catch((err) => (error.textContent = err.message));
  return el;
}
