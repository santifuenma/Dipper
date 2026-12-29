// Pantalla "Historial": todos los pagos en un sitio. Como sección (barra de abajo) tiene buscador, filtros y dos vistas: el mes
// elegido o todos según llegan. Abierta desde una tarjeta o categoría (?tarjeta= / ?categoria=, 0 = "sin") enseña solo los suyos.
import { onReturn, swr, api } from "../api.js";
import { queued } from "../cola.js";
import { categoryIcon } from "../icons.js";
import { emptyNote, monthNav, movementGroups, tabBar } from "../components.js";
import { busy, html, ICON } from "../dom.js";
import { compareText, euros, monthLabel, shiftMonth } from "../format.js";
import { view } from "./inicio.js";

// Al volver de un pago se sigue donde se estaba: misma vista, mismo filtro y mismas páginas cargadas.
const kept = { mode: "mes", filter: "", month: null, all: null };

export function renderHistorial(params) {
  const only = params.has("tarjeta") ? "tarjeta=" + Number(params.get("tarjeta")) : params.has("categoria") ? "categoria=" + Number(params.get("categoria")) : "";
  const oneCategory = only.startsWith("categoria") && only !== "categoria=0";
  if (!only && kept.month !== view.month) kept.filter = "";
  let mode = only ? "mes" : kept.mode;
  let filter = only || kept.filter;

  const el = html(`
    <div class="screen">
      <div class="topbar fija">
        ${only ? `<a href="#/historial" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a><span data-title class="title"></span><span style="width:44px"></span>` : `<div data-left><span data-all-title class="title" hidden></span></div>
        <div class="par" role="group" aria-label="Qué pagos ver"><button type="button" data-mode="mes">Mes</button><button type="button" data-mode="todos">Todos</button></div>`}
      </div>
      ${only ? "" : `<label class="field has-btn" style="flex:none;height:48px;margin-top:8px">
        ${ICON.search}
        <input data-search type="search" maxlength="60" autocomplete="off" enterkeyhint="search" aria-label="Buscar en todos los meses" placeholder="Buscar en cualquier mes">
        <button type="button" data-clear class="toggle" hidden>Quitar</button>
      </label>
      <div data-chips class="noscroll" style="flex:none;display:flex;gap:8px;overflow-x:auto;margin:0 -20px;padding:12px 20px 0" hidden></div>`}
      <div style="flex:none;padding:14px 0 12px">
        <div data-sum style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0">
          <span data-count style="min-width:0;font-size:17px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
          <span data-total style="font-size:17px;font-weight:800;white-space:nowrap"></span>
        </div>
        <div data-note hidden style="margin:2px 0 0;font-size:14px;font-weight:600;color:var(--muted)"></div>
        <div data-list></div>
        <button type="button" data-more class="btn btn-white" style="margin-top:14px" hidden>Ver más antiguos</button>
        <div class="error" role="alert"></div>
      </div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const input = q("[data-search]");
  const more = q("[data-more]");
  const count = (n) => `${n} ${n === 1 ? "pago" : "pagos"}`;
  let turn = 0; // solo se pinta la última respuesta pedida
  let latest = null;
  let month = null;

  function note(text) {
    q("[data-note]").textContent = text;
    q("[data-note]").hidden = !text;
  }
  function list(charges, data, how, empty) {
    const wait = only || (input && input.value.trim()) ? null : waiting(data);
    q("[data-list]").replaceChildren(...(wait ? [wait] : []), charges.length ? movementGroups(charges, { cats: data.categories, cards: data.cards, mode: how }) : emptyNote(empty));
  }

  // Apuntados sin conexión: arriba, hasta que salgan. Al tocar uno se puede corregir o borrar.
  function waiting(data) {
    const items = queued();
    if (!items.length) return null;
    const box = html(`<div style="margin-top:10px"><div class="label" style="margin-bottom:6px">Pendiente de enviar</div><div data-rows class="card-box grupo" style="border-style:dashed;border-color:var(--line-dash);border-radius:20px"></div></div>`);
    box.querySelector("[data-rows]").append(
      ...items.map(({ key, body, error }) => {
        const cat = data.categories.find((c) => c.id === body.categoryId);
        const a = html(`<a data-press><span data-ic class="ic-circle"></span><span style="flex:1;min-width:0"><span data-n style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><span data-s style="display:block;font-size:13px;font-weight:500;color:var(--muted)"></span></span><span data-a style="font-size:17px;font-weight:800;white-space:nowrap"></span></a>`);
        a.href = "#/nuevo-gasto?cola=" + key;
        if (cat) {
          a.querySelector("[data-ic]").style.background = cat.color;
          a.querySelector("[data-ic]").innerHTML = categoryIcon(cat.icon, 20);
        } else a.querySelector("[data-ic]").innerHTML = ICON.alert;
        a.querySelector("[data-n]").textContent = body.merchant || (cat ? cat.name : "Gasto");
        a.querySelector("[data-s]").textContent = error || "Se enviará al volver la conexión";
        if (error) a.querySelector("[data-s]").style.color = "var(--danger)";
        a.querySelector("[data-a]").textContent = euros(body.amountCents);
        return a;
      })
    );
    return box;
  }

  function chips(data) {
    const opts = [{ id: "", label: "Todo" }];
    if (data.pendingCents) opts.push({ id: "categoria=0", label: "Por revisar", cents: data.pendingCents, dash: true });
    for (const k of data.cards) if (k.spentCents) opts.push({ id: "tarjeta=" + k.id, label: k.name, cents: k.spentCents, color: k.color });
    if (data.noCardCents) opts.push({ id: "tarjeta=0", label: "Sin tarjeta", cents: data.noCardCents, color: "var(--surface)" });
    // Con un solo grupo no hay nada que elegir (salvo que ya se esté filtrando).
    q("[data-chips]").hidden = opts.length < 3 && !filter;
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
          filter = kept.filter = o.id;
          load();
        });
        return b;
      })
    );
  }

  function loadMonth(id) {
    // El mes en marcha se pide como "/month", igual que Inicio, para aprovechar lo ya cargado.
    const m = view.month && view.month !== view.current ? view.month : "";
    const path = "/month" + (m || filter ? "?" + [m && "month=" + m, filter].filter(Boolean).join("&") : "");
    return swr(path, (data) => {
      if (id !== turn) return;
      view.current = data.current;
      view.month = kept.month = data.month;
      latest = data.latest;
      if (only) {
        const n = Number(only.split("=")[1]);
        const mine = (only.startsWith("tarjeta") ? data.cards : data.categories).find((x) => x.id === n);
        q("[data-title]").textContent = mine ? mine.name : only.startsWith("tarjeta") ? "Sin tarjeta" : "Por revisar";
      } else {
        month.draw(data.month, latest);
        chips(data);
      }
      q("[data-count]").textContent = (only ? monthLabel(data.month) + " · " : "") + count(data.charges.length);
      q("[data-total]").textContent = euros(data.chargesTotalCents);
      note(filter ? "" : compareText(data));
      list(data.charges, data, oneCategory ? "card" : "category", "No hay pagos este mes.");
    });
  }

  function drawAll(id) {
    if (id !== turn) return;
    const { shown, data } = kept.all;
    more.hidden = !data.next;
    list(shown, data, "history", "Aún no hay pagos registrados.");
  }
  function loadAll(id) {
    note("Primero los últimos que llegaron");
    const pages = kept.all && kept.all.shown.length > 100 ? kept.all : null;
    if (pages) drawAll(id);
    return swr("/history", (data) => {
      if (id !== turn) return;
      // Con más páginas ya abiertas se renueva solo la primera.
      const last = data.charges.at(-1);
      const at = pages && last ? pages.shown.findIndex((c) => c.id === last.id) : -1;
      kept.all = at >= 0 ? { shown: [...data.charges, ...pages.shown.slice(at + 1)], data: { ...data, next: pages.data.next } } : { shown: data.charges, data };
      drawAll(id);
    });
  }
  more.addEventListener("click", async () => {
    const id = turn;
    busy(more, true);
    try {
      const data = await api("/history?antes=" + kept.all.data.next);
      const top = el.scrollTop;
      kept.all = { shown: [...kept.all.shown, ...data.charges], data };
      drawAll(id);
      el.scrollTop = top;
    } catch (err) {
      q(".error").textContent = err.message;
    } finally {
      busy(more, false);
    }
  });

  async function runSearch(id, text) {
    const data = await api("/search?q=" + encodeURIComponent(text));
    if (id !== turn) return;
    q("[data-count]").textContent = count(data.count);
    q("[data-total]").textContent = euros(data.totalCents);
    q("[data-sum]").hidden = false;
    note("En todos los meses");
    list(data.charges, data, "category", `No hay pagos con «${text}».`);
  }

  // Pinta lo que toque: lo buscado, el mes o todos.
  function load() {
    const id = ++turn;
    const text = input ? input.value.trim() : "";
    q(".error").textContent = "";
    more.hidden = true;
    if (!only) {
      // Con un mes a la vista, su selector; si no, qué se está viendo.
      const whole = !!text || mode === "todos";
      month.hidden = whole;
      q("[data-all-title]").hidden = !whole;
      q("[data-all-title]").textContent = text ? "Resultados" : "Todos los pagos";
      q(".par").style.visibility = text ? "hidden" : "";
      for (const b of el.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", b.dataset.mode === mode ? "true" : "false");
      q("[data-clear]").hidden = !input.value;
      if (text || mode === "todos") q("[data-chips]").hidden = true;
    }
    q("[data-sum]").hidden = !text && mode === "todos";
    const work = text ? runSearch(id, text) : mode === "todos" ? loadAll(id) : loadMonth(id);
    return work.catch((err) => {
      if (id !== turn) return;
      q(".error").textContent = err.message;
      // Sin conexión, al menos lo que está por enviar (y lo que ya se estuviera viendo).
      if (!err.offline || only || text || q("[data-list]").children.length) return;
      api("/charges/new")
        .catch(() => ({ categories: [] }))
        .then((d) => id === turn && q("[data-list]").replaceChildren(...[waiting(d)].filter(Boolean)));
    });
  }

  if (!only) {
    el.classList.add("seccion");
    month = monthNav((step) => {
      view.month = shiftMonth(view.month, step);
      filter = kept.filter = "";
      load();
    });
    q("[data-left]").prepend(month);
    el.append(tabBar("/historial"));
    const setMode = (m) => {
      mode = kept.mode = m;
      input.value = "";
      el.scrollTop = 0;
      load();
    };
    for (const b of el.querySelectorAll("[data-mode]")) b.addEventListener("click", () => setMode(b.dataset.mode));
    // Buscador: se espera a que se deje de escribir.
    let timer = null;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(load, input.value.trim() ? 250 : 0);
    });
    input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
    q("[data-clear]").addEventListener("click", () => {
      input.value = "";
      load();
    });
  }

  load();
  onReturn(el, () => !(input && input.value.trim()) && load());
  return el;
}

// Al salir de la cuenta no debe quedar nada de ella.
export function forgetHistorial() {
  Object.assign(kept, { mode: "mes", filter: "", month: null, all: null });
}
