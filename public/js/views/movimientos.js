// Pantalla "Movimientos": todos los pagos del mes (o de una tarjeta o categoría) y el buscador, que mira en todos los meses.
import { onReturn, swr, api } from "../api.js";
import { emptyNote, movementGroups } from "../components.js";
import { html, ICON } from "../dom.js";
import { compareText, euros, monthLabel } from "../format.js";
import { view } from "./inicio.js";

const idOf = (params, name) => (params.has(name) ? Number(params.get(name)) : null);

export function renderMovimientos(params) {
  const catId = idOf(params, "categoria");
  // Lo que se está viendo del mes: null = todo; { tarjeta } o { categoria }, con 0 = "sin".
  let filter = params.has("tarjeta") ? "tarjeta=" + idOf(params, "tarjeta") : catId !== null ? "categoria=" + catId : "";
  const oneCategory = catId > 0;

  const el = html(`
    <div class="screen" style="padding-bottom:0">
      <div class="topbar fija">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Movimientos</span>
        <span data-month style="min-width:44px;text-align:right;font-size:14px;font-weight:700;color:var(--muted)"></span>
      </div>
      <div style="flex:none;display:flex;align-items:center;gap:8px;margin-top:8px">
      <label class="field has-btn" style="flex:1;min-width:0;height:48px">
        ${ICON.search}
        <input data-search type="search" maxlength="60" autocomplete="off" enterkeyhint="search" aria-label="Buscar en todos los meses" placeholder="Buscar en cualquier mes">
        <button type="button" data-clear class="toggle" hidden>Quitar</button>
      </label>
      <a href="#/historial" data-press aria-label="Historial: por orden de llegada" class="round-btn" style="flex:none;width:48px;height:48px">${ICON.clock}</a>
      </div>
      <div data-chips class="noscroll" style="flex:none;display:flex;gap:8px;overflow-x:auto;margin:0 -20px;padding:12px 20px 2px" hidden></div>
      <div style="padding:12px 0 max(16px, env(safe-area-inset-bottom))">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0 4px">
          <span data-filter style="min-width:0;font-size:17px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
          <span data-total style="font-size:17px;font-weight:800;white-space:nowrap"></span>
        </div>
        <div data-compare hidden style="margin:2px 4px 0;font-size:14px;font-weight:600;color:var(--muted)"></div>
        <div data-list></div>
        <div class="error" role="alert"></div>
      </div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const input = q("[data-search]");
  const count = (n) => `${n} ${n === 1 ? "pago" : "pagos"}`;
  let turn = 0; // solo se pinta la última respuesta pedida

  function chips(data) {
    const opts = [{ id: "", label: "Todo" }];
    for (const k of data.cards) if (k.spentCents) opts.push({ id: "tarjeta=" + k.id, label: k.name, cents: k.spentCents, color: k.color });
    if (data.noCardCents) opts.push({ id: "tarjeta=0", label: "Sin tarjeta", cents: data.noCardCents, color: "var(--surface)" });
    if (data.pendingCents) opts.push({ id: "categoria=0", label: "Por revisar", cents: data.pendingCents, dash: true });
    // Con un solo grupo no hay nada que elegir (salvo que ya se esté filtrando).
    q("[data-chips]").hidden = oneCategory || (opts.length < 3 && !filter);
    q("[data-chips]").replaceChildren(
      ...opts.map((o) => {
        const on = o.id === filter;
        const b = html(`<button type="button" class="chip" style="display:flex;align-items:center;gap:7px"><span data-dot aria-hidden="true" style="flex:none;width:10px;height:10px;border-radius:50%;box-sizing:border-box;border:1px solid var(--line)"></span><span data-t></span></button>`);
        const dot = b.querySelector("[data-dot]");
        if (!o.color) dot.remove();
        else dot.style.background = o.color;
        if (o.dash) b.classList.add("sug");
        b.classList.toggle("on", on);
        if (on) b.style.background = "#CDF56B";
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.querySelector("[data-t]").textContent = o.label + (o.cents === undefined ? "" : " · " + euros(o.cents));
        b.addEventListener("click", () => {
          filter = o.id;
          loadMonth();
        });
        return b;
      })
    );
  }

  function paint(title, list, total, data, mode, empty) {
    q("[data-filter]").textContent = `${title} · ${count(list.count ?? list.length)}`;
    q("[data-total]").textContent = euros(total);
    q("[data-list]").replaceChildren(list.length ? movementGroups(list, { cats: data.categories, cards: data.cards, mode }) : emptyNote(empty));
  }

  function loadMonth() {
    const id = ++turn;
    q(".error").textContent = "";
    return swr(`/month?month=${view.month || ""}${filter ? "&" + filter : ""}`, (data) => {
      if (id !== turn) return;
      q("[data-month]").textContent = monthLabel(data.month);
      q("[data-month]").hidden = false;
      chips(data);
      const n = Number(filter.split("=")[1]);
      const title = !filter
        ? "Todo"
        : filter.startsWith("tarjeta")
          ? n ? data.cards.find((k) => k.id === n)?.name || "Tarjeta" : "Sin tarjeta"
          : n ? data.categories.find((c) => c.id === n)?.name || "Categoría" : "Por revisar";
      const cmp = filter ? "" : compareText(data);
      q("[data-compare]").textContent = cmp;
      q("[data-compare]").hidden = !cmp;
      paint(title, data.charges, data.chargesTotalCents, data, oneCategory ? "card" : "category", "No hay pagos este mes.");
    }).catch((err) => id === turn && (q(".error").textContent = err.message));
  }

  // Buscador: se espera a que se deje de escribir.
  let timer = null;
  async function runSearch() {
    const text = input.value.trim();
    q("[data-clear]").hidden = !input.value;
    if (!text) return loadMonth();
    const id = ++turn;
    try {
      const data = await api("/search?q=" + encodeURIComponent(text));
      if (id !== turn) return;
      q(".error").textContent = "";
      q("[data-chips]").hidden = true;
      q("[data-compare]").hidden = true;
      q("[data-month]").textContent = "todos";
      const list = data.charges;
      list.count = data.count;
      paint("Encontrados", list, data.totalCents, data, "category", `Nada con «${text}».`);
    } catch (err) {
      if (id === turn) q(".error").textContent = err.message;
    }
  }
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(runSearch, input.value.trim() ? 250 : 0);
  });
  input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
  q("[data-clear]").addEventListener("click", () => {
    input.value = "";
    runSearch();
  });

  loadMonth();
  onReturn(el, () => !input.value.trim() && loadMonth());
  return el;
}
