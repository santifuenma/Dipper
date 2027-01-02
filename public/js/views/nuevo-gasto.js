// Pantalla "Nuevo gasto", en dos pasos: el importe (con cuentas) y, el concepto con la categoría. Con las dos cosas aparece el botón de guardar. Sube desde abajo; se cierra con la ✕.
import { api, swr } from "../api.js";
import { dequeue, enqueue, queuedOne } from "../cola.js";
import { calcCents, isSum, sumShown } from "../cuentas.js";
import { back } from "../nav.js";
import { waves } from "../olas.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { dateText, dayKey, dayLabel, dayTitle, euros, eurosInt, inMonth, leftShown, monthKey, monthLabel, shiftMonth, typedAmount } from "../format.js";
import { categoryIcon } from "../icons.js";
import { cardSheet, keypad, limitSheet, newCategorySheet, openSheet, sharedSheet } from "../components.js";

const MAX = 100000000; // 1.000.000 €, como en el servidor
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Cuántos meses hay de uno a otro, contando los dos.
const monthsFrom = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5)) + 1;

// Con ?cola=CLAVE corrige un gasto apuntado sin conexión que aún no se ha enviado (ver cola.js).
// Con ?fijo=ID edita un gasto fijo: lo mismo, con el día del mes en lugar de la fecha.
// En los dos casos el botón de guardar está siempre a la vista.
export function renderNuevoGasto(params) {
  const fixedId = Number(params.get("fijo")) || null;
  const wait = queuedOne(params.get("cola")); // apuntado sin conexión
  const editing = !!(fixedId || wait);
  const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  let clientKey = wait ? wait.key : newKey(); // la misma mientras se reintenta: no se apunta dos veces
  const clean = () => ({ refund: false, repeat: false, months: null, picked: false, amount: "", cat: null, date: "hoy", other: null, shared: 0, parts: null });
  const st = { ...clean(), repeat: params.get("repetir") === "1", merchants: [], card: null, cats: [], cards: [], month: null, saving: false };

  const el = html(`
    <div class="screen nuevo">
      <div data-paso="1" class="paso">
        <div class="topbar">
          <a href="#/" data-back class="icon-btn" aria-label="Cerrar">${ICON.close}</a>
          <span class="title">${fixedId ? "Gasto fijo" : wait ? "Pendiente de enviar" : "Nuevo gasto"}</span>
          ${editing ? `<button type="button" data-delete class="round-btn dash" aria-label="${fixedId ? "Borrar gasto fijo" : "Borrar gasto"}">${ICON.trash}</button>` : `<span style="width:44px"></span>`}
        </div>
        <div data-del-hint class="hint-danger"></div>
        <div class="cifra">
          <div data-cuenta></div>
          <div data-valor aria-live="polite"><span data-n></span><span class="caret" aria-hidden="true"></span><span style="font-size:.44em;letter-spacing:0;font-weight:700">€</span></div>
          <button type="button" data-share class="chip compartido" data-press>${ICON.shared}<span></span></button>
        </div>
        <div class="datos"><div data-datos></div><span aria-hidden="true"></span><div data-tipo></div></div>
        <div data-keys-box></div>
        <div class="error" role="alert"></div>
        <button type="button" data-next class="btn btn-lima" disabled></button>
      </div>
      <div data-paso="2" class="paso" hidden>
        <div class="topbar">
          <button type="button" data-prev class="icon-btn" aria-label="Volver al importe">${ICON.back}</button>
          <span data-total class="title" style="font-size:26px;letter-spacing:-.8px"></span>
          <span style="width:44px"></span>
        </div>
        <div class="campos card-box">
          <div style="display:flex">
            <label>
              <span style="display:flex;color:var(--muted)">${ICON.edit}</span>
              <input name="concept" class="en-fila" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" required aria-label="Concepto" placeholder="Concepto">
            </label>
            <button type="button" data-more class="toggle mas-lugar">+ Lugar</button>
          </div>
          <div data-place hidden style="position:relative;z-index:3">
            <label>
              <span style="display:flex;color:var(--muted)">${ICON.store}</span>
              <input name="merchant" class="en-fila" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" aria-label="Lugar" placeholder="Lugar">
            </label>
            <div data-matches class="card-box" style="position:absolute;top:50px;right:0;width:max(100%,240px);border-radius:16px;overflow:hidden;box-shadow:0 14px 30px rgba(27,27,31,.18)" hidden></div>
          </div>
        </div>
        <div data-ask aria-live="polite" style="flex:none;font-size:22px;font-weight:800;letter-spacing:-.6px;line-height:1.1"></div>
        <div class="elegir noscroll"></div>
        <div class="error" role="alert"></div>
        <button type="button" data-save class="btn btn-lima" ${editing ? "disabled" : "hidden"}>${fixedId ? "Guardar cambios" : "Guardar gasto"}</button>
      </div>
    </div>
  `);

  const q = (s) => el.querySelector(s);
  // Lo que cuenta es tu parte: lo pagado menos lo que ponen los demás.
  const cents = () => calcCents(st.amount) * (st.refund ? -1 : 1) - st.shared;
  const valid = () => calcCents(st.amount) > 0 && calcCents(st.amount) <= MAX;
  const fail = (text) => el.querySelectorAll(".error").forEach((e) => (e.textContent = text));

  // ---------- Paso 1: el importe ----------
  const keys = keypad({
    ops: true,
    onChange: (v) => {
      st.amount = v;
      drawAmount();
    },
  });
  q("[data-keys-box]").replaceWith(keys);

  function drawAmount() {
    const sum = isSum(st.amount);
    const value = calcCents(st.amount);
    // Con una cuenta a medias, el total va en grande y la cuenta encima. Sin cuenta, lo que se escribe.
    const text = sum ? (value < 0 ? "−" : "") + typedAmount((Math.abs(value) / 100).toFixed(value % 100 ? 2 : 0).replace(".", ",")) : typedAmount(st.amount);
    q("[data-cuenta]").textContent = sum ? sumShown(st.amount) : "";
    const n = q("[data-n]");
    n.textContent = (st.refund && value > 0 ? "−" : "") + (text || "0");
    n.style.color = st.amount === "" ? "var(--line-dash)" : "";
    const long = n.textContent.length;
    q("[data-valor]").style.setProperty("--k", long <= 5 ? 1 : long <= 6 ? 0.86 : long <= 8 ? 0.66 : long <= 10 ? 0.53 : 0.4);
    // Si cambia el importe, se rehace el reparto; si lo de los demás ya no cabe, se quita.
    if (st.parts) st.shared = value - Math.round(value / st.parts);
    if (st.refund || st.shared >= value) Object.assign(st, { shared: 0, parts: null });
    const share = q("[data-share]");
    share.style.visibility = valid() && !st.refund ? "visible" : "hidden";
    share.lastElementChild.textContent = st.shared ? `Al final pagas ${euros(cents())}` : "Fue compartido";
    share.classList.toggle("on", !!st.shared);
    share.classList.toggle("papel", !!st.shared);
    share.style.background = st.shared ? "#A9D8FF" : "";
    const next = q("[data-next]");
    next.disabled = !valid();
    next.textContent = value > MAX ? "Es demasiado dinero" : valid() ? "Elegir categoría" : sum && !/[+−×÷]$/.test(st.amount) ? "La cuenta tiene que dar más de 0 €" : "Escribe el importe";
  }

  q("[data-share]").addEventListener("click", () =>
    sharedSheet({ paid: calcCents(st.amount), shared: st.shared, parts: st.parts }, ({ cents, parts }) => {
      Object.assign(st, { shared: cents, parts });
      drawAmount();
    })
  );

  // En una sola línea: a la izquierda, fecha y con qué se paga (ya rellenas, abren una hoja); a la derecha, lo que se enciende.
  const pill = (icon, text, onClick) => {
    const b = html(`<button type="button" class="chip">${icon}<span></span></button>`);
    b.lastElementChild.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  };
  function drawData() {
    const card = st.cards.find((k) => k.id === st.card);
    q("[data-datos]").replaceChildren(
      fixedId ? dayPill : pill(ICON.calendar, dayTitle(when()).replace(/^\S+ (?=\d)/, ""), dateSheet),
      pill(card ? ICON.card : ICON.cash, card ? card.name : "Efectivo", pickCard)
    );
    toggles.forEach((b) => b.paint());
    if (fixedId) dayPill.querySelector("span").textContent = st.other ? `Día ${dayOf()}` : "Día";
  }

  // El selector de fecha del sistema, invisible, encima de una ficha o una fila. Lo de debajo no se redibuja mientras está
  // abierto: en el iPhone se cerraría solo.
  function dateInput(onPick) {
    const input = document.createElement("input");
    input.type = "date";
    input.setAttribute("aria-label", fixedId ? "Día del mes" : "Otra fecha");
    input.style.cssText = "position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;-webkit-appearance:none;appearance:none;font-size:16px";
    input.addEventListener("change", () => {
      if (!input.value) return;
      const [y, m, d] = input.value.split("-").map(Number);
      st.other = new Date(y, m - 1, d, 12).getTime();
      st.date = "otra";
      onPick();
    });
    return input;
  }
  const dayPill = html(`<label class="chip">${ICON.calendar}<span></span></label>`);
  dayPill.append(dateInput(() => (dayPill.querySelector("span").textContent = `Día ${dayOf()}`)));

  const ROW = "position:relative;width:100%;display:flex;align-items:center;justify-content:center;gap:8px;overflow:hidden";
  function dateSheet() {
    const { sheet, close } = openSheet("¿Cuándo?");
    const box = html(`<div style="margin-top:16px;display:flex;flex-direction:column;gap:10px"></div>`);
    const paint = () => {
      for (const r of box.children) {
        if (!r.dataset.d) continue;
        const on = r.dataset.d === st.date;
        r.classList.toggle("btn-dark", on);
        r.classList.toggle("btn-white", !on);
        r.setAttribute("aria-pressed", on ? "true" : "false");
      }
      box.querySelector("[data-otra]").textContent = st.date === "otra" && st.other ? dayTitle(st.other) : "Otra fecha";
      ok.hidden = st.date !== "otra";
      drawData();
    };
    for (const [id, label] of [["hoy", "Hoy"], ["ayer", "Ayer"]]) {
      const b = html(`<button type="button" class="btn" data-d="${id}">${label}</button>`);
      b.addEventListener("click", () => {
        st.date = id;
        paint();
        close();
      });
      box.append(b);
    }
    const other = html(`<label class="btn" data-d="otra" style="${ROW}">${ICON.calendar}<span data-otra></span></label>`);
    const ok = html(`<button type="button" class="btn btn-lima">Listo</button>`);
    other.append(dateInput(paint));
    ok.addEventListener("click", close);
    box.append(other, ok);
    paint();
    sheet.append(box);
  }

  const pickCard = () =>
    cardSheet(st.cards, st.card, (id) => {
      st.card = id;
      drawData();
    }, st.firstCard);

  // Cada mes y Devolución: siempre a la vista, se encienden con un toque.
  const toggle = (key, icon, label, color) => {
    const b = html(`<button type="button" class="chip">${icon}<span>${label}</span></button>`);
    b.paint = () => {
      b.classList.toggle("on", st[key]);
      b.style.background = st[key] ? color : "";
      b.setAttribute("aria-pressed", st[key] ? "true" : "false");
    };
    b.addEventListener("click", () => {
      st[key] = !st[key];
      b.paint();
      drawAmount();
    });
    return b;
  };
  // Cada mes: al tocarla se enciende y pregunta hasta cuándo. En un gasto fijo ya guardado solo se cambia el límite.
  const dayNow = () => (fixedId ? dayOf() : Number(dayKey(when()).slice(8)));
  const firstMonth = () => (fixedId ? st.next : monthKey(when()));
  const endMonth = () => (st.months ? shiftMonth(firstMonth(), st.months - 1) : null);
  const repeatChip = html(`<button type="button" class="chip">${ICON.repeat}<span></span></button>`);
  repeatChip.paint = () => {
    const on = fixedId ? !!st.months : st.repeat;
    repeatChip.classList.toggle("on", on);
    repeatChip.style.background = on ? "#CDB6FF" : "";
    if (!fixedId) repeatChip.setAttribute("aria-pressed", on ? "true" : "false");
    repeatChip.lastElementChild.textContent = fixedId ? (st.months ? "Hasta " + monthLabel(endMonth()).slice(0, 3) : "Sin límite") : st.repeat && st.months ? `${st.months} meses` : "Cada mes";
  };
  repeatChip.addEventListener("click", () => {
    if (fixedId && !st.next) return; // aún no ha cargado
    const was = st.repeat;
    st.repeat = !fixedId;
    repeatChip.paint();
    limitSheet(
      { day: dayNow(), from: firstMonth(), months: st.months, min: fixedId ? 1 : 2, more: !!fixedId },
      (n) => {
        st.months = n;
        repeatChip.paint();
      },
      !fixedId && was
        ? () => {
            Object.assign(st, { repeat: false, months: null });
            repeatChip.paint();
          }
        : null
    );
  });
  const toggles = [repeatChip, toggle("refund", ICON.refund, "Devolución", "#98EBC6")];
  q("[data-tipo]").append(...toggles);

  // ---------- De un paso a otro ----------
  function step(n) {
    const from = q("[data-paso]:not([hidden])");
    const to = q(`[data-paso="${n}"]`);
    if (from === to) return;
    fail("");
    document.activeElement?.blur();
    from.hidden = true;
    to.hidden = false;
    if (n === 2) {
      q("[data-total]").textContent = euros(cents());
      ask();
      loadMonth();
      drawCats();
    }
    if (!reduced()) to.animate([{ translate: n === 2 ? "100% 0" : "-40% 0", opacity: n === 2 ? 1 : 0.3 }, { translate: "0 0", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.2,.9,.3,1)" });
  }
  q("[data-next]").addEventListener("click", () => valid() && step(2));
  q("[data-prev]").addEventListener("click", () => !st.saving && step(1));

  // ---------- Paso 2: la categoría ----------
  // Sin concepto no se guarda: el campo va resaltado mientras está vacío.
  const concept = q("[name=concept]");
  const conceptOf = () => concept.value.trim();
  function ask() {
    q("[data-ask]").textContent = st.refund ? "¿De qué categoría es?" : fixedId ? "¿En qué categoría va?" : "¿En qué lo has gastado?";
  }
  concept.addEventListener("input", () => {
    markCat();
  });
  concept.addEventListener("keydown", (e) => e.key === "Enter" && concept.blur());

  // El lugar es opcional: ocupa sitio solo cuando se pide (o si ya lo tiene).
  function showPlace(focus) {
    q("[data-place]").hidden = false;
    q("[data-more]").hidden = true;
    if (focus) merchant.focus();
  }
  q("[data-more]").addEventListener("click", () => showPlace(true));

  // Al escribir el comercio: los tuyos que coinciden y, si aún no has elegido categoría, se marca la que le toca.
  const merchant = q("[name=merchant]");
  const matches = q("[data-matches]");
  const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  let suggestTimer = null;
  function setSuggested(id) {
    if (st.picked || !catsNow().some((c) => c.id === id)) return;
    st.cat = id;
    markCat();
    showPicked("smooth");
  }
  function drawMatches() {
    const t = fold(merchant.value);
    const list = t ? st.merchants.filter((m) => fold(m.name).includes(t) && fold(m.name) !== t).slice(0, 3) : [];
    matches.hidden = !list.length;
    matches.replaceChildren(
      ...list.map((m, i) => {
        const cat = st.cats.find((c) => c.id === m.categoryId);
        const b = html(`<button type="button" style="width:100%;height:46px;padding:0 14px;border:0;background:transparent;color:var(--ink);display:flex;align-items:center;gap:10px;font-size:15px;font-weight:700;text-align:left;cursor:pointer"><span data-dot aria-hidden="true" style="flex:none;width:10px;height:10px;border-radius:50%;box-sizing:border-box;border:1px solid var(--line)"></span><span data-n style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span></button>`);
        if (i) b.style.borderTop = "1.5px solid var(--line-soft)";
        if (cat) b.querySelector("[data-dot]").style.background = cat.color;
        b.querySelector("[data-n]").textContent = m.name;
        b.addEventListener("pointerdown", (e) => e.preventDefault()); // el campo no pierde el foco antes del toque
        b.addEventListener("click", () => {
          clearTimeout(suggestTimer);
          merchant.value = m.name;
          matches.hidden = true;
          setSuggested(m.categoryId);
          merchant.blur();
        });
        return b;
      })
    );
  }
  merchant.addEventListener("input", () => {
    drawMatches();
    clearTimeout(suggestTimer);
    const text = merchant.value.trim();
    if (text.length < 3 || st.picked) return;
    suggestTimer = setTimeout(
      () =>
        api(`/suggest?mes=${firstMonth()}&comercio=${encodeURIComponent(text)}`)
          .then((r) => merchant.value.trim() === text && setSuggested(r.categoryId))
          .catch(() => {}),
      300
    );
  });
  merchant.addEventListener("keydown", (e) => e.key === "Enter" && merchant.blur());
  merchant.addEventListener("blur", () => setTimeout(() => (matches.hidden = true), 150));


  // Lo gastado y el presupuesto del mes del gasto, para decir cómo quedaría cada categoría.
  function loadMonth() {
    if (fixedId) return;
    const m = monthKey(when());
    if (st.month && st.month.key !== m) st.month = null;
    swr(m === monthKey(Date.now()) ? "/month" : "/month?month=" + m, (data) => {
      if (data.month !== m || monthKey(when()) !== m) return;
      st.month = { key: m, cats: new Map(data.categories.map((c) => [c.id, c])) };
      if (!q('[data-paso="2"]').hidden) drawFigures();
    }).catch(() => {}); // sin cifras se puede guardar igual
  }

  // Las del mes del gasto. Al editar un gasto fijo, también la que ya tiene.
  const catsNow = () => st.cats.filter((c) => c.id === st.firstCat || inMonth(c, firstMonth()));

  function drawCats() {
    // Al cambiar la fecha, la elegida puede no usarse ese mes.
    if (st.cat !== null && !catsNow().some((c) => c.id === st.cat)) Object.assign(st, { cat: null, picked: false });
    const box = q(".elegir");
    const add = html(`<button type="button" class="nueva" data-press>${ICON.plus}<span>Nueva</span></button>`);
    add.addEventListener("click", () =>
      newCategorySheet((c) => {
        st.cats.push(c);
        drawCats();
        pick(c.id);
      })
    );
    box.replaceChildren(
      ...catsNow().map((c) => {
        const b = html(`
          <button type="button" data-press>
            <div class="fill" style="height:0"></div>
            <span class="quien"><span class="ic-circle tile-ic"></span><span data-name></span></span>
            <span><span data-que></span><span data-queda style="display:block"></span></span>
          </button>
        `);
        b.dataset.id = c.id;
        b.querySelector(".fill").style.setProperty("--color", c.color);
        const ic = b.querySelector(".ic-circle");
        ic.style.setProperty("--color", c.color);
        ic.style.background = "var(--circulo)";
        ic.innerHTML = categoryIcon(c.icon, 18);
        const name = b.querySelector("[data-name]");
        name.textContent = c.name;
        if (c.name.split(" ").some((w) => w.length > 11)) name.style.fontSize = "13.5px"; // "Suscripciones" no se parte
        b.addEventListener("click", () => pick(c.id));
        return b;
      }),
      add
    );
    box.style.gridTemplateRows = `repeat(${Math.max(3, Math.ceil(box.children.length / 2))},minmax(92px,1fr))`;
    drawFigures();
    markCat();
  }

  // Cada recuadro, como quedaría con este gasto dentro.
  function drawFigures() {
    for (const b of q(".elegir").children) {
      const c = st.month && st.month.cats.get(Number(b.dataset.id));
      if (!c) continue;
      const spent = c.spentCents + cents();
      const has = c.budgetCents > 0;
      const left = leftShown(c.budgetCents, spent);
      const what = b.querySelector("[data-que]");
      what.textContent = !has ? "habrás gastado" : left < 0 ? "te pasarás" : left === 100 ? "te quedará" : "te quedarán";
      what.classList.toggle("mal", has && left < 0);
      b.querySelector("[data-queda]").textContent = eurosInt(has ? Math.abs(left) : spent) + " €";
      b.querySelector(".fill").style.height = (has ? Math.max(0, Math.min(100, (spent / c.budgetCents) * 100)) : 0) + "%";
    }
  }

  // La elegida, a la vista. Se mueve solo la lista: scrollIntoView, en el iPhone y con el teclado abierto, sube la pantalla entera
  // y esconde el campo en el que se escribe.
  function showPicked(behavior) {
    const box = q(".elegir");
    const tile = box.querySelector('[aria-pressed="true"]');
    if (!tile) return;
    const [b, t] = [box.getBoundingClientRect(), tile.getBoundingClientRect()];
    const top = Math.min(0, t.top - b.top - 6) || Math.max(0, t.bottom - b.bottom + 6);
    if (top) box.scrollBy({ top, behavior });
  }

  function markCat() {
    for (const b of q(".elegir").children) if (b.dataset.id) b.setAttribute("aria-pressed", Number(b.dataset.id) === st.cat ? "true" : "false");
    q(".campos").classList.toggle("falta", !conceptOf());
    const button = q("[data-save]");
    const ready = st.cat !== null && !!conceptOf();
    if (!editing) {
      if (button.hidden !== ready) return;
      button.hidden = !ready;
      // El botón le quita sitio a las categorías: la elegida sigue a la vista.
      if (ready) showPicked("auto");
      return;
    }
    button.disabled = !ready;
    button.textContent = !conceptOf() ? "Escribe el concepto" : fixedId ? "Guardar cambios" : "Guardar gasto";
  }

  function pick(id) {
    if (st.saving) return;
    st.cat = id;
    st.picked = true;
    markCat();
  }

  const dayOf = () => Number(dayKey(st.other).slice(8));

  function when() {
    if (st.date === "ayer") return Date.now() - 86400000;
    if (st.date === "otra" && st.other) return st.other;
    return Date.now();
  }

  // ---------- Guardado ----------
  // La pantalla se queda del color de la categoría. saved: { id, body, offline }.
  function showDone({ id, body, offline }) {
    const cat = st.cats.find((c) => c.id === st.cat);
    const card = st.cards.find((k) => k.id === st.card);
    const done = html(`
      <div class="guardado tinte">
        <div>
          <span class="plop papel ic-circle" style="width:112px;height:112px;margin-bottom:14px;border:1.5px solid var(--line);box-sizing:border-box">${iconSize(ICON.check, 56)}</span>
          <div data-title style="font-size:30px;font-weight:800;letter-spacing:-.8px;line-height:1.1;overflow-wrap:anywhere"></div>
          <div data-sub style="font-size:16px;font-weight:600"></div>
          <span data-left class="pill pop" style="visibility:hidden;margin-top:8px;font-size:15px;background:var(--ink);border-color:var(--ink);color:var(--on-ink)">·</span>
        </div>
        <div class="error" role="alert" style="color:inherit"></div>
        <button type="button" data-again class="btn">Añadir otro</button>
        <div><button type="button" data-undo class="btn">Deshacer</button><button type="button" data-home class="btn btn-dark">Listo</button></div>
      </div>
    `);
    done.style.setProperty("--color", cat.color);
    done.querySelector(".ic-circle").style.background = cat.color;
    done.querySelector("[data-title]").textContent = "Guardado en " + cat.name;
    done.querySelector("[data-sub]").textContent = `${body.sharedCents ? `Pagas ${euros(body.amountCents)} de ${euros(body.amountCents + body.sharedCents)}` : euros(body.amountCents)} · ${card ? card.name : "Efectivo"} · ${body.repeat ? "cada mes" + (body.endMonth ? " hasta " + monthLabel(body.endMonth) : "") : dayLabel(body.date)}`;
    const left = done.querySelector("[data-left]");
    if (offline) {
      left.textContent = "Pendiente de enviar";
      left.style.visibility = "visible";
      left.insertAdjacentHTML("afterend", `<span style="font-size:14px;font-weight:600;line-height:1.35">Guardado en este móvil. Se enviará solo al volver la conexión.</span>`);
    }
    // Con fecha futura aún no cuenta en la categoría.
    else if (dayKey(body.date) > dayKey(Date.now())) {
      left.textContent = "Contará desde el " + dateText(body.date);
      left.style.visibility = "visible";
    }
    // Cómo queda la categoría tras apuntarlo (solo si tiene presupuesto).
    else api("/month?month=" + monthKey(body.date))
      .then((data) => {
        const c = data.categories.find((x) => x.id === cat.id);
        if (!c || !(c.budgetCents > 0)) return;
        const rest = leftShown(c.budgetCents, c.spentCents);
        left.textContent = rest >= 0 ? `${rest === 100 ? "queda" : "quedan"} ${eurosInt(rest)} €` : `te has pasado ${eurosInt(-rest)} €` + (data.plan && data.plan.cutCents ? ` · recorta ${eurosInt(data.plan.cutCents)} €` : "");
        left.style.visibility = "visible";
      })
      .catch(() => {});
    done.querySelector("[data-again]").addEventListener("click", () => {
      Object.assign(st, clean());
      merchant.value = concept.value = "";
      q("[data-place]").hidden = true;
      q("[data-more]").hidden = false;
      clientKey = newKey();
      keys.setValue("");
      drawData();
      step(1);
      leave(done);
    });
    // Se borra lo apuntado y se vuelve al segundo paso, con todo como estaba.
    const undo = done.querySelector("[data-undo]");
    undo.addEventListener("click", async () => {
      busy(undo, true);
      done.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        // Sin conexión basta con sacarlo de la cola. Si ya había salido, la misma clave devuelve cuál es.
        if (offline && queuedOne(body.clientKey)) dequeue(body.clientKey);
        else await api(`/charges/${offline ? (await api("/charges", body)).id : id}/delete`, { undo: true });
        clientKey = newKey();
        st.month = null;
        loadMonth();
        drawCats();
        leave(done);
      } catch (err) {
        done.querySelector(".error").textContent = err.message;
        busy(undo, false);
        done.querySelectorAll("button").forEach((b) => (b.disabled = false));
      }
    });
    done.querySelector("[data-home]").addEventListener("click", () => back("/"));
    // Las olas de la categoría lo tapan todo y al retirarse está el "Guardado en…".
    if (reduced()) el.append(done);
    else waves(el, { color: cat.color, icon: cat.icon }, () => el.append(done));
  }

  function leave(done) {
    if (reduced()) return done.remove();
    done.style.pointerEvents = "none";
    done.animate([{ transform: "none" }, { transform: "translateY(-102%)" }], { duration: 420, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" }).finished.then(() => done.remove(), () => done.remove());
  }

  const dataNow = () => ({ amountCents: cents(), sharedCents: st.shared, merchant: merchant.value.trim(), concept: conceptOf(), categoryId: st.cat, cardId: st.card });

  // Gasto fijo con el pago de este mes ya cobrado: se pregunta si el cambio vale también para él. Cerrar la hoja no guarda nada.
  function askThisMonth() {
    const month = monthLabel(monthKey(Date.now()));
    const { sheet, close } = openSheet(`¿Cambiar también el de ${month}?`, "El pago de este mes ya se ha cobrado. Los de meses pasados no cambian.");
    const box = html(`<div style="margin-top:20px"><button type="button" class="btn btn-lima"></button><button type="button" class="btn btn-white" style="margin-top:8px">Solo los próximos</button></div>`);
    const [yes, no] = box.children;
    yes.textContent = `Sí, también el de ${month}`;
    for (const [b, also] of [[yes, true], [no, false]])
      b.addEventListener("click", () => {
        close();
        save(also);
      });
    sheet.append(box);
  }

  // thisMonth: cambiar también el pago de este mes; sin decirlo, se pregunta si hace falta.
  async function save(thisMonth) {
    if (!valid() || st.cat === null || !conceptOf() || st.saving) return;
    if (fixedId && st.charged && thisMonth === undefined && JSON.stringify(dataNow()) !== st.before) return askThisMonth();
    st.saving = true;
    fail("");
    el.classList.add("guardando");
    const button = q("[data-save]");
    busy(button, true);
    try {
      const body = dataNow();
      if (fixedId) {
        await api("/fixed/" + fixedId, { ...body, day: dayOf(), endMonth: endMonth(), thisMonth: thisMonth === true });
        return back("/fijos");
      }
      if (wait && !queuedOne(wait.key)) throw new Error("Este gasto ya se ha enviado. Corrígelo desde Historial.");
      Object.assign(body, { date: when(), repeat: st.repeat, endMonth: st.repeat ? endMonth() : null, clientKey });
      try {
        const res = await api("/charges", body);
        if (wait) {
          // Había llegado al servidor sin que lo supiéramos: se le pasan las correcciones.
          if (res.already) await api("/charges/" + res.id, { amountCents: body.amountCents, sharedCents: body.sharedCents, categoryId: body.categoryId, cardId: body.cardId, date: body.date, concept: body.concept, ...(body.merchant ? { merchant: body.merchant } : {}) });
          dequeue(wait.key);
          return back("/historial");
        }
        showDone({ id: res.id, body });
      } catch (err) {
        if (!err.offline) throw err;
        enqueue(body);
        if (wait) return back("/historial");
        showDone({ body, offline: true });
      }
    } catch (err) {
      fail(err.message);
    } finally {
      st.saving = false;
      el.classList.remove("guardando");
      busy(button, false);
    }
  }
  q("[data-save]").addEventListener("click", () => save());

  // Lo guardado, otra vez en el teclado: 1250 -> "12,5"
  const typed = (c) => (Math.abs(c) / 100).toFixed(2).replace(/\.?0+$/, "").replace(".", ",");

  if (editing) {
    const del = q("[data-delete]");
    let sure = false;
    del.addEventListener("click", async () => {
      if (!sure) {
        sure = true;
        del.classList.add("danger");
        q("[data-del-hint]").textContent = fixedId ? "Toca otra vez la papelera. Los pagos ya apuntados no se borran." : "Toca otra vez la papelera para borrarlo.";
        return;
      }
      if (wait) {
        dequeue(wait.key);
        return back("/historial");
      }
      try {
        await api(`/fixed/${fixedId}/delete`, {});
        back("/fijos");
      } catch (err) {
        fail(err.message);
      }
    });
    if (wait && wait.error) fail(wait.error);
  }

  drawAmount();
  drawData();

  if (fixedId) {
    // Editar un gasto fijo: se rellena con lo que tiene. Los cambios valen para los próximos meses.
    api("/fixed")
      .then((data) => {
        const f = data.items.find((x) => x.id === fixedId);
        if (!f) throw new Error("Ese gasto fijo ya no existe.");
        const cat = data.categories.find((c) => c.id === f.categoryId);
        Object.assign(st, { cats: data.categories, cards: data.cards, cat: f.categoryId, firstCat: f.categoryId, card: f.cardId, picked: true, refund: f.amountCents < 0, shared: f.sharedCents || 0, date: "otra" });
        // El 31 se conserva aunque el próximo mes sea más corto.
        st.other = new Date(2026, 0, f.day, 12).getTime();
        st.next = f.nextMonth;
        st.months = f.endMonth ? monthsFrom(f.nextMonth, f.endMonth) : null;
        merchant.value = cat && cat.name === f.name ? "" : f.name;
        concept.value = f.concept || "";
        if (merchant.value) showPlace();
        st.firstCard = f.cardId;
        keys.setValue(typed(f.amountCents + st.shared));
        st.charged = f.charged;
        st.before = JSON.stringify(dataNow());
        drawData();
      })
      .catch((err) => fail(err.message));
    return el;
  }

  api("/charges/new")
    .then((data) => {
      st.cats = data.categories;
      st.cards = data.cards;
      st.merchants = data.merchants;
      st.firstCard = st.card = data.cardId; // la del último gasto a mano
      if (wait) {
        const w = wait.body;
        Object.assign(st, { cat: st.cats.some((c) => c.id === w.categoryId) ? w.categoryId : null, card: w.cardId, picked: true, refund: w.amountCents < 0, shared: w.sharedCents || 0, repeat: !!w.repeat, months: w.endMonth ? monthsFrom(monthKey(w.date), w.endMonth) : null, date: { hoy: "hoy", ayer: "ayer" }[dayLabel(w.date)] || "otra", other: w.date });
        merchant.value = w.merchant || "";
        concept.value = w.concept || "";
        if (merchant.value) showPlace();
        keys.setValue(typed(w.amountCents + st.shared));
      }
      drawData();
      if (!q('[data-paso="2"]').hidden) drawCats();
    })
    .catch((err) => fail(err.message));
  loadMonth(); // para que el segundo paso salga ya con las cifras

  return el;
}
