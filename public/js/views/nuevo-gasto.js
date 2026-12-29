// Pantalla "Nuevo gasto" (NuevoGasto.dc.html). Sube desde abajo; se cierra con la ✕.
import { api } from "../api.js";
import { dequeue, enqueue, queuedOne } from "../cola.js";
import { back } from "../nav.js";
import { waves } from "../olas.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { dayKey, dayLabel, euros, eurosInt, leftShown, monthKey } from "../format.js";
import { categoryIcon } from "../icons.js";
import { bigAmount, cardChips, keypad, newCategoryChip } from "../components.js";

// Con ?cola=CLAVE corrige un gasto apuntado sin conexión que aún no se ha enviado (ver cola.js).
// Con ?fijo=ID edita un gasto fijo: el mismo formulario, con el día del mes en lugar de la fecha.
export function renderNuevoGasto(params) {
  const fixedId = Number(params.get("fijo")) || null;
  const low = matchMedia("(max-height: 720px), (max-width: 380px)").matches; // iPhone SE y mini: ver .nuevo en style.css
  const wait = queuedOne(params.get("cola")); // apuntado sin conexión
  const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  let clientKey = wait ? wait.key : newKey(); // la misma mientras se reintenta: no se apunta dos veces
  const st = { refund: false, repeat: params.get("repetir") === "1", picked: false, merchants: [], amount: "", cat: null, card: null, date: "hoy", other: null, cats: [], cards: [], saving: false };

  const el = html(`
    <div class="screen nuevo">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Cerrar">${ICON.close}</a>
        <span class="title">${fixedId ? "Gasto fijo" : wait ? "Pendiente de enviar" : "Nuevo gasto"}</span>
        ${fixedId || wait ? `<button type="button" data-delete class="round-btn dash" aria-label="${fixedId ? "Borrar gasto fijo" : "Borrar gasto"}">${ICON.trash}</button>` : `<span style="width:44px"></span>`}
      </div>
      <div data-del-hint class="hint-danger"></div>

      <div data-amount-box></div>

      <div class="campos card-box">
      <div style="min-width:0;position:relative;z-index:3;display:flex">
        <label style="flex:1;min-width:0">
          <span style="display:flex;color:var(--muted)">${ICON.store}</span>
          <input name="merchant" class="en-fila" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" aria-label="Comercio o nota" placeholder="¿Dónde? Mercadona…">
        </label>
        <button type="button" data-more class="toggle mas-concepto">+ Concepto</button>
        <div data-matches class="card-box" style="position:absolute;top:50px;left:0;right:0;border-radius:16px;overflow:hidden;box-shadow:0 14px 30px rgba(27,27,31,.18)" hidden></div>
      </div>

      <label data-concept hidden style="min-width:0">
        <span style="display:flex;color:var(--muted)">${ICON.edit}</span>
        <input name="concept" class="en-fila" type="text" maxlength="80" autocomplete="off" aria-label="Concepto" placeholder="Concepto">
      </label>
      </div>

      <div style="flex:none">
        <div data-cat-label class="label solo-alto" style="margin-bottom:6px">Categoría</div>
        <div data-cats class="noscroll dos-filas"><div></div><div></div></div>
      </div>

      <div style="flex:none">
        <div data-cards class="noscroll" style="display:flex;gap:8px;overflow-x:auto;margin:-4px -20px;padding:4px 20px"></div>
      </div>

      <div data-dates role="group" aria-label="${fixedId ? "Día del mes" : "Fecha"}" class="noscroll" style="flex:none;display:flex;gap:8px;overflow-x:auto;margin:0 -20px;padding:0 20px"></div>

      <div data-keys-box></div>

      <div class="error" role="alert"></div>
      <button type="button" data-save class="btn btn-lima" style="flex:none" disabled>${fixedId ? "Guardar cambios" : "Guardar gasto"}</button>
    </div>
  `);

  const q = (s) => el.querySelector(s);
  const value = () => parseFloat(st.amount.replace(",", ".")) || 0;
  const cents = () => Math.round(value() * 100) * (st.refund ? -1 : 1);
  const canSave = () => value() > 0 && st.cat !== null && !st.saving;

  // Importe y teclado: los mismos componentes que la hoja de Presupuesto.
  const toggles = html(`<div style="display:flex;gap:8px"></div>`);
  const toggle = (key, label, color) => {
    const b = html(`<button type="button" class="chip hit"></button>`);
    b.textContent = label;
    const paint = () => {
      b.classList.toggle("on", st[key]);
      b.style.background = st[key] ? color : "";
      b.setAttribute("aria-pressed", st[key] ? "true" : "false");
    };
    b.addEventListener("click", () => {
      st[key] = !st[key];
      paint();
      draw();
    });
    paint();
    b.paint = paint;
    toggles.append(b);
    return b;
  };
  const refundChip = toggle("refund", "Devolución", "#98EBC6");
  const repeatChip = fixedId ? null : toggle("repeat", "Cada mes", "#CDB6FF");
  const amountEl = bigAmount("importe", toggles);
  q("[data-amount-box]").replaceWith(amountEl);
  const keys = keypad({
    style: "flex:1;min-height:194px;", // 4 teclas de 44 px y sus huecos
    onChange: (v) => {
      st.amount = v;
      draw();
    },
  });
  q("[data-keys-box]").replaceWith(keys);

  function drawAmount() {
    amountEl.show(st.amount === "" || !st.refund ? st.amount : "-" + st.amount);
    // Con importe y sin categoría, el botón apagado dice lo que falta.
    if (value() > 0 && st.cat === null) q("[data-save]").textContent = "Elige una categoría";
    else q("[data-save]").textContent = fixedId ? "Guardar cambios" : st.repeat ? "Guardar y repetir" : st.refund ? "Guardar devolución" : "Guardar gasto";
    q("[data-save]").disabled = !canSave();
  }

  const newCat = newCategoryChip((c) => {
    st.cats.push(c);
    st.cat = c.id;
    st.picked = true;
    drawCats();
    drawAmount();
    newCat.scrollIntoView({ inline: "end", block: "nearest" });
  });
  newCat.style.fontSize = "15px";

  // El concepto se usa poco: ocupa sitio solo cuando se pide (o si ya lo tiene).
  function showConcept(focus) {
    q("[data-concept]").hidden = false;
    q("[data-more]").hidden = true;
    merchant.placeholder = "¿Dónde?"; // los dos campos comparten fila
    if (focus) q("[name=concept]").focus();
  }
  q("[data-more]").addEventListener("click", () => showConcept(true));

  // Al escribir el comercio: los tuyos que coinciden y, si aún no has elegido categoría, la que le toca.
  const merchant = q("[name=merchant]");
  const matches = q("[data-matches]");
  const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  let suggestTimer = null;
  function setSuggested(id) {
    if (st.picked || !st.cats.some((c) => c.id === id)) return;
    st.cat = id;
    q("[data-cat-label]").textContent = "Categoría · sugerida";
    drawCats();
    drawAmount();
    q("[data-cats]").querySelector("[aria-pressed=true]")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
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
        api("/suggest?comercio=" + encodeURIComponent(text))
          .then((r) => merchant.value.trim() === text && setSuggested(r.categoryId))
          .catch(() => {}),
      300
    );
  });
  merchant.addEventListener("keydown", (e) => e.key === "Enter" && merchant.blur());
  merchant.addEventListener("blur", () => setTimeout(() => (matches.hidden = true), 150));

  function drawCats() {
    // Dos filas que se deslizan juntas: cada categoría va a la fila más corta, así las primeras quedan a la vista.
    const rows = [...q("[data-cats]").children];
    const long = [0, 0];
    const chips = [
      ...st.cats.map((c) => {
        const on = st.cat === c.id;
        const b = html(`<button type="button" style="flex:none;height:44px;box-sizing:border-box;padding:0 14px 0 12px;border-radius:99px;display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:var(--ink);cursor:pointer;white-space:nowrap;transition:background .2s,transform .3s cubic-bezier(.3,1.6,.5,1)"></button>`);
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.classList.toggle("papel", on);
        b.style.background = on ? c.color : "var(--surface)";
        b.style.border = on ? "1.5px solid var(--ink)" : "1.5px solid var(--line)";
        b.style.transform = on ? "translateY(-2px)" : "none";
        b.innerHTML = categoryIcon(c.icon, 20);
        b.append(c.name);
        b.addEventListener("click", () => {
          st.cat = c.id;
          st.picked = true;
          q("[data-cat-label]").textContent = "Categoría";
          drawCats();
          drawAmount();
        });
        return b;
      }),
      newCat,
    ];
    const put = [[], []];
    for (const chip of chips) {
      const i = long[0] <= long[1] ? 0 : 1;
      put[i].push(chip);
      long[i] += chip.textContent.length + 8; // 8: lo que ocupan icono y márgenes, en letras
    }
    rows.forEach((r, i) => r.replaceChildren(...put[i]));
  }

  function drawCards() {
    q("[data-cards]").replaceChildren(
      ...cardChips(st.cards, st.card, (id) => {
        st.card = id;
        drawCards();
      }, st.firstCard)
    );
  }

  // Las pastillas de fecha se crean una vez y luego solo se actualizan: si se redibujaran
  // mientras el calendario del iPhone está abierto, este se cerraría solo.
  const PILL = "flex:none;position:relative;height:44px;box-sizing:border-box;padding:0 14px;border-radius:99px;display:flex;align-items:center;gap:6px;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden";
  const datePills = {};

  function buildDates() {
    const box = q("[data-dates]");
    for (const [id, label] of fixedId ? [] : [["hoy", "Hoy"], ["ayer", "Ayer"]]) {
      const b = html(`<button type="button" style="${PILL}"></button>`);
      b.textContent = label;
      b.addEventListener("click", () => {
        st.date = id;
        updateDates();
      });
      datePills[id] = b;
      box.append(b);
    }
    // "Otra fecha": no es un botón, sino una etiqueta con el selector de fecha nativo encima (invisible).
    const otra = html(`<label style="${PILL}">${ICON.calendar}<span data-otra-txt>Otra fecha</span></label>`);
    const input = document.createElement("input");
    input.type = "date";
    input.setAttribute("aria-label", "Otra fecha");
    input.style.cssText = "position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;-webkit-appearance:none;appearance:none;font-size:16px";
    input.addEventListener("change", () => {
      if (!input.value) return;
      const [y, m, d] = input.value.split("-").map(Number);
      st.other = new Date(y, m - 1, d, 12).getTime();
      st.date = "otra";
      updateDates();
    });
    otra.append(input);
    datePills.otra = otra;
    box.append(otra);
  }

  function updateDates() {
    for (const [id, b] of Object.entries(datePills)) {
      const on = st.date === id;
      b.style.background = on ? "var(--ink)" : "var(--surface)";
      b.style.color = on ? "var(--on-ink)" : "var(--ink)";
      b.style.border = on ? "1.5px solid var(--ink)" : "1.5px solid var(--line)";
      if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    datePills.otra.querySelector("[data-otra-txt]").textContent = st.date === "otra" && st.other ? (fixedId ? `Día ${dayOf()}` : dayLabel(st.other)) : "Otra fecha";
  }

  function draw() {
    drawAmount();
  }

  const dayOf = () => Number(dayKey(st.other).slice(8));

  function when() {
    if (st.date === "ayer") return Date.now() - 86400000;
    if (st.date === "otra" && st.other) return st.other;
    return Date.now();
  }

  function showDone(offline) {
    const cat = st.cats.find((c) => c.id === st.cat);
    const card = st.cards.find((k) => k.id === st.card);
    const done = html(`
      <div style="position:absolute;inset:0;z-index:10;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:32px;text-align:center">
        <div style="position:relative;width:200px;height:200px;margin-bottom:12px">
          <div class="plop" style="position:absolute;inset:0;box-sizing:border-box;border-radius:56px;border:1.5px solid var(--line);background:var(--surface);overflow:hidden">
            <div data-fill class="tinte" style="background:var(--tinte);position:absolute;left:0;right:0;bottom:0;height:62%"></div>
          </div>
          <span class="plop" style="position:absolute;left:68px;top:68px;display:flex">${iconSize(ICON.check, 64)}</span>
        </div>
        <div data-title style="font-size:30px;font-weight:800;letter-spacing:-.8px"></div>
        <div data-sub style="font-size:16px;font-weight:600;color:var(--muted)"></div>
        <span data-left class="pill pop papel" style="visibility:hidden">·</span>
        <button type="button" data-again class="btn btn-lima" style="margin-top:18px">Añadir otro</button>
        <button type="button" data-home class="btn btn-white">Volver al inicio</button>
      </div>
    `);
    done.querySelector("[data-fill]").style.setProperty("--color", cat ? cat.color : "#CDF56B");
    done.querySelector("[data-title]").textContent = "Guardado en " + (cat ? cat.name : "");
    if (offline) {
      const pill = done.querySelector("[data-left]");
      pill.textContent = "Pendiente de enviar";
      pill.style.background = "#FFC93C";
      pill.style.visibility = "visible";
      pill.insertAdjacentHTML("afterend", `<span style="font-size:14px;font-weight:500;line-height:1.35;color:var(--muted)">Guardado en este móvil. Se enviará solo al volver la conexión.</span>`);
    }
    // Cómo queda la categoría tras apuntarlo (solo si tiene presupuesto).
    else api("/month?month=" + monthKey(when()))
      .then((data) => {
        const c = data.categories.find((x) => x.id === st.cat);
        if (!c || !(c.budgetCents > 0)) return;
        const left = leftShown(c.budgetCents, c.spentCents);
        const pill = done.querySelector("[data-left]");
        pill.textContent = left >= 0 ? `quedan ${eurosInt(left)} €` : `te has pasado ${eurosInt(-left)} €` + (data.plan && data.plan.cutCents ? ` · recorta ${eurosInt(data.plan.cutCents)} €` : "");
        pill.style.background = c.state === "over" ? "#FFC2A1" : c.state === "near" ? "#FFC93C" : "#CDF56B";
        pill.style.visibility = "visible";
      })
      .catch(() => {});
    done.querySelector("[data-sub]").textContent = `${euros(cents())} · ${card ? card.name : "Efectivo"} · ${st.repeat ? "cada mes" : dayLabel(when())}`;
    done.querySelector("[data-again]").addEventListener("click", () => {
      keys.setValue("");
      st.cat = null;
      st.picked = st.refund = st.repeat = false;
      refundChip.paint();
      repeatChip.paint();
      q("[data-cat-label]").textContent = "Categoría";
      q("[name=merchant]").value = "";
      q("[name=concept]").value = "";
      q("[data-concept]").hidden = true;
      q("[data-more]").hidden = false;
      merchant.placeholder = "¿Dónde? Mercadona…";
      clientKey = newKey();
      done.remove();
      drawCats();
      draw();
    });
    done.querySelector("[data-home]").addEventListener("click", () => back("/"));
    // Las olas de la categoría lo tapan todo y al retirarse está el "Guardado en…".
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) el.append(done);
    else waves(el, { color: cat ? cat.color : "#CDF56B", icon: cat && cat.icon }, () => el.append(done));
  }

  const save = q("[data-save]");
  save.addEventListener("click", async () => {
    if (!canSave()) return;
    st.saving = true;
    busy(save, true);
    try {
      const body = {
        amountCents: cents(),
        merchant: q("[name=merchant]").value.trim(),
        concept: q("[name=concept]").value.trim(),
        categoryId: st.cat,
        cardId: st.card,
      };
      if (fixedId) {
        await api("/fixed/" + fixedId, { ...body, day: dayOf() });
        return back("/fijos");
      }
      if (wait && !queuedOne(wait.key)) throw new Error("Este gasto ya se ha enviado. Corrígelo desde Historial.");
      Object.assign(body, { date: when(), repeat: st.repeat, clientKey });
      try {
        const res = await api("/charges", body);
        if (wait) {
          // Había llegado al servidor sin que lo supiéramos: se le pasan las correcciones.
          if (res.already) await api("/charges/" + res.id, { amountCents: body.amountCents, categoryId: body.categoryId, cardId: body.cardId, date: body.date, concept: body.concept, ...(body.merchant ? { merchant: body.merchant } : {}) });
          dequeue(wait.key);
          return back("/historial");
        }
        showDone();
      } catch (err) {
        if (!err.offline) throw err;
        enqueue(body);
        if (wait) return back("/historial");
        showDone(true);
      }
    } catch (err) {
      q(".error").textContent = err.message;
    } finally {
      st.saving = false;
      busy(save, false);
      drawAmount();
    }
  });

  buildDates();
  if (low) q("[data-dates]").append(...toggles.children); // sin sitio arriba: van tras las fechas, deslizando
  updateDates();
  draw();
  if (wait) {
    const del = q("[data-delete]");
    let sure = false;
    del.addEventListener("click", () => {
      if (sure) {
        dequeue(wait.key);
        return back("/historial");
      }
      sure = true;
      del.classList.add("danger");
      q("[data-del-hint]").textContent = "Toca otra vez la papelera para borrarlo.";
    });
    if (wait.error) q(".error").textContent = wait.error;
  }
  if (fixedId) {
    // Editar un gasto fijo: se rellena con lo que tiene. Los cambios valen para los próximos meses.
    const del = q("[data-delete]");
    let sure = false;
    del.addEventListener("click", async () => {
      if (!sure) {
        sure = true;
        del.classList.add("danger");
        q("[data-del-hint]").textContent = "Toca otra vez la papelera. Los pagos ya apuntados no se borran.";
        return;
      }
      try {
        await api(`/fixed/${fixedId}/delete`, {});
        back("/fijos");
      } catch (err) {
        q(".error").textContent = err.message;
      }
    });
    api("/fixed")
      .then((data) => {
        const f = data.items.find((x) => x.id === fixedId);
        if (!f) throw new Error("Ese gasto fijo ya no existe.");
        const cat = data.categories.find((c) => c.id === f.categoryId);
        Object.assign(st, { cats: data.categories, cards: data.cards, cat: f.categoryId, card: f.cardId, picked: true, refund: f.amountCents < 0, date: "otra" });
        // El 31 se conserva aunque el próximo mes sea más corto.
        st.other = new Date(2026, 0, f.day, 12).getTime();
        merchant.value = cat && cat.name === f.name ? "" : f.name;
        q("[name=concept]").value = f.concept || "";
        if (f.concept) showConcept();
        refundChip.paint();
        keys.setValue((Math.abs(f.amountCents) / 100).toFixed(2).replace(/\.?0+$/, "").replace(".", ","));
        st.firstCard = f.cardId;
        drawCats();
        drawCards();
        updateDates();
        q("[data-cats]").querySelector("[aria-pressed=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
      })
      .catch((err) => (q(".error").textContent = err.message));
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
        Object.assign(st, { cat: st.cats.some((c) => c.id === w.categoryId) ? w.categoryId : null, card: w.cardId, picked: true, refund: w.amountCents < 0, repeat: !!w.repeat, date: { hoy: "hoy", ayer: "ayer" }[dayLabel(w.date)] || "otra", other: w.date });
        merchant.value = w.merchant || "";
        q("[name=concept]").value = w.concept || "";
        if (w.concept) showConcept();
        refundChip.paint();
        repeatChip.paint();
        keys.setValue((Math.abs(w.amountCents) / 100).toFixed(2).replace(/\.?0+$/, "").replace(".", ","));
        updateDates();
      }
      drawCats();
      drawCards();
    })
    .catch((err) => (q(".error").textContent = err.message));

  return el;
}
