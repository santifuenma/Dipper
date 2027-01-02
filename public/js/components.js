// Piezas compartidas entre Inicio, Tarjeta, Categoría y Movimientos.
import { scroller } from "./nav.js";
import { enablePush } from "./push.js";
import { api, changed, prefetch } from "./api.js";
import { busy, html, ICON, iconSize } from "./dom.js";
import { calcCents, isSum, pressKey, sumShown } from "./cuentas.js";
import { writeIn } from "./teclado.js";
import { dateText, dayKey, dayOfMonth, dayTitle, euros, eurosInt, inMonth, leftShown, monthKey, monthLabel, monthTitle, nameOf, placeOf, shiftMonth, timeOf, typedAmount } from "./format.js";
import { CATEGORY_COLORS, CATEGORY_ICONS, categoryIcon, paintCard } from "./icons.js";

// Agrupa pagos (ya ordenados del más reciente al más antiguo) por día.
export function groupByDay(charges) {
  const groups = [];
  for (const c of charges) {
    const k = dayKey(c.occurredAt);
    let g = groups[groups.length - 1];
    if (!g || g.key !== k) {
      g = { key: k, label: dayTitle(c.occurredAt), rows: [] };
      groups.push(g);
    }
    g.rows.push(c);
  }
  return groups;
}

// Lista de movimientos agrupada por día (estilo Tarjeta.dc.html / Categoria.dc.html).
// mode "category": icono de categoría + "Categoría · hora". mode "card": punto de tarjeta + "hora · ···· 1234".
// totals: junto al día, lo gastado en él (si hubo más de un pago).
// Barra de abajo: las cuatro secciones (la activa, con su nombre dentro de la burbuja) y el + fuera, a la derecha. Va dentro de cada sección, así que las pantallas de
// detalle y las hojas la tapan. onAgain: qué hacer al tocar la sección en la que ya se está (además de subir arriba).
export function tabBar(active, onAgain) {
  const TABS = [["/", "Inicio", ICON.home, "#CDB6FF"], ["/historial", "Historial", ICON.list, "#FFC93C"], ["/comparar", "Comparar", ICON.bars, "#A9D8FF"], ["/presupuesto", "Presupuesto", ICON.sliders, "#98EBC6"]];
  const nav = html(`<nav class="tabs" aria-label="Secciones"><div></div><a href="#/nuevo-gasto" data-press class="tab-mas papel" aria-label="Añadir gasto">${iconSize(ICON.plus, 28)}</a></nav>`);
  nav.firstElementChild.append(
    ...TABS.map(([path, name, icon, color]) => {
      const a = html(`<a class="tab" data-press aria-label="${name}">${icon}</a>`);
      a.href = "#" + path;
      if (path === active) {
        a.setAttribute("aria-current", "page");
        // La burbuja de color que se desliza entre secciones, con el nombre dentro (ver slideTabs en nav.js).
        a.classList.add("papel");
        a.prepend(html(`<i class="tab-luz" style="background:${color}"></i>`));
        a.append(html(`<span>${name}</span>`));
        a.addEventListener("click", () => {
          scroller(nav.closest(".screen")).scrollTo({ top: 0, behavior: "smooth" });
          if (onAgain) onAgain();
        });
      }
      return a;
    })
  );
  return nav;
}

// Selector de mes, siempre arriba a la izquierda: ‹ diciembre ›. draw(mes, último mes al que se puede ir).
export function monthNav(onStep) {
  const el = html(`
    <div style="display:flex;align-items:center;gap:2px">
      <button type="button" data-prev class="icon-btn" aria-label="Mes anterior">${ICON.back}</button>
      <span data-month class="title" aria-live="polite" style="white-space:nowrap"></span>
      <button type="button" data-next class="icon-btn" style="margin-left:0" aria-label="Mes siguiente">${ICON.forward}</button>
    </div>
  `);
  const next = el.querySelector("[data-next]");
  el.querySelector("[data-prev]").addEventListener("click", () => onStep(-1));
  next.addEventListener("click", () => onStep(1));
  el.draw = (month, last) => {
    const [name, year] = monthTitle(month).split(" ");
    el.querySelector("[data-month]").textContent = year ? name.slice(0, 3) + " " + year : name;
    next.disabled = !last || month >= last;
    next.style.opacity = next.disabled ? ".25" : "1";
  };
  return el;
}

export function movementGroups(charges, { cats, cards, mode = "category", totals = false }) {
  const wrap = document.createElement("div");
  for (const g of groupByDay(charges)) {
    const group = html(`
      <div style="margin-top:10px">
        <div class="label" style="display:flex;justify-content:space-between;gap:12px;margin:0 0 6px"><span data-label></span><span data-day style="color:var(--ink)"></span></div>
        <div data-rows style="border:1.5px solid var(--line);border-radius:20px;background:var(--surface);overflow:hidden"></div>
      </div>
    `);
    group.querySelector("[data-label]").textContent = g.label;
    if (totals && g.rows.length > 1) group.querySelector("[data-day]").textContent = euros(g.rows.reduce((a, c) => a + c.amountCents, 0));
    const rowsEl = group.querySelector("[data-rows]");
    g.rows.forEach((c, i) => {
      const cat = cats.find((x) => x.id === c.categoryId);
      const card = cards.find((x) => x.id === c.cardId);
      const row = html(`
        <a data-press style="display:flex;align-items:center;gap:12px;padding:10px 14px">
          <span data-lead></span>
          <span style="flex:1;min-width:0">
            <span data-merchant style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
            <span data-sub style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;color:var(--muted)"></span>
          </span>
          <span style="flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:3px">
            <span data-amount style="font-size:17px;font-weight:800;white-space:nowrap"></span>
            <span data-paid hidden style="font-size:13px;font-weight:600;line-height:1.1;color:var(--muted);white-space:nowrap"></span>
            <span data-twin hidden style="font-size:12px;font-weight:700;line-height:1;padding:3px 7px;border:1.5px dashed var(--line-dash);border-radius:99px">¿repetido?</span>
          </span>
        </a>
      `);
      row.href = "#/pago?id=" + c.id;
      row.addEventListener("pointerdown", () => prefetch("/charges/" + c.id), { passive: true }); // la pantalla Pago ya tiene sus datos al entrar
      if (i < g.rows.length - 1) row.style.borderBottom = "1.5px solid var(--line-soft)";
      const lead = row.querySelector("[data-lead]");
      const sub = row.querySelector("[data-sub]");
      if (mode === "category") {
        lead.className = "ic-circle";
        lead.style.boxSizing = "border-box";
        if (cat) {
          lead.style.background = cat.color;
          lead.innerHTML = categoryIcon(cat.icon, 20);
        } else {
          lead.style.border = "1.5px dashed var(--line-dash)";
          lead.innerHTML = ICON.alert;
        }
        sub.textContent = (cat ? cat.name : "Elegir categoría") + " · " + (c.fixed ? "fijo" : timeOf(c.occurredAt));
      } else {
        lead.remove();
        const dot = document.createElement("span");
        dot.setAttribute("aria-hidden", "true");
        dot.style.cssText = "flex:none;width:10px;height:10px;border-radius:50%;box-sizing:border-box;border:1px solid var(--line)";
        dot.style.background = card ? card.color : "var(--surface)";
        const txt = document.createElement("span");
        txt.textContent = timeOf(c.occurredAt) + (card ? " · ···· " + card.last4 : c.walletCard ? " · " + c.walletCard : "");
        sub.append(dot, txt);
      }
      row.querySelector("[data-merchant]").textContent = nameOf(c);
      if (placeOf(c)) {
        const note = document.createElement("span");
        note.style.cssText = "display:block;font-size:13px;font-weight:600;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
        note.textContent = placeOf(c);
        row.querySelector("[data-merchant]").after(note);
      }
      row.querySelector("[data-amount]").textContent = euros(c.amountCents);
      row.querySelector("[data-paid]").hidden = !c.sharedCents;
      if (c.sharedCents) row.querySelector("[data-paid]").textContent = "de " + euros(c.amountCents + c.sharedCents);
      row.querySelector("[data-twin]").hidden = !c.repeatedOf;
      rowsEl.append(row);
    });
    wrap.append(group);
  }
  return wrap;
}

// Caja de borde punteado: lo que aún no cuenta (sin cobrar, sin enviar). rows: { href, cat, name, sub, error, cents }.
export function dashedList(title, rows, total = null) {
  const box = html(`<div style="margin-top:10px"><div class="label" style="display:flex;justify-content:space-between;gap:12px;margin-bottom:6px"><span></span><span style="color:var(--ink)"></span></div><div data-rows class="card-box grupo" style="border-style:dashed;border-color:var(--line-dash);border-radius:20px"></div></div>`);
  const [name, sum] = box.querySelector(".label").children;
  name.textContent = title;
  if (total !== null) sum.textContent = euros(total);
  box.querySelector("[data-rows]").append(
    ...rows.map(({ href, cat, name, sub, error, cents }) => {
      const a = html(`<a data-press><span data-ic class="ic-circle"></span><span style="flex:1;min-width:0"><span data-n style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><span data-s style="display:block;font-size:13px;font-weight:500;color:var(--muted)"></span></span><span data-a style="font-size:17px;font-weight:800;white-space:nowrap;color:var(--muted)"></span></a>`);
      a.href = href;
      if (cat) {
        a.querySelector("[data-ic]").style.background = cat.color;
        a.querySelector("[data-ic]").innerHTML = categoryIcon(cat.icon, 20);
      } else a.querySelector("[data-ic]").innerHTML = ICON.alert;
      a.querySelector("[data-n]").textContent = name;
      a.querySelector("[data-s]").textContent = error || sub;
      if (error) a.querySelector("[data-s]").style.color = "var(--danger)";
      a.querySelector("[data-a]").textContent = euros(cents);
      return a;
    })
  );
  return box;
}

// Lo que ya se sabe que se va a cobrar ese mes, pero cuyo día no ha llegado. No suma en ninguna cifra; su total va junto al título.
export const upcomingList = (charges, cats, total) =>
  dashedList(
    "Todavía no cobrado",
    charges.map((c) => ({
      href: c.id ? "#/pago?id=" + c.id : "#/nuevo-gasto?fijo=" + c.fixedId,
      cat: cats.find((k) => k.id === c.categoryId),
      name: nameOf(c),
      sub: (c.amountCents < 0 ? "Llega el " : "Se cobra el ") + dateText(c.occurredAt),
      cents: c.amountCents,
    })),
    total
  );

// Hoja "¿Hasta cuándo?" de un gasto de cada mes. from: mes del primer cobro que cuenta; months: los que hay puestos (null = sin
// límite). onDone recibe los meses o null; onOff, si se puede, lo deja de repetir.
export function limitSheet({ day, from, months, min = 2, more = false }, onDone, onOff) {
  const { sheet, close } = openSheet("¿Hasta cuándo?", `Elige cuántos meses ${more ? "más " : ""}se cobra. Después, Dipper deja de apuntarlo.`);
  const MAX = 60;
  let n = Math.max(min, Math.min(MAX, months || 3));
  const box = html(`
    <div class="pasos">
      <div>
        <button type="button" class="round-btn" data-press aria-label="Un mes menos">${iconSize(ICON.minus, 24)}</button>
        <span data-n style="font-size:min(42px,10.5vw);cursor:default" aria-live="polite"></span>
        <button type="button" class="round-btn" data-press aria-label="Un mes más">${iconSize(ICON.plus, 24)}</button>
      </div>
      <p aria-live="polite"><span>Último cobro</span><b></b></p>
      <button type="button" data-ok class="btn btn-lima"></button>
      <button type="button" data-none class="btn btn-white" style="margin-top:8px">Sin límite</button>
      <button type="button" data-off class="link-u" style="display:block;margin:16px auto 0;font-size:15px" hidden>No repetir</button>
    </div>
  `);
  const [down, num, up] = box.firstElementChild.children;
  const draw = () => {
    const text = n === 1 ? "1 mes" : n + " meses";
    const last = shiftMonth(from, n - 1);
    num.textContent = text;
    box.querySelector("b").textContent = dayOfMonth(day, last) + (last.slice(0, 4) === monthKey(Date.now()).slice(0, 4) ? "" : " de " + last.slice(0, 4));
    box.querySelector("[data-ok]").textContent = more ? text + " más" : "Durante " + text;
    down.disabled = n <= min;
    up.disabled = n >= MAX;
  };
  const step = (d) => () => {
    n += d;
    draw();
  };
  down.addEventListener("click", step(-1));
  up.addEventListener("click", step(1));
  const end = (fn) => () => {
    close();
    fn();
  };
  box.querySelector("[data-ok]").addEventListener("click", end(() => onDone(n)));
  box.querySelector("[data-none]").addEventListener("click", end(() => onDone(null)));
  const off = box.querySelector("[data-off]");
  off.hidden = !onOff;
  if (onOff) off.addEventListener("click", end(onOff));
  draw();
  sheet.append(box);
}

// Fichas de tarjeta (estilo de Nuevo gasto): tus tarjetas y al final "Efectivo / Otros" (id null).
// firstId: la tarjeta con la que se pagó va la primera (en Pago). cash: false quita "Efectivo".
export function cardChips(cards, selectedId, onPick, firstId, { cash = true } = {}) {
  const opts = [
    ...cards.map((k) => ({ id: k.id, name: k.name, sub: k.sub || "···· " + k.last4, bg: k.color })),
    ...(cash ? [{ id: null, name: "Efectivo", sub: "Otros", bg: "var(--surface)" }] : []),
  ];
  if (firstId !== undefined) {
    const i = opts.findIndex((o) => o.id === firstId);
    if (i > 0) opts.unshift(...opts.splice(i, 1));
  }
  return opts.map((o) => {
    const on = selectedId === o.id;
    const b = html(`
      <button type="button" style="flex:none;min-width:128px;max-width:190px;height:56px;box-sizing:border-box;padding:0 12px;border:1.5px solid var(--line);border-radius:16px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;text-align:left;cursor:pointer;transition:box-shadow .2s">
        <span data-n style="font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%"></span>
        <span data-s style="font-size:12px;font-weight:600;letter-spacing:1.2px"></span>
      </button>
    `);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    paintCard(b, o.bg);
    b.style.boxShadow = on ? "0 0 0 2px var(--bg),0 0 0 4px var(--ink)" : "none";
    b.querySelector("[data-n]").textContent = o.name;
    b.querySelector("[data-s]").textContent = o.sub;
    b.addEventListener("click", () => onPick(o.id));
    return b;
  });
}

// Quita movimientos del final hasta que la pantalla quepa sin scroll (deja al menos uno). Si quita alguno, enseña "Ver todos".
export function fitMovements(screen, groupsEl, seeAll) {
  const run = () => {
    if (!screen.isConnected) return requestAnimationFrame(run);
    const overflow = () => screen.scrollHeight > screen.clientHeight + 1;
    while (overflow()) {
      const rows = groupsEl.querySelectorAll("[data-rows] > a");
      if (rows.length <= 1) break;
      const last = rows[rows.length - 1];
      seeAll.hidden = false;
      const list = last.parentElement;
      last.remove();
      if (!list.children.length) list.parentElement.remove();
      else list.lastElementChild.style.borderBottom = "";
    }
  };
  requestAnimationFrame(run);
}

// Título "Movimientos" con "Ver todos" a su derecha (oculto mientras se vean todos).
export function movementsHead(href) {
  const h = html(`
    <div style="margin-top:24px;display:flex;align-items:center;justify-content:space-between;gap:12px">
      <span style="font-size:17px;font-weight:800">Movimientos</span>
      <a data-all hidden class="hit" style="display:flex;align-items:center;gap:2px;font-size:15px;font-weight:700">Ver todos${iconSize(ICON.chevron, 16)}</a>
    </div>
  `);
  h.querySelector("[data-all]").href = href;
  return h;
}

export function emptyNote(text) {
  const d = document.createElement("div");
  d.className = "empty-note";
  d.style.cssText = "margin-top:10px;padding:16px;border:1.5px dashed var(--line-dash);border-radius:20px;font-size:15px;font-weight:600;line-height:1.35;color:var(--muted);text-align:center;text-wrap:balance";
  d.textContent = text;
  return d;
}

// Línea gris con el nombre tal cual lo mandó Apple Pay.
export function rawLine(raw, amountRaw) {
  const d = document.createElement("div");
  d.style.cssText = "margin-top:2px;font-size:12px;font-weight:600;color:var(--faint);overflow-wrap:anywhere";
  d.textContent = "Apple Pay: " + raw + (amountRaw ? " · " + amountRaw : "");
  return d;
}

// Franja "Pago borrado · Deshacer": 6 s, 12 px por encima de la barra de secciones (o del borde, donde no hay barra). Va fuera
// de las pantallas para seguir a la vista al cambiar de una a otra. Deslizándola hacia abajo se quita antes.
let undoing = null;
export function undoBar(text, onUndo) {
  if (undoing) undoing.remove();
  const bar = html(`
    <div class="deshacer" role="status">
      <span data-t style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
      <button type="button">Deshacer</button>
    </div>
  `);
  undoing = bar;
  bar.querySelector("[data-t]").textContent = text;
  const place = () => {
    const tabs = [...document.querySelectorAll("#app .tabs")].pop();
    const low = document.querySelector("#app .screen:is(.ficha, .revisar)"); // Pago y Por revisar le dejan sitio abajo
    bar.style.bottom = tabs ? tabs.offsetHeight + 2 + "px" : low ? "max(16px, env(safe-area-inset-bottom))" : "calc(max(16px, env(safe-area-inset-bottom)) + 68px)";
  };
  let closed = false;
  const close = (down = 0) => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    window.removeEventListener("hashchange", move);
    if (undoing === bar) undoing = null;
    bar.style.pointerEvents = "none";
    const out = innerHeight - bar.getBoundingClientRect().top + down;
    bar.animate(down ? [{ translate: `0 ${down}px` }, { translate: `0 ${out}px` }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease-out", fill: "forwards" });
    setTimeout(() => bar.remove(), 200);
  };
  const move = () => setTimeout(place, 0);
  window.addEventListener("hashchange", move);
  let timer = setTimeout(close, 6000);
  let busy = false; // deshaciendo: si falla, el letrero lo dice, así que no se puede quitar
  swipeDown(bar, { can: () => !busy && !closed, onStart: () => clearTimeout(timer), onBack: () => (timer = setTimeout(close, 3000)), onDown: close });
  bar.querySelector("button").addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    clearTimeout(timer);
    try {
      await onUndo();
      close();
    } catch (err) {
      bar.querySelector("[data-t]").textContent = err.message;
      busy = false;
      timer = setTimeout(close, 3000);
    }
  });
  document.body.append(bar);
  place();
}

// Sigue al dedo hacia abajo (hacia arriba se resiste). Al soltar pasados 20 px, o con un tirón rápido, onDown(px); si no, vuelve a su sitio.
function swipeDown(el, { can, onStart, onBack, onDown }) {
  let g = null;
  let dragged = false;
  el.addEventListener("pointerdown", (e) => {
    dragged = false;
    if (can() && !g) g = { id: e.pointerId, from: e.clientY, y: 0, v: 0, last: e.clientY, t: e.timeStamp };
  });
  el.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dy = e.clientY - g.from;
    if (!dragged) {
      if (Math.abs(dy) < 6) return;
      dragged = true;
      el.setPointerCapture(g.id);
      onStart();
    }
    g.v = (e.clientY - g.last) / Math.max(1, e.timeStamp - g.t);
    g.last = e.clientY;
    g.t = e.timeStamp;
    g.y = dy > 0 ? dy : dy / 6;
    el.style.translate = `0 ${g.y}px`;
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const { y, v } = g;
    g = null;
    if (!dragged) return;
    if (e.type === "pointerup" && y > 0 && (y > 20 || v > 0.4)) return onDown(y);
    el.style.translate = "";
    el.animate([{ translate: `0 ${y}px` }, { translate: "0 0" }], { duration: 250, easing: "cubic-bezier(.2,.9,.3,1)" });
    onBack();
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  // Arrastrar empezando sobre el botón no lo pulsa.
  el.addEventListener("click", (e) => {
    if (!dragged) return;
    e.preventDefault();
    e.stopPropagation();
    dragged = false;
  }, true);
}

// Borra un pago y deja deshacerlo (el servidor lo guarda 30 días).
export async function deleteCharge(id) {
  await api(`/charges/${id}/delete`, {});
  setTimeout(() => undoBar("Pago borrado", async () => {
    await api(`/charges/${id}/restore`, {});
    changed();
  }), 0);
}

// Cierra una hoja: baja por donde subió mientras se aclara el fondo.
export function closeSheet(bg) {
  bg.style.pointerEvents = "none";
  if (bg.contains(document.activeElement)) document.activeElement.blur(); // el teclado se va a la vez que la hoja
  const opts = { duration: 280, easing: "cubic-bezier(.4,0,.7,.2)", fill: "forwards" };
  bg.querySelector(".sheet").animate([{ transform: "translateY(0)" }, { transform: "translateY(110%)" }], opts);
  bg.animate([{ opacity: 1 }, { opacity: 0 }], opts);
  setTimeout(() => bg.remove(), 280);
}

// Hoja que sube desde abajo: título, explicación y lo que se le ponga. Se cierra tocando fuera. Devuelve { bg, sheet, close }.
export function openSheet(title, text = "") {
  const bg = html(`
    <div class="sheet-bg">
      <div class="sheet" role="dialog" aria-modal="true">
        <div data-sheet-title style="font-size:28px;font-weight:800;letter-spacing:-.8px;line-height:1.05"></div>
        <div data-sheet-text style="margin-top:10px;font-size:16px;font-weight:500;line-height:1.4;color:var(--muted)"></div>
      </div>
    </div>
  `);
  const sheet = bg.querySelector(".sheet");
  sheet.setAttribute("aria-label", title);
  bg.querySelector("[data-sheet-title]").textContent = title;
  const t = bg.querySelector("[data-sheet-text]");
  t.textContent = text;
  t.hidden = !text;
  const close = () => {
    window.removeEventListener("hashchange", close);
    closeSheet(bg);
  };
  bg.addEventListener("click", (e) => {
    if (e.target === bg) close();
  });
  window.addEventListener("hashchange", close); // al cambiar de pantalla no se queda encima
  document.getElementById("app").append(bg);
  return { bg, sheet, close };
}

// Hoja "Gasta menos este mes": quién se ha pasado y cuánto baja cada una de las demás (data = respuesta de /month).
export function planSheet(data) {
  const { plan } = data;
  const cat = (id) => data.categories.find((c) => c.id === id);
  const eur = (cents) => eurosInt(cents) + "\u00a0€";
  const who = plan.over.map((o) => cat(o.categoryId).name);
  const names = who.length > 3 ? `${who.length} categorías` : who.length > 1 ? who.slice(0, -1).join(", ") + " y " + who.at(-1) : who[0];
  const parts = [];
  if (who.length) parts.push(`Te has pasado ${eur(plan.overCents)} en ${names}.`);
  if (plan.outsideCents) parts.push(`${who.length ? "Además, has" : "Has"} gastado ${eur(plan.outsideCents)} en pagos sin categoría o en categorías sin presupuesto.`);
  const late = plan.uncoveredCents > 0; // ni sin gastar nada más se llega
  const past = -leftShown(data.availableCents ?? data.monthlyBudgetCents, data.totalCents); // la misma cifra que Inicio
  parts.push(late ? (past > 0 ? `Este mes ya has gastado ${eur(past)} más de lo que tenías.` : "Ya has gastado todo tu presupuesto de este mes.") : "Para no pasarte este mes, gasta menos en estas categorías:");
  const { sheet, close } = openSheet(late ? "Ya no te queda dinero" : "Gasta menos este mes", parts.join(" "));
  const box = html(`<div><div data-list class="card-box grupo noscroll" style="margin-top:16px;max-height:38dvh;overflow-y:auto"></div><div data-rest style="margin-top:12px;font-size:14px;font-weight:600;line-height:1.35;color:var(--muted)"></div><button type="button" class="btn btn-lima" style="margin-top:16px">Entendido</button><a href="#/presupuesto" class="btn btn-white" style="margin-top:8px">Cambiar el presupuesto</a></div>`);
  box.querySelector("[data-list]").append(
    ...plan.cuts.map((x) => {
      const c = cat(x.categoryId);
      const r = html(`<div><span data-ic class="ic-circle" style="width:36px;height:36px"></span><span style="flex:1;min-width:0"><span data-n style="display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><span data-s style="display:block;font-size:13px;font-weight:500;color:var(--muted)"></span></span><span data-c style="font-size:17px;font-weight:800;white-space:nowrap"></span></div>`);
      r.querySelector("[data-ic]").style.background = c.color;
      r.querySelector("[data-ic]").innerHTML = categoryIcon(c.icon, 18);
      r.querySelector("[data-n]").textContent = c.name;
      r.querySelector("[data-s]").textContent = `puedes gastar ${eurosInt(Math.max(0, leftShown(c.limitCents, c.spentCents)))} €`;
      r.querySelector("[data-c]").textContent = eurosInt(-x.cents) + " €";
      return r;
    })
  );
  box.querySelector("[data-list]").hidden = late || !plan.cuts.length;
  box.querySelector("[data-rest]").textContent = "Solo es para este mes. Tu presupuesto no cambia.";
  box.querySelector("[data-rest]").hidden = late;
  box.querySelector("button").addEventListener("click", close);
  sheet.append(box);
}

// Hoja "Empieza enero": ¿el mismo dinero que el mes pasado? (data = respuesta de /month). onOther(céntimos): ha escrito otra cantidad.
export function monthSheet(data, onOther) {
  const name = monthLabel(data.month).split(" ")[0];
  const money = data.incomeCents + data.extraCents;
  const { sheet, close } = openSheet(`Empieza ${name}`, "¿Tienes el mismo dinero para este mes?");
  const box = html(`
    <div style="margin-top:18px">
      <div style="display:flex;align-items:baseline;gap:5px"><span data-money style="font-size:62px;font-weight:800;letter-spacing:-2.4px;line-height:1"></span><span style="font-size:28px;font-weight:700">€</span></div>
      <div data-split style="margin-top:6px;font-size:15px;font-weight:600;color:var(--muted)"></div>
      <div class="error" role="alert" style="margin-top:10px"></div>
      <button type="button" data-same class="btn btn-lima" style="margin-top:12px">Sí, es el mismo</button>
      <button type="button" data-other class="btn btn-white" style="margin-top:8px">No, cambiarlo</button>
    </div>
  `);
  const q = (s) => box.querySelector(s);
  q("[data-money]").textContent = eurosInt(money);
  q("[data-split]").textContent = data.savingsCents > 0 ? `${eurosInt(data.savingsCents)} € para ahorro y ${eurosInt(data.monthlyBudgetCents)} € para gastar` : "";
  const same = async () => {
    busy(q("[data-same]"), true);
    try {
      await api("/month/same", { month: data.month });
      close();
      changed();
    } catch (err) {
      q(".error").textContent = err.message;
      busy(q("[data-same]"), false);
    }
  };
  q("[data-same]").addEventListener("click", same);
  q("[data-other]").addEventListener("click", () =>
    askAmount("Dinero para " + name, null, (cents) => {
      if (cents === money) return same();
      close();
      onOther(cents);
    }, money, { label: "este mes" })
  );
  sheet.append(box);
}

// Hoja "¿Te avisamos de tus pagos?". El permiso del sistema solo se puede pedir desde un toque: por eso hace falta el botón.
export function pushSheet(onDone) {
  const { sheet, close } = openSheet("¿Te avisamos de tus pagos?", "Un aviso con cada pago nuevo, y otro al empezar el mes para revisar tu presupuesto. El móvil te pedirá permiso.");
  const box = html(`
    <div>
      <div class="error" role="alert" style="margin-top:10px"></div>
      <button type="button" data-yes class="btn btn-lima" style="margin-top:12px">Activar avisos</button>
      <button type="button" data-no class="btn btn-white" style="margin-top:8px">Ahora no</button>
    </div>
  `);
  const yes = box.querySelector("[data-yes]");
  yes.addEventListener("click", async () => {
    busy(yes, true);
    try {
      await enablePush();
      close();
      onDone();
    } catch (err) {
      box.querySelector(".error").textContent = err.message;
      busy(yes, false);
    }
  });
  box.querySelector("[data-no]").addEventListener("click", close);
  sheet.append(box);
}

// Hoja "Te sobraron 120 € en diciembre": al ahorro, al mes que empieza o nada (left = leftover de /month; month = el actual).
export function leftoverSheet(left, month) {
  const name = (m) => monthLabel(m).split(" ")[0];
  const eur = (c) => eurosInt(c) + "\u00a0€";
  const n = left.pendingCount;
  const { sheet, close } = openSheet(
    `Te sobraron ${eur(left.cents)} en ${name(left.month)}`,
    (n ? `Aún tienes ${n === 1 ? "1 pago" : n + " pagos"} de ${name(left.month)} por revisar: la cifra puede cambiar. ` : "") + "¿Qué quieres hacer con ellos?"
  );
  const box = html(`
    <div>
      <div class="error" role="alert" style="margin-top:10px"></div>
      <button type="button" data-choice="ahorro" class="btn btn-lima" style="margin-top:16px">Guardarlos como ahorro</button>
      <button type="button" data-choice="sumar" class="btn btn-white" style="margin-top:8px"></button>
      <button type="button" data-choice="nada" class="link-u" style="display:block;margin:16px auto 0;font-size:15px">Dejarlo así</button>
    </div>
  `);
  box.querySelector("[data-choice='sumar']").textContent = `Sumarlos a ${name(month)}`;
  const error = box.querySelector(".error");
  let saving = false;
  for (const b of box.querySelectorAll("[data-choice]"))
    b.addEventListener("click", async () => {
      if (saving) return;
      saving = true;
      busy(b, true);
      error.textContent = "";
      try {
        const { choice } = b.dataset;
        const { cents } = await api("/leftover", { month: left.month, choice });
        close();
        changed();
        const text = { ahorro: `${eur(cents)} guardados como ahorro`, sumar: `${eur(cents)} sumados a ${name(month)}`, nada: "No cambia nada" }[choice];
        undoBar(text, () => api("/leftover/undo", { month: left.month }).then(changed));
      } catch (err) {
        error.textContent = err.message;
        saving = false;
        busy(b, false);
      }
    });
  sheet.append(box);
}

// Hoja del ahorro: "¡Hoy cobras!" el día de cobro y "Tu ahorro de enero" después. turn: { month, cents, leftCents, today }.
export function savingsSheet(turn) {
  const name = monthLabel(turn.month).split(" ")[0];
  const eur = (c) => eurosInt(c) + "\u00a0€";
  const { sheet, close } = openSheet(
    turn.today ? "¡Hoy cobras!" : `Tu ahorro de ${name}`,
    `${turn.today ? `Es para vivir ${name}. ` : ""}Aparta ${eur(turn.cents)} y te quedan ${eur(turn.leftCents)} para gastar.`
  );
  const box = html(`
    <div>
      <div class="error" role="alert" style="margin-top:10px"></div>
      <button type="button" data-ok class="btn btn-lima" style="margin-top:16px">Ya los he apartado</button>
      <button type="button" data-other class="btn btn-white" style="margin-top:8px">Apartar otra cantidad</button>
      <button type="button" data-later class="link-u" style="display:block;margin:16px auto 0;font-size:15px">Más tarde</button>
    </div>
  `);
  const q = (s) => box.querySelector(s);
  const run = async (cents) => {
    busy(q("[data-ok]"), true);
    q(".error").textContent = "";
    try {
      await api("/savings", { month: turn.month, cents });
      close();
      changed();
      undoBar(cents ? `${eur(cents)} apartados para ahorro` : `Sin ahorro en ${name}`, () => api("/savings/undo", { month: turn.month }).then(changed));
    } catch (err) {
      q(".error").textContent = err.message;
      busy(q("[data-ok]"), false);
    }
  };
  q("[data-ok]").addEventListener("click", () => run(turn.cents));
  q("[data-other]").addEventListener("click", () => askAmount("Ahorro de " + name, null, run, turn.cents, { label: "solo esta vez" }));
  q("[data-later]").addEventListener("click", close);
  sheet.append(box);
}

// Hoja "¿Quitar Navidad?": terminarla (lo de antes se queda como está) o borrarla del todo. c: como la da /categories. onDone, al acabar.
export function endCategorySheet(c, onDone) {
  const now = monthKey(Date.now());
  const next = shiftMonth(now, 1);
  const { sheet, close } = openSheet(`¿Quitar ${c.name}?`, "Si la quitas, los meses de antes se quedan como están y podrás recuperarla. Podrás usar su presupuesto en otras categorías.");
  const box = html(`
    <div>
      <div class="error" role="alert" style="margin-top:10px"></div>
      <button type="button" data-next class="btn btn-lima" style="margin-top:16px"></button>
      <button type="button" data-now class="btn btn-white" style="margin-top:8px"></button>
      <button type="button" data-all class="link-u" style="display:block;margin:16px auto 0;font-size:15px"></button>
      <div data-hint class="hint-danger" style="margin-top:10px;text-align:center;text-wrap:balance"></div>
    </div>
  `);
  const q = (s) => box.querySelector(s);
  const run = async (b, path, body, text) => {
    busy(b, true);
    q(".error").textContent = "";
    try {
      await api(`/categories/${c.id}/${path}`, body);
      close();
      onDone();
      if (path === "end") undoBar(text, () => api(`/categories/${c.id}/restore`, {}).then(changed));
    } catch (err) {
      q(".error").textContent = err.message;
      busy(b, false);
    }
  };
  const name = (m) => monthLabel(m).split(" ")[0];
  q("[data-next]").textContent = "Quitar desde " + name(next);
  q("[data-next]").addEventListener("click", (e) => run(e.currentTarget, "end", { from: next }, `${c.name} termina en ${name(now)}`));
  // Con pagos de este mes no se ofrece: seguiría saliendo por ellos.
  q("[data-now]").hidden = c.usedThisMonth;
  q("[data-now]").textContent = `Quitar ya, en ${name(now)}`;
  q("[data-now]").addEventListener("click", (e) => run(e.currentTarget, "end", { from: now }, c.name + " ya no sale"));
  const all = q("[data-all]");
  all.textContent = "Borrarla del todo";
  let sure = false;
  all.addEventListener("click", () => {
    if (sure) return run(all, "delete", {});
    sure = true;
    all.style.color = "var(--danger)";
    all.textContent = "Toca otra vez para borrarla";
    q("[data-hint]").textContent = `${c.charges === 1 ? "Su pago volverá" : `Sus ${c.charges} pagos volverán`} a Por revisar, también ${c.charges === 1 ? "si es" : "los"} de meses pasados.`;
  });
  sheet.append(box);
}

// Hoja "Nueva categoría" para crearla sin salir de la pantalla: nombre, icono y color. onCreated recibe la categoría.
export function newCategorySheet(onCreated) {
  const { sheet, close } = openSheet("Nueva categoría");
  const st = { icon: CATEGORY_ICONS[6], color: CATEGORY_COLORS[0] };
  const form = html(`
    <form novalidate style="margin-top:16px;display:flex;flex-direction:column;gap:14px">
      <input name="name" type="text" maxlength="24" autocomplete="off" aria-label="Nombre" placeholder="Nombre" class="input">
      <div data-icons class="noscroll" style="display:flex;gap:10px;overflow-x:auto;margin:-4px -22px;padding:6px 22px"></div>
      <div data-colors style="display:flex;justify-content:space-between;padding:4px"></div>
      <div class="error" role="alert"></div>
      <button type="submit" class="btn btn-lima" disabled>Crear categoría</button>
    </form>
  `);
  const submit = form.querySelector("[type=submit]");
  const round = (on, label, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pick";
    b.setAttribute("aria-label", label);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.addEventListener("click", onClick);
    return b;
  };
  function draw() {
    const scroll = form.querySelector("[data-icons]").scrollLeft;
    form.querySelector("[data-icons]").replaceChildren(
      ...CATEGORY_ICONS.map((ic) => {
        const b = round(ic === st.icon, "Icono " + ic, () => {
          st.icon = ic;
          draw();
        });
        b.innerHTML = categoryIcon(ic, 20);
        b.classList.toggle("tinte", ic === st.icon);
        if (ic === st.icon) b.style.setProperty("--color", st.color);
        return b;
      })
    );
    form.querySelector("[data-icons]").scrollLeft = scroll;
    form.querySelector("[data-colors]").replaceChildren(
      ...CATEGORY_COLORS.map((c) => {
        const b = round(c === st.color, "Color " + c, () => {
          st.color = c;
          draw();
        });
        b.classList.add("tinte");
        b.style.setProperty("--color", c);
        return b;
      })
    );
  }
  draw();
  form.elements.name.addEventListener("input", () => (submit.disabled = !form.elements.name.value.trim()));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    busy(submit, true);
    try {
      const { category } = await api("/categories", { name: form.elements.name.value, icon: st.icon, color: st.color });
      close();
      onCreated(category);
    } catch (err) {
      form.querySelector(".error").textContent = err.message;
      busy(submit, false);
    }
  });
  sheet.append(form);
}

// Interruptor con su texto. El borde es una sombra para que no descentre la bolita: 4 px por cada lado. set(v) lo cambia sin avisar; onChange recibe el valor al tocarlo.
export function switchRow(label, on, onChange) {
  const b = html(`
    <button type="button" role="switch" style="width:100%;min-height:44px;display:flex;align-items:center;gap:10px;border:0;background:transparent;padding:6px 0;font-size:14px;font-weight:700;color:var(--ink);cursor:pointer;text-align:left">
      <span aria-hidden="true" data-sw style="position:relative;flex:none;width:44px;height:26px;border-radius:99px;box-shadow:inset 0 0 0 1.5px var(--line);transition:background .2s">
        <span data-knob style="position:absolute;top:4px;left:4px;width:18px;height:18px;border-radius:50%;transition:background .2s,translate .25s cubic-bezier(.3,1.6,.5,1)"></span>
      </span>
      <span data-t></span>
    </button>
  `);
  b.querySelector("[data-t]").textContent = label;
  b.set = (v) => {
    on = v;
    b.setAttribute("aria-checked", on ? "true" : "false");
    b.querySelector("[data-sw]").style.background = on ? "#CDF56B" : "transparent";
    b.querySelector("[data-knob]").style.background = on ? "#1B1B1F" : "var(--line-dash)";
    b.querySelector("[data-knob]").style.translate = on ? "18px 0" : "0 0";
  };
  b.set(on);
  b.addEventListener("click", () => {
    b.set(!on);
    onChange(on);
  });
  return b;
}

// Hoja para elegir con qué se ha pagado: tus tarjetas de dos en dos y Efectivo. onPick recibe el id o null.
export function cardSheet(cards, selectedId, onPick, firstId, { title = "¿Con qué has pagado?", cash = true } = {}) {
  const { sheet, close } = openSheet(title);
  const box = html(`<div class="noscroll" style="display:flex;flex-wrap:wrap;gap:12px;max-height:46dvh;overflow-y:auto;margin:12px -6px 0;padding:6px"></div>`);
  box.append(
    ...cardChips(cards, selectedId, (id) => {
      close();
      onPick(id);
    }, firstId, { cash })
  );
  // De dos en dos. Con una rejilla y anchos en %, Safari le daba a cada una la fila entera y se montaban.
  for (const b of box.children) b.style.cssText += ";flex:0 0 calc(50% - 6px);min-width:0;max-width:none";
  sheet.append(box);
}

// Recuadros para elegir categoría (.tejas): icono en su color y nombre, la elegida pintada, y "Nueva" al final, que la crea y la elige.
export function categoryTiles(categories, selectedId, month, onPick, beforeNew = () => {}) {
  const add = html(`<button type="button" class="nueva" data-press>${iconSize(ICON.plus, 20)}<span>Nueva</span></button>`);
  add.addEventListener("click", () => {
    beforeNew();
    newCategorySheet((c) => {
      categories.push(c);
      onPick(c.id);
    });
  });
  return [
    ...categories.filter((c) => c.id === selectedId || inMonth(c, month)).map((c) => {
      const b = html(`<button type="button" class="tinte" data-press><span class="ic-circle" style="width:34px;height:34px;background:${c.color}">${categoryIcon(c.icon, 19)}</span><span data-n></span></button>`);
      b.style.setProperty("--color", c.color);
      b.setAttribute("aria-pressed", c.id === selectedId ? "true" : "false");
      b.querySelector("[data-n]").textContent = c.name;
      if (c.name.split(" ").some((w) => w.length > 11)) b.querySelector("[data-n]").classList.add("larga"); // "Suscripciones" no se parte
      b.addEventListener("click", () => onPick(c.id));
      return b;
    }),
    add,
  ];
}

// Los mismos recuadros en una hoja.
export function categorySheet(title, categories, selectedId, month, onPick) {
  const { sheet, close } = openSheet(title);
  const box = html(`<div class="tejas noscroll"></div>`);
  const pick = (id) => {
    close();
    onPick(id);
  };
  box.append(...categoryTiles(categories, selectedId, month, pick, close));
  sheet.append(box);
}

// Cómo se va frente a otro mes: pastilla con la diferencia y, al lado, con qué se compara. parts: compareParts(), o null.
export function drawCompare(box, parts) {
  box.hidden = !parts;
  if (!parts) return;
  const [pill, text] = box.children;
  pill.className = "diferencia papel" + (parts.more ? " mas" : "");
  pill.textContent = parts.amount;
  text.textContent = parts.than;
}

// Importe en grande con el € pequeño, más pequeño cuanto más largo. box: <… class="euros"><span></span><em>€</em></…>
// from: la cifra que se veía, si tiene que contar desde ella.
export function drawEuros(box, cents, zero = "—", from = cents) {
  if (from !== cents) return countTo(box, from, cents, (c) => drawEuros(box, c, zero));
  const text = cents ? euros(cents).replace(/\s?€/, "") : zero;
  box.firstElementChild.textContent = text;
  box.style.setProperty("--k", text.length <= 6 ? 1 : text.length <= 7 ? 0.88 : text.length <= 9 ? 0.7 : 0.56);
}

// Hoja "¿Cuánto ha sido?" con el teclado de Nuevo gasto, también para hacer cuentas. Lo que hay sale en gris y la primera cifra lo
// sustituye. raw: cómo llegó, si no se pudo leer o venía en otra moneda. onDone recibe los céntimos, sin signo.
export function amountSheet({ cents: old, raw }, onDone) {
  const MAX = 100000000; // el tope del servidor
  const { sheet, close } = openSheet("¿Cuánto ha sido?", raw ? `Llegó como ${raw}.` : "");
  const amount = bigAmount("");
  const ok = html(`<button type="button" class="btn btn-lima" style="margin-top:14px" disabled>Listo</button>`);
  const label = amount.querySelector("[data-label]");
  label.style.height = "20px";
  const shown = (c) => (c / 100).toFixed(c % 100 ? 2 : 0).replace(".", ",");
  const ghost = () => amount.show(old ? shown(Math.abs(old)) : "", true);
  let cents = 0;
  const keys = keypad({
    ops: true,
    onChange: (v) => {
      cents = calcCents(v);
      label.textContent = isSum(v) ? sumShown(v) : "";
      if (v === "") ghost();
      else amount.show(isSum(v) ? shown(Math.max(0, cents)) : v);
      ok.disabled = !(cents > 0 && cents <= MAX);
    },
  });
  ghost();
  amount.style.marginTop = "8px";
  keys.style.marginTop = "10px";
  ok.addEventListener("click", () => {
    close();
    onDone(cents);
  });
  sheet.append(amount, keys, ok);
}

// Línea que separa la resta del total, partida en dos: en tinta lo que pagas tú y a rayas lo que te devuelven.
export function shareBar() {
  const el = html(`<div class="parte-tuya" aria-hidden="true"><i></i><b></b></div>`);
  el.set = (paid, shared) => {
    const back = paid > 0 ? Math.min(1, shared / paid) : 0;
    el.firstElementChild.style.flexGrow = 1 - back;
    el.lastElementChild.style.flexGrow = back;
    el.firstElementChild.hidden = back === 1;
    el.lastElementChild.hidden = !back;
  };
  return el;
}

// Hoja "Pago compartido": una resta de arriba abajo. Pagaste − te devuelven = al final pagas. paid y shared, en céntimos. onDone recibe
// { cents, parts }: parts es entre cuántos se ha repartido (null si se ha escrito), para rehacer la cuenta si cambia el importe. cents 0 = ya no es compartido.
export function sharedSheet({ paid, shared = 0, parts = null }, onDone) {
  const { sheet, close } = openSheet("¿Cuánto te devuelven?");
  sheet.classList.add("compartir");
  const split = (n) => paid - Math.round(paid / n);
  const typed = (c) => (c / 100).toFixed(c % 100 ? 2 : 0).replace(".", ",");
  let cents = shared;
  let by = parts;
  const sum = html(`
    <div class="resta">
      <div class="pagado"><span>Pagaste</span><b data-p></b></div>
      <div class="escribe"><span>Te devuelven</span><b><span data-sign>−</span><span data-v></span><i class="caret" aria-hidden="true"></i><em>€</em></b></div>
      <div class="total" aria-live="polite"><span>Al final pagas</span><b data-m></b></div>
    </div>
  `);
  const q = (x) => sum.querySelector(x);
  const bar = shareBar();
  const chips = html(`<div class="partes" role="group" aria-label="Repartir a partes iguales"></div>`);
  const options = [[2, "A medias"], [3, "Entre 3"], [4, "Entre 4"]].map(([n, text]) => {
    const b = html(`<button type="button" class="chip" data-press>${text}</button>`);
    b.addEventListener("click", () => {
      keys.setValue(typed(split(n)));
      by = n;
      draw();
    });
    b.n = n;
    return b;
  });
  chips.append(...options);
  const ok = html(`<button type="button" class="btn btn-lima">Listo</button>`);
  const keys = keypad({
    ops: true,
    onChange: (v) => {
      cents = Math.max(0, calcCents(v));
      by = null;
      q("[data-v]").textContent = v === "" ? "0" : isSum(v) ? sumShown(v) : typedAmount(v);
      q("[data-v]").style.fontSize = q("[data-v]").textContent.length > 8 ? "20px" : "";
      q(".escribe").classList.toggle("vacio", v === "");
      draw();
    },
  });
  function draw() {
    const over = cents >= paid;
    bar.set(paid, cents);
    q("[data-p]").textContent = euros(paid);
    q("[data-m]").textContent = over ? "—" : euros(paid - cents);
    for (const b of options) {
      b.classList.toggle("on", b.n === by);
      b.classList.toggle("papel", b.n === by);
      b.style.background = b.n === by ? "#A9D8FF" : "";
      b.setAttribute("aria-pressed", b.n === by ? "true" : "false");
    }
    ok.disabled = !cents || over;
    ok.textContent = over ? "Tiene que ser menos de " + euros(paid) : "Listo";
  }
  ok.addEventListener("click", () => {
    close();
    onDone({ cents, parts: by });
  });
  q(".escribe").after(chips, bar); // los atajos, junto a lo que rellenan
  sheet.append(sum, keys, ok);
  if (shared) {
    const off = html(`<button type="button" class="link-u" style="display:block;margin:12px auto 0;font-size:15px">No fue compartido</button>`);
    off.addEventListener("click", () => {
      close();
      onDone({ cents: 0, parts: null });
    });
    sheet.append(off);
  }
  keys.setValue(shared ? typed(shared) : "");
  by = parts;
  draw();
}

// Ficha de categoría para las rejillas (.chips-fill): icono y nombre, siempre igual en toda la app.
export function categoryChip(c, { on = false, onPick }) {
  const b = html(`<button type="button" class="chip"><span aria-hidden="true" style="flex:none;display:flex">${categoryIcon(c.icon, 18)}</span><span data-n></span></button>`);
  b.classList.toggle("on", on);
  if (on) b.style.background = c.color;
  b.setAttribute("aria-pressed", on ? "true" : "false");
  b.querySelector("[data-n]").textContent = c.name;
  b.addEventListener("click", () => onPick(c.id));
  return b;
}

const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Editor del nombre del comercio: campo + "Listo", el nombre de Apple Pay y las fichas "Tus comercios".
// Tocar una ficha pone su nombre y avisa con su categoría (onPick). onDone recibe el nombre escrito.
// fits(): en pantallas sin scroll, se quitan fichas del final hasta que todo quepa.
export function merchantEditor({ value, raw, merchants, categories, max = 8, note, fits, onInput, onPick, onDone }) {
  const el = html(`
    <div>
      <form data-form class="field has-btn" style="margin-top:8px;height:50px">
        <input data-input type="text" maxlength="60" autocomplete="off" autocapitalize="words" enterkeyhint="done" aria-label="Nombre del comercio">
        <button type="submit" class="toggle" style="text-decoration:underline">Listo</button>
      </form>
      <div data-raw></div>
      <div data-note style="margin-top:4px;font-size:12px;font-weight:600;color:var(--muted)"></div>
      <div data-label class="label" style="margin-top:12px">Tus comercios</div>
      <div data-chips style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>
    </div>
  `);
  const input = el.querySelector("[data-input]");
  const chipsEl = el.querySelector("[data-chips]");
  const label = el.querySelector("[data-label]");
  input.value = value;
  if (raw) el.querySelector("[data-raw]").replaceWith(rawLine(raw));
  if (note) el.querySelector("[data-note]").textContent = note;
  else el.querySelector("[data-note]").remove();
  let typed = false; // hasta que escriba se ven todas las fichas; luego, las que coinciden

  function drawChips() {
    const q = fold(input.value);
    const list = (typed && q ? merchants.filter((m) => fold(m.name).includes(q)) : merchants).slice(0, max);
    label.hidden = !list.length;
    chipsEl.replaceChildren(
      ...list.map((m) => {
        const cat = categories.find((c) => c.id === m.categoryId);
        const on = fold(m.name) === q;
        const b = html(
          `<button type="button" class="chip" style="display:flex;align-items:center;gap:6px"><span aria-hidden="true" style="flex:none;width:8px;height:8px;border-radius:50%;box-sizing:border-box"></span><span data-n></span></button>`
        );
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
        const dot = b.firstElementChild;
        if (on) {
          b.style.background = cat ? cat.color : "var(--surface)";
          dot.style.background = "currentColor";
        } else {
          dot.style.background = cat ? cat.color : "var(--surface)";
          dot.style.border = "1px solid var(--line)";
        }
        b.querySelector("[data-n]").textContent = m.name;
        b.addEventListener("click", () => {
          input.value = m.name;
          drawChips();
          onPick(m);
        });
        return b;
      })
    );
    if (fits) {
      const trim = () => {
        while (chipsEl.children.length > 1 && !fits()) chipsEl.lastElementChild.remove();
      };
      if (el.isConnected) trim();
      else setTimeout(trim, 0);
    }
  }

  input.addEventListener("input", () => {
    typed = true;
    drawChips();
    if (onInput) onInput(input.value.trim());
  });
  el.querySelector("[data-form]").addEventListener("submit", (e) => {
    e.preventDefault();
    onDone(input.value.trim().replace(/\s+/g, " "));
  });
  drawChips();
  // Cursor en el campo con el texto seleccionado para escribir encima. Se llama con todo ya puesto en su hoja (ver writeIn).
  el.start = () => {
    writeIn(input);
    input.select();
  };
  return el;
}

// Deslizar una fila hacia la izquierda (como en las apps de Apple) deja ver Editar y Borrar,
// en botones redondos como los del resto de Dipper (la papelera con borde punteado).
// Borrar pide confirmación como en Editar tarjeta: el primer toque la pone en rojo, el segundo borra.
const ACT_W = 98; // dos botones redondos de 44 px y un hueco de 10
const OPEN = ACT_W + 12; // lo que se aparta la tarjeta (con su hueco antes de los botones)

export function swipeRow(card, { editHref, onEdit, onAsk, onDelete, onError }) {
  const row = html(`
    <div style="position:relative">
      <div data-acts style="position:absolute;top:0;right:0;bottom:0;width:${ACT_W}px;display:flex;align-items:center;justify-content:flex-end;gap:10px;opacity:0">
        <a data-edit class="round-btn" aria-label="Editar">${ICON.edit}</a>
        <button type="button" data-del class="round-btn dash" aria-label="Borrar">${ICON.trash}</button>
      </div>
    </div>
  `);
  const acts = row.querySelector("[data-acts]");
  const edit = row.querySelector("[data-edit]");
  const del = row.querySelector("[data-del]");
  if (editHref) edit.href = editHref;
  if (onEdit) {
    edit.setAttribute("role", "button");
    edit.tabIndex = 0;
    edit.addEventListener("click", () => {
      row.close();
      onEdit();
    });
  }
  card.style.position = "relative";
  card.style.touchAction = "pan-y";
  card.style.willChange = "transform";
  row.append(card);

  let x = 0; // desplazamiento actual (0 o negativo)
  let confirming = false;

  function setX(v, animate) {
    x = v;
    card.style.transition = animate ? "transform .45s cubic-bezier(.3,1.25,.5,1)" : "none";
    card.style.transform = v ? `translateX(${v}px)` : "";
    acts.style.opacity = String(Math.min(1, -v / 40));
  }
  function setConfirm(v) {
    confirming = v;
    del.classList.toggle("danger", v);
    del.setAttribute("aria-label", v ? "Toca otra vez para borrar" : "Borrar");
  }
  row.close = () => {
    setConfirm(false);
    setX(0, true);
  };
  row.isOpen = () => x !== 0;

  // Arrastre con el dedo: solo horizontal; el vertical sigue siendo scroll.
  let start = null;
  let dragged = false;
  card.addEventListener("pointerdown", (e) => {
    start = { px: e.clientX, py: e.clientY, x, id: e.pointerId, locked: null };
    dragged = false;
  });
  card.addEventListener("pointermove", (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.px;
    const dy = e.clientY - start.py;
    if (start.locked === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) start.locked = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (start.locked !== "x") return;
    if (!dragged) {
      dragged = true;
      try {
        card.setPointerCapture(e.pointerId);
      } catch {}
      row.dispatchEvent(new CustomEvent("swipestart", { bubbles: true }));
    }
    let v = Math.min(0, start.x + dx);
    if (v < -OPEN) v = -OPEN - (-OPEN - v) / 3; // tira con resistencia al pasarse
    setX(v, false);
  });
  const end = () => {
    if (!start) return;
    if (dragged) {
      if (confirming && x > -OPEN + 20) setConfirm(false);
      setX(x < -OPEN / 2 ? -OPEN : 0, true);
    }
    start = null;
  };
  card.addEventListener("pointerup", end);
  card.addEventListener("pointercancel", end);
  // Tras arrastrar no se abre la tarjeta; con la fila abierta, tocarla solo la cierra.
  card.addEventListener("click", (e) => {
    if (dragged || x !== 0) {
      e.preventDefault();
      if (!dragged) row.close();
      dragged = false;
    }
  });

  del.addEventListener("click", async () => {
    if (onAsk) return row.close(), onAsk(); // la pregunta la hace una hoja
    if (!confirming) return setConfirm(true);
    del.disabled = true;
    try {
      await onDelete();
      // Se va hacia la izquierda y la fila se cierra hacia arriba.
      setX(-row.offsetWidth - 40, true);
      acts.style.opacity = "0";
      setTimeout(() => {
        // Se quita de una vez y las de debajo suben desde donde estaban (transform, sin recolocar la lista en cada fotograma).
        const below = [];
        for (let n = row.nextElementSibling; n; n = n.nextElementSibling) below.push([n, n.getBoundingClientRect().top]);
        row.remove();
        for (const [n, top] of below) {
          const dy = top - n.getBoundingClientRect().top;
          if (dy) n.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.32,.72,0,1)" });
        }
      }, 220);
    } catch (err) {
      del.disabled = false;
      setConfirm(false);
      if (onError) onError(err);
    }
  });
  return row;
}

// Cifra que cuenta hasta su valor nuevo. from: la que se veía; draw recibe cada paso, en céntimos.
export function countTo(el, from, to, draw) {
  cancelAnimationFrame(el.counting);
  if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return draw(to);
  draw(from);
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, Math.max(0, now - t0) / 650);
    // Euros enteros por el camino; el valor justo, al llegar.
    draw(p === 1 ? to : Math.round((from + (to - from) * (1 - (1 - p) ** 4)) / 100) * 100);
    if (p < 1) el.counting = requestAnimationFrame(step);
  };
  step(t0);
}

// Pantalla de lista de Ajustes (Tarjetas, Categorías): título, filas y recuadro punteado para añadir.
export function listScreen(title, addHref, addLabel) {
  return html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">${title}</span>
        <span style="width:44px"></span>
      </div>
      <div data-list class="lista" style="margin-top:8px;display:flex;flex-direction:column;gap:10px"></div>
      <div class="error" role="alert" style="margin-top:10px"></div>
      <a href="${addHref}" style="flex:none;margin-top:12px;height:64px;box-sizing:border-box;border:1.5px dashed var(--line-dash);border-radius:20px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:700" data-press>
        ${ICON.plus}
        ${addLabel}
      </a>
    </div>
  `);
}

// Filas deslizables: abrir una cierra las demás; tocar fuera de las filas abiertas las cierra.
export function swipeList(el, list) {
  const rows = [];
  const openRows = (except) => rows.filter((r) => r !== except && r.isOpen());
  list.addEventListener("swipestart", (e) => openRows(e.target).forEach((r) => r.close()));
  el.addEventListener("click", (e) => openRows(e.target.closest("[data-list] > div")).forEach((r) => r.close()));
  return rows;
}

// Tres bolitas de color que suben y bajan: la "firma" de Dipper (cuenta, registro, éxito, Por revisar).
// ring: anillo del color del fondo que las separa; outline: borde fino en lugar de anillo (recuadro del Inicio).
export function dots(size, { ring = "var(--surface)", outline = false, colors = ["#FFC93C", "#FFA8D2", "#98EBC6"] } = {}) {
  const edge = outline ? "box-sizing:border-box;border:1.5px solid var(--line-dash)" : `box-shadow:0 0 0 2px ${ring}`;
  return colors
    .map(
      (c, i) =>
        `<span class="wig" style="width:${size}px;height:${size}px;border-radius:50%;background:${c};${edge};margin-left:-8px${i ? `;animation-delay:${i * 0.25}s` : ""}"></span>`
    )
    .join("");
}

// Importe grande con cursor (Nuevo gasto, hoja de Presupuesto). el.show("12,5") lo pinta; vacío, un 0 gris.
export function bigAmount(label = "importe", extra = null) {
  const el = html(`
    <div style="flex:none">
      <div data-head style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div data-label style="font-size:14px;font-weight:600;color:var(--muted)"></div>
      </div>
      <div style="display:flex;align-items:baseline;gap:6px">
        <span data-amount class="importe"></span>
        <span class="caret" aria-hidden="true"></span>
        <span style="font-size:34px;font-weight:700">€</span>
      </div>
    </div>
  `);
  el.querySelector("[data-label]").textContent = label;
  if (extra) el.querySelector("[data-head]").append(extra);
  const amount = el.querySelector("[data-amount]");
  el.show = (value, ghost = value === "") => {
    amount.textContent = value === "" ? "0" : typedAmount(value);
    amount.style.fontSize = amount.textContent.length > 8 ? "min(54px, 6.5dvh)" : ""; // "123.456,78" también cabe
    amount.style.color = ghost ? "var(--line-dash)" : "var(--ink)";
  };
  el.show("");
  return el;
}

// Teclado numérico de 3×4 (1–9, coma, 0, borrar). Sin decimales, el hueco de la coma queda vacío.
// Guarda el texto escrito ("12,5"); onChange lo recibe en cada tecla. maxLength: cifras antes de la coma.
// ops: columna de signos a la derecha para hacer cuentas (ver cuentas.js); entonces las teclas son redondas (.cuentas en style.css).
export function keypad({ decimals = true, maxLength = 6, style = "", ops = false, onChange }) {
  const grid = ops
    ? html(`<div data-keys class="cuentas"></div>`)
    : html(`<div data-keys style="${style}display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));gap:8px"></div>`);
  let value = "";
  const set = (v) => {
    value = v;
    onChange(value);
  };
  const SIGNS = { "÷": ["Entre", ICON.divide], "×": ["Por", ICON.times], "−": ["Menos", ICON.minus], "+": ["Más", ICON.plus] };
  const comma = decimals ? "," : null;
  const all = ops ? ["1", "2", "3", "÷", "4", "5", "6", "×", "7", "8", "9", "−", comma, "0", "del", "+"] : ["1", "2", "3", "4", "5", "6", "7", "8", "9", comma, "0", "del"];
  grid.replaceChildren(
    ...all.map((k) => {
      if (k === null) return document.createElement("span");
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", k === "del" ? "Borrar" : k === "," ? "Coma decimal" : SIGNS[k] ? SIGNS[k][0] : k);
      if (!ops) b.style.cssText = "min-height:0;border:1.5px solid var(--line);border-radius:16px;background:var(--surface);color:var(--ink);font-size:22px;font-weight:700;display:flex;align-items:center;justify-content:center;cursor:pointer";
      b.setAttribute("data-press", "");
      if (SIGNS[k]) {
        b.className = "signo";
        b.innerHTML = SIGNS[k][1];
      } else if (k === "del") b.innerHTML = ICON.keyDelete;
      else b.textContent = k;
      b.addEventListener("click", () => set(pressKey(value, k, maxLength)));
      return b;
    })
  );
  grid.setValue = set;
  return grid;
}

// Cuadrícula que se ordena arrastrando, como los iconos del iPhone: mantener pulsado HOLD ms levanta
// la pieza; al moverla, las demás se apartan con rebote para dejarle hueco; al soltar encaja y se
// avisa con el nuevo orden. Un toque normal sigue funcionando (abre la pieza).
// Las piezas se colocan con grid-row / grid-column (no se mueven en el DOM, así no se reinician
// sus animaciones). Tras rellenar la cuadrícula hay que llamar a grid.resetOrder().
export function makeReorderable(grid, { columns = 2, hold = 350, onOrder }) {
  const SPRING = "cubic-bezier(.3,1.35,.5,1)";
  const LIFT = "0 14px 30px rgba(27,27,31,.18)";
  let items = [];
  let press = null;
  let drag = null;
  let suppressUntil = 0; // el "click" que llega justo después de soltar no abre la pieza

  const place = () =>
    items.forEach((el, i) => {
      el.style.gridColumn = String((i % columns) + 1);
      el.style.gridRow = String(Math.floor(i / columns) + 1);
    });

  grid.resetOrder = () => {
    items = [...grid.children];
    for (const el of items) {
      el.style.webkitTouchCallout = "none"; // sin la vista previa de enlace de iOS al mantener pulsado
      el.style.webkitUserSelect = "none";
      el.style.userSelect = "none";
    }
    place();
  };

  // Las demás piezas se deslizan desde donde estaban a su sitio nuevo (técnica FLIP).
  function flip(change, except) {
    const before = new Map(items.map((el) => [el, el.getBoundingClientRect()]));
    change();
    for (const el of items) {
      if (el === except) continue;
      const a = before.get(el);
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (dx || dy) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 420, easing: SPRING });
    }
  }

  function start() {
    const el = press.el;
    const slots = items.map((x) => x.getBoundingClientRect());
    const from = items.indexOf(el);
    drag = { el, id: press.id, x0: press.x, y0: press.y, from, idx: from, slots, dx: 0, dy: 0, wob: el.classList.contains("wob") };
    press = null;
    try {
      el.setPointerCapture(drag.id);
    } catch {}
    el.classList.remove("wob"); // su temblor usa transform y no dejaría moverla
    el.style.zIndex = "5";
    el.style.transition = `transform .25s ${SPRING}, box-shadow .25s`;
    el.style.transform = "scale(1.05)";
    el.style.boxShadow = LIFT;
  }

  function move(e) {
    const d = drag;
    d.dx = e.clientX - d.x0;
    d.dy = e.clientY - d.y0;
    const home = d.slots[d.from];
    const cx = home.left + home.width / 2 + d.dx;
    const cy = home.top + home.height / 2 + d.dy;
    let best = d.idx;
    let bestDist = Infinity;
    d.slots.forEach((r, i) => {
      const dist = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    if (best !== d.idx) {
      flip(() => {
        items.splice(items.indexOf(d.el), 1);
        items.splice(best, 0, d.el);
        place();
      }, d.el);
      d.idx = best;
    }
    // La pieza sigue al dedo aunque su hueco en la cuadrícula haya cambiado.
    const slot = d.slots[d.idx];
    d.el.style.transition = "box-shadow .25s";
    d.el.style.transform = `translate(${home.left - slot.left + d.dx}px,${home.top - slot.top + d.dy}px) scale(1.05)`;
  }

  function end() {
    const d = drag;
    drag = null;
    suppressUntil = Date.now() + 500;
    d.el.style.transition = `transform .45s ${SPRING}, box-shadow .3s`;
    d.el.style.transform = "";
    d.el.style.boxShadow = "";
    setTimeout(() => {
      d.el.style.zIndex = "";
      d.el.style.transition = "";
      if (d.wob) d.el.classList.add("wob");
    }, 460);
    if (d.idx !== d.from) onOrder(items.slice());
  }

  grid.addEventListener("pointerdown", (e) => {
    const el = e.target.closest("[data-id]");
    if (!el || drag || !grid.contains(el) || grid.dataset.locked) return;
    press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(start, hold) };
  });
  grid.addEventListener("pointermove", (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) {
      clearTimeout(press.timer);
      press = null;
    }
    if (drag && e.pointerId === drag.id) move(e);
  });
  const up = () => {
    if (press) {
      clearTimeout(press.timer);
      press = null;
    }
    if (drag) end();
  };
  grid.addEventListener("pointerup", up);
  grid.addEventListener("pointercancel", up);
  // Mientras se arrastra no hay scroll ni menú de enlace; tras arrastrar, soltar no abre la pieza.
  grid.addEventListener("touchmove", (e) => drag && e.preventDefault(), { passive: false });
  grid.addEventListener("contextmenu", (e) => e.preventDefault());
  grid.addEventListener(
    "click",
    (e) => {
      if (Date.now() > suppressUntil && !drag) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true
  );
  return grid;
}

// ── Presupuesto: piezas compartidas con la bienvenida ─────────────────────────────────────────────

// Botón redondo de ± (mismas medidas que el resto de botones redondos de Presupuesto).
export const ROUND = "flex:none;border-radius:50%;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0";

// Hoja con el teclado de Nuevo gasto (sin decimales) para escribir un importe en euros al mes.
// Empieza con lo que hay ahora (`now`) en gris: lo que se escriba sustituye al importe; si no se escribe nada, no cambia.
// label: qué es el importe. extra: algo más que elegir, bajo la cifra; entonces "Listo" avisa siempre, se escriba o no.
export function askAmount(title, cat, done, now = null, { label = "al mes", extra = null, text = "", remove = null } = {}) {
  const bg = html(`
    <div class="sheet-bg">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="amount-title">
        <div style="display:flex;align-items:center;gap:12px">
          ${cat ? `<span data-ic class="ic-circle"></span>` : ""}
          <span id="amount-title" style="font-size:22px;font-weight:800;letter-spacing:-.4px"></span>
        </div>
        <div data-text style="margin-top:8px;font-size:16px;font-weight:500;line-height:1.4;color:var(--muted)" hidden></div>
        <div data-amount-box style="margin-top:14px"></div>
        <div data-keys-box></div>
        <button type="button" data-ok class="btn btn-lima" style="margin-top:16px">Listo</button>
        <button type="button" data-remove class="link-u" style="display:block;margin:12px auto -8px;font-size:15px" hidden></button>
      </div>
    </div>
  `);
  bg.querySelector("#amount-title").textContent = title;
  bg.querySelector("[data-text]").textContent = text;
  bg.querySelector("[data-text]").hidden = !text;
  if (cat) {
    const ic = bg.querySelector("[data-ic]");
    ic.style.background = cat.color;
    ic.innerHTML = categoryIcon(cat.icon, 20);
  }
  const amountEl = bigAmount(label, extra);
  let typed = "";
  // Se parte de lo que hay ahora, en gris: la primera cifra lo sustituye.
  const showNow = () => amountEl.show(now ? String(Math.round(now / 100)) : "", true);
  showNow();
  bg.querySelector("[data-amount-box]").append(amountEl);
  bg.querySelector("[data-keys-box]").replaceWith(
    keypad({
      decimals: false,
      maxLength: 6,
      style: "margin-top:14px;height:248px;",
      onChange: (v) => {
        typed = v;
        if (v === "") showNow();
        else amountEl.show(v);
      },
    })
  );
  const close = () => closeSheet(bg);
  if (remove) {
    const b = bg.querySelector("[data-remove]");
    b.hidden = false;
    b.textContent = remove.label;
    b.addEventListener("click", () => {
      close();
      remove.run();
    });
  }
  bg.querySelector("[data-ok]").addEventListener("click", () => {
    if (typed !== "" || extra) done(typed === "" ? now || 0 : Number(typed) * 100);
    close();
  });
  bg.addEventListener("click", (e) => {
    if (e.target === bg) close();
  });
  document.getElementById("app").append(bg);
}

// Ficha con el selector del sistema encima (invisible), como las fechas. options: [[valor, texto]…]; text(valor) lo que se lee.
function selectChip(label, options, day, text, onChange) {
  const el = html(`<label class="chip hit" style="display:flex;align-items:center;gap:6px;border-style:dashed;border-color:var(--line-dash)">${ICON.calendar}<span data-t></span><select aria-label="${label}" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px;appearance:none;-webkit-appearance:none"></select></label>`);
  const select = el.querySelector("select");
  select.append(...options.map(([v, t]) => new Option(t, v)));
  const draw = () => (el.querySelector("[data-t]").textContent = text(day));
  select.value = day || "";
  select.addEventListener("change", () => {
    day = Number(select.value) || null;
    draw();
    onChange(day);
  });
  draw();
  return el;
}

const DAYS = Array.from({ length: 30 }, (_, i) => [i + 1, "Día " + (i + 1)]);

// Día en que se cobra el sueldo; no es obligatorio.
export const paydayChip = (day, onChange) =>
  selectChip("Día en que cobras", [["", "Sin día fijo"], ...DAYS, [31, "Último día del mes"], [32, "Último día hábil"]], day, (d) => (!d ? "¿Qué día cobras?" : d === 32 ? "Cobro el último día hábil" : d === 31 ? "Cobro a fin de mes" : "Cobro el día " + d), onChange);

// Día del mes en que se paga un gasto fijo.
export const dayText = (d) => (d === 31 ? "a fin de mes" : "el día " + d);
export const dayChip = (day, onChange) => selectChip("Día en que se paga", [...DAYS, [31, "Último día del mes"]], day, (d) => "Se paga " + dayText(d), onChange);

// Pide al servidor el reparto que cuadra con `target`. Devuelve un Map nuevo: id → céntimos. start: en decenas y respetando los gastos fijos.
export async function fitBudget(cats, bud, target, start = false) {
  const { categories } = await api("/budget/fit", { targetCents: target, start, categories: cats.map((c) => ({ id: c.id, budgetCents: bud.get(c.id) })) });
  return new Map(categories.map((c) => [c.id, c.budgetCents]));
}

// Fila de una categoría con su importe del mes: −10 € / +10 €, y al tocar el nombre o la cifra, la hoja de importe.
// get(): importe actual en céntimos; set(c): lo guarda; sheet(): opciones de la hoja (texto y quitar). onChange avisa tras cada cambio.
// draw() la vuelve a pintar. Solo en la bienvenida.
export function budgetRow(c, { get, set, onChange, sheet = () => ({}) }) {
  const r = html(`
    <div class="card-box fila-dinero">
      <span data-ic class="ic-circle"></span>
      <button type="button" data-name></button>
      <button type="button" data-down class="round-btn">${iconSize(ICON.minus, 18)}</button>
      <button type="button" data-amount class="toca"></button>
      <button type="button" data-up class="round-btn">${iconSize(ICON.plus, 18)}</button>
    </div>
  `);
  const q = (x) => r.querySelector(x);
  q("[data-ic]").style.background = c.color;
  q("[data-ic]").innerHTML = categoryIcon(c.icon, 20);
  q("[data-name]").textContent = c.name;
  q("[data-down]").setAttribute("aria-label", "Bajar 10 euros en " + c.name);
  q("[data-up]").setAttribute("aria-label", "Subir 10 euros en " + c.name);
  q("[data-amount]").setAttribute("aria-label", "Escribir el presupuesto de " + c.name);
  r.draw = () => (q("[data-amount]").textContent = eurosInt(get()) + " €");
  const change = (cents) => {
    set(cents);
    r.draw();
    if (onChange) onChange();
  };
  r.edit = () => askAmount(c.name, c, change, get(), sheet());
  q("[data-down]").addEventListener("click", () => change(Math.max(0, get() - 1000)));
  q("[data-up]").addEventListener("click", () => change(get() + 1000));
  q("[data-name]").addEventListener("click", r.edit);
  q("[data-amount]").addEventListener("click", r.edit);
  r.draw();
  return r;
}

// Guía con globos sobre una pantalla: oscurece todo menos el elemento señalado y explica cada paso.
// steps: [{ target: () => Element, title, text }]. onDone se llama al terminar o al saltar.
export function guidedTour(steps, onDone) {
  let i = 0;
  const bg = html(`
    <div style="position:absolute;inset:0;z-index:40;touch-action:none">
      <div data-ring style="position:absolute;box-sizing:border-box;border-radius:22px;border:2px solid #FFFFFF;box-shadow:0 0 0 100vmax rgba(27,27,31,.58);transition:left .35s cubic-bezier(.3,1.1,.5,1),top .35s cubic-bezier(.3,1.1,.5,1),width .35s,height .35s"></div>
      <div data-bubble class="card-box" style="position:absolute;left:20px;right:20px;padding:14px 16px;transition:top .35s cubic-bezier(.3,1.1,.5,1)">
        <div data-title style="font-size:20px;font-weight:800;letter-spacing:-.3px"></div>
        <div data-text style="margin-top:4px;font-size:14px;font-weight:500;line-height:1.35;color:var(--muted)"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px">
          <span data-dots style="display:flex;gap:6px"></span>
          <span style="display:flex;align-items:center;gap:12px">
            <button type="button" data-skip class="link-u" style="font-size:14px">Saltar</button>
            <button type="button" data-next data-press class="papel" style="height:44px;padding:0 18px;border:1.5px solid var(--line);border-radius:99px;background:#CDF56B;font-size:15px;font-weight:800;color:var(--ink);cursor:pointer"></button>
          </span>
        </div>
      </div>
    </div>
  `);
  const q = (s) => bg.querySelector(s);

  function show() {
    const s = steps[i];
    const t = s.target();
    if (!t) return finish();
    const root = document.getElementById("app").getBoundingClientRect();
    const r = t.getBoundingClientRect();
    const pad = 6;
    const ring = q("[data-ring]");
    ring.style.left = r.left - root.left - pad + "px";
    ring.style.top = r.top - root.top - pad + "px";
    ring.style.width = r.width + pad * 2 + "px";
    ring.style.height = r.height + pad * 2 + "px";
    q("[data-title]").textContent = s.title;
    q("[data-text]").textContent = s.text;
    q("[data-next]").textContent = i === steps.length - 1 ? "Entendido" : "Siguiente";
    q("[data-skip]").hidden = i === steps.length - 1;
    q("[data-dots]").replaceChildren(
      ...steps.map((_, k) => {
        const d = document.createElement("span");
        d.style.cssText = `width:8px;height:8px;border-radius:50%;background:${k === i ? "var(--ink)" : "var(--track)"}`;
        return d;
      })
    );
    // El globo va debajo del elemento si este está en la mitad de arriba; si no, encima.
    const bubble = q("[data-bubble]");
    const below = r.top - root.top + r.height / 2 < root.height / 2;
    bubble.style.top = (below ? r.bottom - root.top + pad + 12 : Math.max(12, r.top - root.top - pad - 12 - bubble.offsetHeight)) + "px";
  }
  function finish() {
    bg.style.transition = "opacity .25s";
    bg.style.opacity = "0";
    setTimeout(() => bg.remove(), 260);
    onDone();
  }
  q("[data-next]").addEventListener("click", () => (i < steps.length - 1 ? (i++, show()) : finish()));
  q("[data-skip]").addEventListener("click", finish);
  document.getElementById("app").append(bg);
  show();
}
