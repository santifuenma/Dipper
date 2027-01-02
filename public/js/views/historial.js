// Pantalla "Historial": los pagos del mes en un solo sitio, con buscador (en todos los meses) y filtros. Abierta desde una
// tarjeta o categoría (?tarjeta= / ?categoria=, 0 = "sin") enseña solo los suyos.
import { onReturn, swr, api } from "../api.js";
import { queued } from "../cola.js";
import { cardSheet, dashedList, drawCompare, drawEuros, emptyNote, monthNav, movementGroups, tabBar, upcomingList } from "../components.js";
import { html, ICON, iconSize } from "../dom.js";
import { compareParts, euros, monthLabel, shiftMonth } from "../format.js";
import { appear, enterFrom, smooth } from "../suave.js";
import { view } from "./inicio.js";

// Al volver de un pago se sigue donde se estaba, con el mismo filtro.
const kept = { filter: "", month: null };

export function renderHistorial(params) {
  const only = params.has("tarjeta") ? "tarjeta=" + Number(params.get("tarjeta")) : params.has("categoria") ? "categoria=" + Number(params.get("categoria")) : "";
  const oneCategory = only.startsWith("categoria") && only !== "categoria=0";
  if (!only && kept.month !== view.month) kept.filter = "";
  let filter = only || kept.filter;

  const el = html(`
    <div class="screen historial">
      <div class="topbar">
        ${only ? `<a href="#/historial" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a><span data-title class="title"></span><span style="width:44px"></span>` : `<label class="field has-btn" hidden>
          ${ICON.search}
          <input data-search type="search" maxlength="60" autocomplete="off" enterkeyhint="search" aria-label="Buscar en todos los meses" placeholder="Buscar en cualquier mes">
          <button type="button" data-clear class="toggle">Quitar</button>
        </label>
        <button type="button" data-find class="round-btn" aria-label="Buscar en todos los meses">${ICON.search}</button>`}
      </div>
      <div class="cuerpo noscroll">
        <div data-sum data-sigue hidden>
          <div data-what class="que-es"></div>
          <div data-total class="euros"><span></span><em>€</em></div>
          <div data-compare class="frente" hidden><b></b><span></span></div>
        </div>
        <div data-filters hidden>
          <button type="button" data-cards class="chip" data-press><span data-ic></span><span data-t></span><span data-abre>${iconSize(ICON.chevron, 16)}</span></button>
          <button type="button" data-pending class="chip" data-press></button>
        </div>
        <div data-list></div>
        <div class="error" role="alert"></div>
      </div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const input = q("[data-search]");
  const count = (n) => `${n} ${n === 1 ? "pago" : "pagos"}`;
  let turn = 0; // solo se pinta la última respuesta pedida
  let latest = null;
  let month = null;
  let side = 0; // se acaba de pasar de mes: todo entra desde ese lado
  let total = null; // la última cifra que se vio

  // Qué es la cifra, la cifra en grande y, debajo, cómo va respecto al mes anterior.
  function sum(what, cents, compare = null) {
    if (total !== cents) drawEuros(q("[data-total]"), cents, "0,00", total ?? cents);
    total = cents;
    q("[data-what]").textContent = what;
    drawCompare(q("[data-compare]"), compare);
    q("[data-sum]").hidden = false;
  }
  function list(charges, data, how, empty, totals = true, upcoming = []) {
    if (!charges.length && !upcoming.length) q("[data-sum]").hidden = true; // ya lo dice la frase
    const wait = only || (input && input.value.trim()) ? null : waiting(data);
    q("[data-list]").replaceChildren(
      ...(wait ? [wait] : []),
      ...(upcoming.length ? [upcomingList(upcoming, data.categories, data.upcomingTotalCents)] : []),
      ...(charges.length ? [movementGroups(charges, { cats: data.categories, cards: data.cards, mode: how, totals })] : upcoming.length ? [] : [emptyNote(empty)])
    );
  }

  // Apuntados sin conexión: arriba, hasta que salgan. Al tocar uno se puede corregir o borrar.
  function waiting(data) {
    const items = queued();
    if (!items.length) return null;
    return dashedList(
      "Pendiente de enviar",
      items.map(({ key, body, error }) => {
        const cat = data.categories.find((c) => c.id === body.categoryId);
        return { href: "#/nuevo-gasto?cola=" + key, cat, name: body.concept || body.merchant || (cat ? cat.name : "Gasto"), sub: "Se enviará al volver la conexión", error, cents: body.amountCents };
      })
    );
  }

  // Dos filtros: una tarjeta (se elige en una hoja) y los que están sin categoría. Se usa uno u otro.
  function filters(data) {
    const pick = (id) => {
      filter = kept.filter = id;
      q(".cuerpo").scrollTop = 0;
      load();
    };
    const cards = data.cards.filter((k) => k.spentCents || "tarjeta=" + k.id === filter).map((k) => ({ ...k, id: "tarjeta=" + k.id, sub: euros(k.spentCents) }));
    if (data.noCardCents || filter === "tarjeta=0") cards.push({ id: "tarjeta=0", name: "Sin tarjeta", sub: euros(data.noCardCents), color: "var(--surface)" });
    const mine = cards.find((k) => k.id === filter);
    const b = q("[data-cards]");
    b.hidden = cards.length < 2 && !mine; // con una sola no hay nada que elegir
    b.className = mine ? "chip on papel" : "chip";
    b.querySelector("[data-ic]").replaceChildren(mine ? html(`<i style="background:${mine.color}"></i>`) : html(iconSize(ICON.card, 18)));
    b.querySelector("[data-t]").textContent = mine ? mine.name : "Todas las tarjetas";
    b.onclick = () => cardSheet([{ id: "", name: "Todas", sub: euros(data.totalCents), color: "var(--surface)" }, ...cards], mine ? filter : "", pick, undefined, { title: "¿Qué tarjeta?", cash: false });

    const p = q("[data-pending]");
    const on = filter === "categoria=0";
    p.hidden = !data.noCategoryCount;
    p.className = on ? "chip on papel" : "chip";
    p.setAttribute("aria-pressed", on ? "true" : "false");
    p.textContent = "Por revisar · " + data.noCategoryCount;
    p.onclick = () => pick(on ? "" : "categoria=0");
    q("[data-filters]").hidden = b.hidden && p.hidden;
  }

  // Pinta lo nuevo sin saltos. Al pasar de mes entra desde ese lado; con un filtro o al buscar, cada parte va a su sitio.
  const parts = () => ["[data-sum]", "[data-what]", "[data-compare]", "[data-filters]", "[data-list]"].map(q);
  function change(run) {
    const from = side;
    side = 0;
    if (!from) return smooth(q(".cuerpo"), parts(), run);
    run();
    enterFrom(from, parts().slice(1));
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
      // El último sin categoría ya la tiene: se vuelve a ver todo.
      if (!only && filter === "categoria=0" && data.noCategoryCount === 0) {
        filter = kept.filter = "";
        load();
        return;
      }
      change(() => drawMonth(data));
    });
  }

  function drawMonth(data) {
    if (only) {
      const n = Number(only.split("=")[1]);
      const mine = (only.startsWith("tarjeta") ? data.cards : data.categories).find((x) => x.id === n);
      q("[data-title]").textContent = mine ? mine.name : only.startsWith("tarjeta") ? "Sin tarjeta" : "Por revisar";
    } else {
      month.draw(data.month, latest);
      filters(data);
    }
    sum("Has gastado" + (only ? " en " + monthLabel(data.month) : ""), data.chargesTotalCents, filter ? null : compareParts(data));
    // Lo que falta por cobrarse va aparte, con su total: no está en la cifra de arriba.
    list(data.charges, data, oneCategory ? "card" : "category", `No hay pagos en ${monthLabel(data.month)}.`, true, data.upcoming || []);
  }

  async function runSearch(id, text) {
    const data = await api("/search?q=" + encodeURIComponent(text));
    if (id !== turn) return;
    change(() => {
      q("[data-filters]").hidden = true;
      sum(count(data.count) + " en todos los meses", data.totalCents);
      list(data.charges, data, "category", `No hay pagos con «${text}».`, false); // la lista se corta en 200: el total de un día podría faltar
    });
  }

  // Pinta lo que toque: lo buscado o el mes.
  function load() {
    const id = ++turn;
    const text = input ? input.value.trim() : "";
    q(".error").textContent = "";
    const work = text ? runSearch(id, text) : loadMonth(id);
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
      side = step;
      filter = kept.filter = "";
      load();
    });
    q(".topbar").prepend(month);
    el.append(tabBar("/historial"));
    // La lupa cambia el mes por el campo de buscar; Quitar lo deja como estaba.
    const searching = (on) => {
      q(".field").hidden = !on;
      month.hidden = q("[data-find]").hidden = on;
      for (const x of on ? [q(".field")] : [month, q("[data-find]")]) appear(x, 0);
    };
    q("[data-find]").addEventListener("click", () => {
      searching(true);
      input.focus();
    });
    // Buscador: se espera a que se deje de escribir.
    let timer = null;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(load, input.value.trim() ? 250 : 0);
    });
    input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
    q("[data-clear]").addEventListener("click", () => {
      clearTimeout(timer);
      input.value = "";
      searching(false);
      load();
    });
  }

  load();
  onReturn(el, () => !(input && input.value.trim()) && load());
  return el;
}

// Al salir de la cuenta no debe quedar nada de ella.
export function forgetHistorial() {
  Object.assign(kept, { filter: "", month: null });
}
