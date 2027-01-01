// Pantalla "Por revisar": los pagos de Apple Pay sin categoría, de uno en uno. Se elige la categoría y el botón de abajo lo guarda y pasa al siguiente.
import { api, changed, onReturn } from "../api.js";
import { go } from "../app.js";
import { html, ICON, iconSize } from "../dom.js";
import { euros, inMonth, monthKey, when } from "../format.js";
import { amountSheet, cardSheet, categoryTiles, deleteCharge, dots, drawEuros, merchantEditor, openSheet, sharedSheet, switchRow, undoBar } from "../components.js";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function renderPorRevisar() {
  let queue = []; // los que faltan; el primero es el que se ve
  let total = 0; // los de esta tanda, para la barra de arriba
  let categories = [];
  let merchants = [];
  let loaded = false;
  let saving = false;
  let discarding = false;

  const el = html(`
    <div class="screen revisar">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Por revisar</span>
        <button type="button" data-discard class="round-btn dash" aria-label="Descartar este pago" hidden>${ICON.trash}</button>
      </div>
      <div data-box hidden>
        <div data-steps class="tramos" role="img"></div>
        <div data-hint class="hint-danger" style="text-align:center"></div>
        <div data-hero aria-live="polite">
          <div data-amount class="euros"><span></span><em>€</em></div>
          <button type="button" data-name data-press aria-label="Cambiar el nombre del comercio"><span></span>${iconSize(ICON.edit, 17)}</button>
          <div data-sub></div>
          <div data-extra></div>
        </div>
        <div data-cats class="tejas noscroll"></div>
        <div data-foot><button type="button" data-skip>Saltar</button></div>
        <button type="button" data-ok class="btn btn-lima"></button>
      </div>
      <div data-end hidden></div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const error = q(".error");
  const remember = switchRow("Recordar para la próxima vez", true, (v) => (queue[0].remember = v));
  q("[data-foot]").prepend(remember);

  // Lo que se va eligiendo de cada pago, encima de lo que manda el servidor.
  const prepare = (it) => ({ ...it, name: it.merchant, marked: it.suggestedCategoryId, remember: true, shared: it.sharedCents || 0, parts: null });

  // from: 1 entra desde la derecha (el siguiente), -1 desde la izquierda (vuelve uno), 0 sin moverse.
  function draw(from = 0) {
    const it = queue[0];
    q("[data-box]").hidden = q("[data-discard]").hidden = !it;
    q("[data-end]").hidden = !!it || !loaded;
    if (!it) return drawEnd();
    drawSteps();
    drawDiscard();
    drawEuros(q("[data-amount]"), it.amountCents - it.shared);
    q("[data-name] > span").textContent = it.name;
    // Con tarjetas que se llaman igual, la elegida aquí.
    const card = it.cardCheck ? it.cardOptions.find((k) => k.id === it.cardId) : it.card;
    q("[data-sub]").textContent = `${when(it.occurredAt)} · ${card ? `${card.name} ···· ${card.last4}` : it.cardCheck ? "Elige la tarjeta" : it.walletCard || "Tarjeta desconocida"}`;
    drawExtra(it);
    remember.set(it.remember);
    q("[data-skip]").hidden = queue.length < 2;
    drawCats(it);
    drawOk(it);
    if (from && !reduced())
      [q("[data-hero]"), q("[data-cats]")].forEach((part, i) =>
        part.animate([{ translate: `${from * 70}px 0`, opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 420, delay: i * 45, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" })
      );
  }

  // Un tramo por pago; si son muchos, una sola barra.
  function drawSteps() {
    const box = q("[data-steps]");
    const at = total - queue.length + 1;
    box.setAttribute("aria-label", `Pago ${at} de ${total}`);
    box.replaceChildren(
      ...(total > 12
        ? [html(`<i class="barra"><b style="scale:${at / total} 1"></b></i>`)]
        : Array.from({ length: total }, (_, i) => html(`<i${i < at ? ' class="on"' : ""}></i>`)))
    );
    box.hidden = total < 2;
  }

  // Lo que hace falta mirar en algunos pagos: importe sin leer o en otra moneda, tarjeta dudosa o sin guardar.
  function drawExtra(it) {
    const chip = (icon, text, onClick, href) => {
      const b = html(`<${href ? "a" : 'button type="button"'} class="chip" data-press>${iconSize(icon, 18)}<span></span></${href ? "a" : "button"}>`);
      b.querySelector("span").textContent = text;
      if (href) b.href = href;
      else b.addEventListener("click", onClick);
      return b;
    };
    const list = [];
    if (it.amountRaw !== null) list.push(chip(ICON.edit, it.amountCents ? `Llegó como ${it.amountRaw} · Escribir en euros` : "Falta el importe · Escribirlo", () => askAmount(it)));
    if (it.cardCheck) list.push(chip(ICON.card, it.cardId ? "Cambiar la tarjeta" : "Elegir la tarjeta", () => askCard(it)));
    else if (!it.card && it.walletCard) list.push(chip(ICON.plus, "Guardar esta tarjeta en Dipper", null, "#/tarjeta?wallet=" + encodeURIComponent(it.walletCard)));
    // Compartido: arriba queda tu parte y aquí, lo que pagaste y lo que se resta.
    if (it.amountCents > 0) {
      const b = chip(ICON.shared, it.shared ? `Pagaste ${euros(it.amountCents)} · te devuelven ${euros(it.shared)}` : "Fue compartido", () =>
        sharedSheet({ paid: it.amountCents, shared: it.shared, parts: it.parts }, ({ cents, parts }) => {
          Object.assign(it, { shared: cents, parts });
          draw();
        })
      );
      if (it.shared) {
        b.classList.add("papel");
        b.style.cssText = "background:#A9D8FF;border:1.5px solid var(--line)";
      }
      list.push(b);
    }
    q("[data-extra]").replaceChildren(...list);
  }

  // Lo habitual ya viene marcado: entonces basta con confirmar.
  function drawOk(it) {
    const cat = categories.find((c) => c.id === it.marked);
    q("[data-ok]").disabled = !cat;
    q("[data-ok]").textContent = cat ? `Guardar en ${cat.name}` : "Elige una categoría";
  }

  function drawCats(it) {
    const box = q("[data-cats]");
    box.replaceChildren(...categoryTiles(categories, it.marked, monthKey(it.occurredAt), (id) => {
      if (saving || it !== queue[0]) return;
      it.marked = id;
      draw();
    }));
    const mark = box.querySelector("[aria-pressed=true]");
    if (!mark) return;
    if (it.marked === it.suggestedCategoryId) mark.append(html(`<span class="sugerida">Lo habitual</span>`));
    // Si queda fuera de la vista se baja hasta ella, solo dentro de la rejilla.
    const over = mark.offsetTop + mark.offsetHeight + 12 - box.clientHeight;
    box.scrollTop = Math.max(0, over);
  }

  function drawEnd() {
    if (!loaded) return;
    const end = html(`
      <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px">
        <div class="stick" style="width:120px;height:120px;border-radius:28px;border:1.5px solid var(--line);background:var(--surface);display:flex;align-items:center;justify-content:center;margin-bottom:8px">
          <span aria-hidden="true" style="display:flex;padding-left:8px">${dots(28)}</span>
        </div>
        <div style="font-size:28px;font-weight:800;letter-spacing:-.6px">Todo al día</div>
        <div style="font-size:16px;font-weight:500;color:var(--muted)">No queda ningún pago por revisar.</div>
        <button type="button" class="btn btn-lima" style="margin-top:14px">Volver al inicio</button>
      </div>
    `);
    end.querySelector("button").addEventListener("click", () => go("/"));
    q("[data-end]").replaceChildren(end);
  }

  // ---------- Lo que falta antes de guardar ----------
  function askAmount(it, then) {
    amountSheet({ cents: it.amountCents, raw: it.amountRaw }, async (cents) => {
      error.textContent = "";
      try {
        await api(`/charges/${it.id}`, { amountCents: cents, sharedCents: 0 });
        Object.assign(it, { amountCents: cents, amountRaw: null, shared: 0, parts: null });
        draw();
        if (then) then();
      } catch (err) {
        error.textContent = err.message;
      }
    });
  }
  function askCard(it, then) {
    cardSheet(it.cardOptions, it.cardId, (id) => {
      it.cardId = id;
      draw();
      if (then) then();
    }, undefined, { title: "Tienes varias tarjetas con este nombre. ¿Con cuál pagaste?", cash: false });
  }

  // ---------- Guardar y deshacer ----------
  async function pick(it, categoryId) {
    if (saving || it !== queue[0]) return;
    it.marked = categoryId;
    if (!it.amountCents) return askAmount(it, () => pick(it, categoryId));
    if (it.cardCheck && !it.cardId) return askCard(it, () => pick(it, categoryId));
    error.textContent = "";
    saving = true;
    draw();
    try {
      const body = { categoryId, remember: it.remember, sharedCents: it.shared };
      if (it.name !== it.merchant) body.name = it.name;
      if (it.cardCheck) body.cardId = it.cardId;
      const { appliedIds } = await api(`/pending/${it.id}/confirm`, body);
      // Recordar el comercio coloca también sus otros pagos que estaban esperando.
      const others = queue.filter((x) => x !== it && appliedIds.includes(x.id));
      queue = queue.filter((x) => x !== it && !others.includes(x));
      const cat = categories.find((c) => c.id === categoryId);
      undoBar(others.length ? `${others.length + 1} pagos guardados en ${cat.name}` : `Guardado en ${cat.name}`, async () => {
        await api(`/pending/${it.id}/undo`, { forgetRule: it.remember, appliedIds });
        if (!el.isConnected) return changed();
        queue = [it, ...others, ...queue];
        draw(-1);
      });
      saving = false;
      draw(1);
    } catch (err) {
      saving = false;
      error.textContent = err.message;
      draw();
    }
  }

  q("[data-ok]").addEventListener("click", () => queue[0] && queue[0].marked && pick(queue[0], queue[0].marked));

  q("[data-skip]").addEventListener("click", () => {
    if (saving) return;
    discarding = false;
    queue.push(queue.shift());
    draw(1);
  });

  q("[data-name]").addEventListener("click", () => {
    const it = queue[0];
    const { sheet, close } = openSheet("¿Dónde ha sido?");
    let marked = null;
    const editor = merchantEditor({
      value: it.name,
      raw: it.merchantRaw,
      merchants,
      categories,
      max: 6,
      onPick: (m) => (marked = m),
      onDone: (name) => {
        close();
        if (name) it.name = name;
        // Es uno de tus comercios: se marca su categoría.
        if (marked && marked.name === name && categories.some((c) => c.id === marked.categoryId && inMonth(c, monthKey(it.occurredAt)))) it.marked = it.suggestedCategoryId = marked.categoryId;
        draw();
      },
    });
    sheet.append(editor);
    editor.start();
  });

  // Descartar: un pago que no es tuyo o que no quieres contar. Dos toques, como toda papelera.
  function drawDiscard() {
    q("[data-discard]").classList.toggle("danger", discarding);
    q("[data-hint]").textContent = discarding ? "Toca otra vez la papelera para borrar este pago." : "";
  }
  q("[data-discard]").addEventListener("click", async () => {
    if (saving) return;
    discarding = !discarding;
    if (discarding) return drawDiscard();
    const it = queue[0];
    error.textContent = "";
    saving = true;
    try {
      await deleteCharge(it.id); // deja su propio Deshacer
      queue = queue.filter((x) => x !== it);
      total--;
      saving = false;
      draw(1);
    } catch (err) {
      saving = false;
      error.textContent = err.message;
      drawDiscard();
    }
  });

  function load() {
    return api("/pending").then((data) => {
      if (saving) return;
      categories = data.categories;
      merchants = data.merchants || [];
      // Se quitan los que ya no esperan y se añaden los nuevos al final, sin tocar lo que haya a medias.
      const first = queue[0];
      const kept = queue.filter((x) => data.items.some((it) => it.id === x.id));
      // Lo de la tarjeta sí se pone al día: puede que se acabe de guardar en Dipper.
      let cardMoved = false;
      for (const x of kept) {
        const { card, walletCard, cardCheck, cardOptions } = data.items.find((it) => it.id === x.id);
        cardMoved ||= JSON.stringify([x.card, x.cardCheck]) !== JSON.stringify([card, cardCheck]);
        Object.assign(x, { card, walletCard, cardCheck, cardOptions });
      }
      const fresh = data.items.filter((it) => !kept.some((x) => x.id === it.id)).map(prepare);
      const done = total - queue.length;
      queue = [...kept, ...fresh];
      total = done + queue.length;
      const same = loaded && first === queue[0];
      loaded = true;
      if (!same || cardMoved || fresh.length || !queue.length) draw();
    });
  }
  load().catch((err) => (error.textContent = err.message));
  onReturn(el, () => loaded && !saving && load().catch(() => {}));

  return el;
}
