// Pantalla "Pago" (nueva, acordada): cambiar la categoría, la tarjeta o el nombre del comercio de un pago, o borrarlo.
import { api, load } from "../api.js";
import { back } from "../nav.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { dayFull, dayKey, euros, timeOf, when } from "../format.js";
import { parseAmount } from "../importe.js";
import { cardChips, categoryChip, deleteCharge, merchantEditor, penButton, rawLine, switchRow } from "../components.js";

export function renderPago(params) {
  const id = Number(params.get("id"));
  const st = { amount: 0, originalAmount: 0, editingAmount: false, date: 0, originalDate: 0, sel: null, original: null, card: null, originalCard: null, categories: [], cards: [], charge: null, confirmDelete: false, name: "", originalName: "", editing: false, merchants: [] };

  const el = html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Pago</span>
        <button type="button" data-delete class="round-btn dash" aria-label="Borrar pago" hidden>${ICON.trash}</button>
      </div>
      <div class="pago" style="flex:1 0 auto;padding:8px 0 12px">
        <div data-del-hint class="hint-danger" style="margin-bottom:10px"></div>
        <div data-card class="card-box" style="border-radius:28px;padding:16px 18px" hidden>
          <div data-amount-box></div>
          <div data-merchant style="margin-top:10px"></div>
          <div data-sub style="margin-top:8px;font-size:14px;font-weight:600;color:var(--muted)"></div>
        </div>
        <div data-twin hidden style="margin-top:12px;padding:12px 14px;border:1.5px dashed var(--line-dash);border-radius:20px">
          <div data-twin-text style="font-size:15px;font-weight:700"></div>
          <div class="chips-fill" style="margin-top:10px">
            <button type="button" data-twin-del class="chip" style="justify-content:center">Borrar uno</button>
            <button type="button" data-twin-two class="chip" style="justify-content:center">No, son distintos</button>
          </div>
        </div>
        <div data-cats-wrap hidden style="margin-top:16px">
          <div class="label">Categoría</div>
          <div data-cats class="chips-fill" style="margin-top:8px"></div>
        </div>
        <div data-cards-wrap hidden style="margin-top:16px">
          <div class="label">Tarjeta</div>
          <div data-cards class="noscroll" style="display:flex;gap:8px;overflow-x:auto;margin:0 -20px;padding:8px 20px"></div>
        </div>
        <div data-more-wrap hidden class="card-box grupo" style="margin-top:12px">
          <label data-date-pill style="position:relative;cursor:pointer">
            <span style="display:flex;color:var(--muted)">${iconSize(ICON.calendar, 20)}</span>
            <span style="flex:1;font-size:16px;font-weight:600">Fecha</span>
            <span data-date-txt style="font-size:16px;font-weight:700"></span>
            <span style="display:flex;margin-left:-6px;color:var(--muted)">${ICON.chevron}</span>
          </label>
          <label>
            <span style="display:flex;color:var(--muted)">${iconSize(ICON.edit, 20)}</span>
            <input data-concept class="en-fila" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" aria-label="Concepto" placeholder="Concepto (opcional)">
          </label>
          <div style="padding-top:0;padding-bottom:0"><span data-refund></span></div>
        </div>
        <div class="error" role="alert" style="margin-top:8px"></div>
      </div>
      <div style="flex:none;position:sticky;bottom:0;z-index:4;padding-top:10px;background:var(--bg)"><button type="button" data-save class="btn btn-lima" disabled>Guardar</button></div>
    </div>
  `);

  const q = (s) => el.querySelector(s);
  const save = q("[data-save]");
  const del = q("[data-delete]");
  const error = q(".error");

  const changed = () => (st.sel !== st.original && st.sel !== null) || st.card !== st.originalCard || nameNow() !== st.originalName || st.date !== st.originalDate || st.amount !== st.originalAmount || conceptNow() !== st.originalConcept;
  const conceptNow = () => q("[data-concept]").value.trim().replace(/\s+/g, " ");
  // Si guarda sin tocar "Listo", vale lo que haya escrito.
  const nameNow = () => (st.editing && st.draft ? st.draft : st.name);

  // Importe con lápiz; al tocarlo, un campo numérico con "Listo". Vale la coma o el punto como decimal.
  function drawAmount() {
    const box = q("[data-amount-box]");
    if (st.editingAmount) {
      const form = html(`
        <form class="field has-btn" style="height:56px">
          <input data-input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-label="Importe en euros" class="campo-importe" style="font-size:28px;font-weight:800">
          <span style="font-size:22px;font-weight:700;color:var(--ink)">€</span>
          <button type="submit" class="toggle" style="text-decoration:underline">Listo</button>
        </form>
      `);
      const input = form.querySelector("[data-input]");
      input.value = st.amount ? euros(Math.abs(st.amount)).replace(" €", "") : "";
      const read = () => {
        const v = Math.round(parseAmount(input.value) * 100);
        if (!Number.isFinite(v) || v === 0) return null;
        if (v < 0 && !st.refund) refund.set((st.refund = true)); // escrito con su menos
        return st.refund ? -Math.abs(v) : v;
      };
      input.addEventListener("input", () => {
        const v = read();
        if (v !== null) st.amount = v;
        save.disabled = !changed();
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const v = read();
        if (v === null) return;
        st.amount = v;
        st.editingAmount = false;
        drawAmount();
        draw();
      });
      box.replaceChildren(form);
      requestAnimationFrame(() => {
        input.focus();
        input.select();
      });
      return;
    }
    const row = html(`<div style="display:flex;align-items:center;gap:10px"><span data-a style="font-size:52px;font-weight:800;line-height:1;letter-spacing:-2px"></span></div>`);
    row.querySelector("[data-a]").textContent = euros(st.amount);
    const pen = penButton(() => {
      st.editingAmount = true;
      drawAmount();
    });
    pen.setAttribute("aria-label", "Cambiar el importe");
    row.append(pen);
    box.replaceChildren(row);
  }

  // El teclado del iPhone no tiene el menos: el signo lo pone este interruptor.
  const refund = switchRow("Es una devolución", false, (on) => {
    st.refund = on;
    if (st.amount) st.amount = (on ? -1 : 1) * Math.abs(st.amount);
    if (!st.editingAmount) drawAmount();
    save.disabled = !changed();
  });
  q("[data-refund]").replaceWith(refund);

  // Nombre del comercio con lápiz; al tocarlo, el campo y las fichas de tus comercios.
  function drawMerchant() {
    const c = st.charge;
    const box = q("[data-merchant]");
    const raw = c.source === "applepay" ? c.merchantRaw : null;
    q("[data-more-wrap]").hidden = st.editing; // al cambiar el nombre se aparta, para que Guardar siga a la vista
    if (st.editing) {
      box.replaceChildren(
        merchantEditor({
          value: st.name,
          raw,
          merchants: st.merchants,
          categories: st.categories,
          max: 6,
          note: c.noMerchant ? undefined : "Se cambia en todos los pagos de este comercio.",
          fits: () => el.scrollHeight <= el.clientHeight + 1,
          onInput: (text) => {
            st.draft = text.replace(/\s+/g, " ");
            save.disabled = !changed();
          },
          onPick: (m) => {
            st.draft = m.name;
            if (st.categories.some((k) => k.id === m.categoryId)) st.sel = m.categoryId;
            draw();
          },
          onDone: (name) => {
            if (name) st.name = name;
            st.editing = false;
            drawMerchant();
            draw();
          },
        })
      );
      return;
    }
    const row = html(`<div style="display:flex;align-items:center;gap:8px"><span data-n style="min-width:0;font-size:22px;font-weight:800;letter-spacing:-.4px;overflow-wrap:anywhere"></span></div>`);
    row.querySelector("[data-n]").textContent = st.name;
    row.append(
      penButton(() => {
        st.editing = true;
        st.draft = st.name;
        drawMerchant();
      })
    );
    box.replaceChildren(row);
    if (raw) box.append(rawLine(raw, c.amountRaw));
  }

  function drawSub() {
    const c = st.charge;
    const card = st.cards.find((k) => k.id === st.card);
    const cardTxt = card
      ? `${card.name} ···· ${card.last4}`
      : st.card === null && st.card !== st.originalCard
        ? "Efectivo u otros"
        : c.walletCard || (c.source === "manual" ? "Efectivo u otros" : "Tarjeta desconocida");
    q("[data-sub]").textContent = `${when(st.date)} · ${cardTxt}`;
    q("[data-date-txt]").textContent = dayFull(st.date);
  }

  // Selector de fecha nativo (invisible) sobre la pastilla; se conserva la hora del pago. Vale cualquier día,
  // también de meses que aún no han llegado.
  function buildDate() {
    const input = document.createElement("input");
    input.type = "date";
    input.setAttribute("aria-label", "Fecha del pago");
    input.style.cssText = "position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;-webkit-appearance:none;appearance:none;font-size:16px";
    input.addEventListener("change", () => {
      if (!input.value) return;
      const [y, m, d] = input.value.split("-").map(Number);
      const t = new Date(st.originalDate);
      st.date = new Date(y, m - 1, d, t.getHours(), t.getMinutes()).getTime();
      drawSub();
      save.disabled = !changed();
    });
    q("[data-date-pill]").append(input);
    input.value = dayKey(st.date);
  }

  function draw() {
    q("[data-cats]").replaceChildren(
      ...st.categories.map((c) => {
        const onPick = (id) => {
          st.sel = id;
          draw();
        };
        return categoryChip(c, { on: st.sel === c.id, onPick });
      })
    );
    q("[data-cards]").replaceChildren(
      ...cardChips(
        st.cards,
        st.card,
        (cid) => {
          st.card = cid;
          draw();
        },
        st.originalCard
      )
    );
    drawSub();
    save.disabled = !changed();
    del.classList.toggle("danger", st.confirmDelete);
    q("[data-del-hint]").textContent = st.confirmDelete ? "Toca otra vez la papelera para borrar este pago." : "";
  }

  q("[data-concept]").addEventListener("input", () => {
    save.disabled = !changed();
  });

  save.addEventListener("click", async () => {
    if (save.disabled) return;
    const body = {};
    if (st.sel !== st.original && st.sel !== null) body.categoryId = st.sel;
    if (st.card !== st.originalCard) body.cardId = st.card;
    if (nameNow() !== st.originalName) body.merchant = nameNow();
    if (st.date !== st.originalDate) body.date = st.date;
    if (st.amount !== st.originalAmount) body.amountCents = st.amount;
    if (conceptNow() !== st.originalConcept) body.concept = conceptNow();
    busy(save, true);
    try {
      await api(`/charges/${id}`, body);
      back("/");
    } catch (err) {
      error.textContent = err.message;
      busy(save, false);
    }
  });

  del.addEventListener("click", async () => {
    if (!st.confirmDelete) {
      st.confirmDelete = true;
      draw();
      return;
    }
    remove(del);
  });
  async function remove(btn) {
    busy(btn, true);
    try {
      await deleteCharge(id);
      back("/");
    } catch (err) {
      error.textContent = err.message;
      busy(btn, false);
    }
  }
  q("[data-twin-del]").addEventListener("click", (e) => remove(e.currentTarget));
  q("[data-twin-two]").addEventListener("click", async () => {
    try {
      await api(`/charges/${id}`, { notRepeated: true });
      q("[data-twin]").hidden = true;
    } catch (err) {
      error.textContent = err.message;
    }
  });

  load(`/charges/${id}`)
    .then(({ charge, cards, categories, merchants }) => {
      Object.assign(st, { charge, cards, categories, merchants: merchants || [], sel: charge.categoryId, original: charge.categoryId, card: charge.cardId, originalCard: charge.cardId, name: charge.merchant, originalName: charge.merchant, date: charge.occurredAt, originalDate: charge.occurredAt });
      q("[data-card]").hidden = false;
      q("[data-more-wrap]").hidden = false;
      q("[data-twin]").hidden = !charge.repeatedOf;
      if (charge.repeatedOf) q("[data-twin-text]").textContent = `Hay otro igual a las ${timeOf(charge.repeatedAt)}. ¿Está repetido?`;
      buildDate();
      q("[data-cats-wrap]").hidden = false;
      q("[data-cards-wrap]").hidden = false;
      del.hidden = false;
      st.amount = st.originalAmount = charge.amountCents;
      refund.set((st.refund = charge.amountCents < 0));
      st.originalConcept = charge.concept || "";
      q("[data-concept]").value = st.originalConcept;
      // Llegó sin importe legible o en otra moneda: se abre ya para escribirlo en euros.
      st.editingAmount = charge.amountRaw !== null;
      drawAmount();
      drawMerchant();
      draw();
    })
    .catch((err) => (error.textContent = err.message));

  return el;
}
