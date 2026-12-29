// Pantalla "Pago": arriba, sobre el color de su categoría, el comercio y el importe; debajo, una fila por dato. Tocar un dato
// abre su hoja y se guarda al elegir, con "Cambiado · Deshacer".
import { api, changed, load, onReturn } from "../api.js";
import { back } from "../nav.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { dayKey, dayTitle, euros, timeOf } from "../format.js";
import { calcCents, isSum, sumShown } from "../cuentas.js";
import { categoryIcon } from "../icons.js";
import { bigAmount, cardSheet, categorySheet, deleteCharge, keypad, merchantEditor, openSheet, switchRow, undoBar } from "../components.js";

const MAX = 100000000; // el tope del servidor, en céntimos

export function renderPago(params) {
  const id = Number(params.get("id"));
  let c = null; // el pago, tal y como se ve
  let cards = [];
  let categories = [];
  let merchants = [];
  let confirmDelete = false;
  let queue = Promise.resolve(); // los cambios se mandan de uno en uno y en orden

  const el = html(`
    <div class="screen ficha">
      <div class="cab tinte">
        <div class="topbar">
          <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
          <button type="button" data-delete class="round-btn dash" aria-label="Borrar pago" hidden>${ICON.trash}</button>
        </div>
        <div data-hero hidden>
          <div data-del-hint style="font-size:14px;font-weight:700;line-height:1.5"></div>
          <button type="button" data-name data-press aria-label="Cambiar el nombre del comercio"><span></span>${iconSize(ICON.edit, 18)}</button>
          <div data-concept-txt></div>
          <button type="button" data-amount data-press aria-label="Cambiar el importe"><span><span></span><em>€</em></span>${iconSize(ICON.edit, 22)}</button>
        </div>
      </div>
      <div data-twin hidden style="flex:none;padding:12px 14px;border:1.5px dashed var(--line-dash);border-radius:20px">
        <div data-twin-text style="font-size:15px;font-weight:700"></div>
        <div class="chips-fill" style="margin-top:10px">
          <button type="button" data-twin-del class="chip" style="justify-content:center">Borrar uno</button>
          <button type="button" data-twin-two class="chip" style="justify-content:center">No, son distintos</button>
        </div>
      </div>
      <div data-rows class="card-box grupo" style="border-radius:26px" hidden></div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const del = q("[data-delete]");
  const error = q(".error");

  // Pone el cambio en pantalla y lo guarda. undo(respuesta) lo deja como estaba; sin undo no se ofrece Deshacer.
  function change(next, body, undo) {
    const before = Object.fromEntries(Object.keys(next).map((k) => [k, c[k]]));
    Object.assign(c, next);
    error.textContent = "";
    draw();
    queue = queue
      .then(() => api(`/charges/${id}`, body))
      .then((res) => {
        if (undo)
          undoBar("Cambiado", async () => {
            await undo(res);
            changed();
          });
        if (!location.hash.startsWith("#/pago?")) changed(); // ya se había salido: que la otra pantalla lo sepa
      })
      .catch((err) => {
        Object.assign(c, before);
        draw();
        error.textContent = err.message;
      });
  }
  const put = (body) => () => api(`/charges/${id}`, body);

  // ---------- Hojas ----------
  function pickCategory() {
    if (!c.amountCents) return pickAmount(); // llegó sin importe: primero hay que escribirlo
    const old = c.categoryId;
    categorySheet("¿De qué categoría es?", categories, old, (cid) => {
      if (cid === old) return;
      // Sin categoría estaba en Por revisar: deshacer lo devuelve allí. keepRule: el comercio recordado solo vuelve si se movió.
      const undo = old === null ? () => api(`/pending/${id}/undo`, {}) : (res) => api(`/charges/${id}`, { categoryId: old, keepRule: !res.ruleMoved });
      change({ categoryId: cid }, { categoryId: cid }, undo);
    });
  }

  function pickCard() {
    const old = c.cardId;
    cardSheet(cards, old, (cid) => cid !== old && change({ cardId: cid, walletCard: cid === null ? null : c.walletCard, noCard: cid === null }, { cardId: cid }, put({ cardId: old })), old);
  }

  // Con el teclado de Nuevo gasto, también para hacer cuentas. Lo que hay sale en gris y la primera cifra lo sustituye.
  function pickAmount() {
    const old = c.amountCents;
    const { sheet, close } = openSheet("¿Cuánto ha sido?", c.amountRaw ? `Llegó como ${c.amountRaw}.` : "");
    const amount = bigAmount("");
    const ok = html(`<button type="button" class="btn btn-lima" style="margin-top:14px" disabled>Listo</button>`);
    const label = amount.querySelector("[data-label]");
    label.style.height = "20px";
    const shown = (cents) => (cents / 100).toFixed(cents % 100 ? 2 : 0).replace(".", ",");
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
      const now = old < 0 ? -cents : cents;
      if (now !== old) change({ amountCents: now, amountRaw: null }, { amountCents: now }, old ? put({ amountCents: old }) : null);
    });
    sheet.append(amount, keys, ok);
  }

  function pickName() {
    const { sheet, close } = openSheet("¿Dónde ha sido?");
    let cat = null;
    sheet.append(
      merchantEditor({
        value: c.merchant,
        raw: c.source === "applepay" ? c.merchantRaw : null,
        merchants,
        categories,
        max: 6,
        note: c.noMerchant ? undefined : "Se cambia en todos los pagos de este comercio.",
        onPick: (m) => (cat = categories.some((k) => k.id === m.categoryId) ? m : null),
        onDone: (name) => {
          close();
          const next = {};
          const body = {};
          if (name && name !== c.merchant) next.merchant = body.merchant = name;
          // Al elegir uno de tus comercios, el pago pasa también a su categoría.
          if (cat && cat.name === name && cat.categoryId !== c.categoryId && c.amountCents) next.categoryId = body.categoryId = cat.categoryId;
          // Sin Deshacer: el nombre cambia en todos sus pagos, y podían tener nombres distintos.
          if (Object.keys(body).length) change(next, body, null);
        },
      })
    );
  }

  function pickConcept() {
    const old = c.concept || "";
    const { sheet, close } = openSheet("Concepto");
    const form = html(`
      <form style="margin-top:16px;display:flex;flex-direction:column;gap:14px">
        <input class="input" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" aria-label="Concepto" placeholder="Regalo de Marta, cena…">
        <button type="submit" class="btn btn-lima">Listo</button>
      </form>
    `);
    const input = form.querySelector("input");
    input.value = old;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const now = input.value.trim().replace(/\s+/g, " ");
      close();
      if (now !== old) change({ concept: now || null }, { concept: now }, put({ concept: old }));
    });
    sheet.append(form);
    requestAnimationFrame(() => input.focus());
  }

  // ---------- Filas ----------
  const row = (icon, label, onClick) => {
    const r = html(`
      <${onClick ? 'button type="button"' : "label"} class="dato">
        <span data-ic class="dato-ic">${icon ? iconSize(icon, 20) : ""}</span>
        <span><small>${label}</small><span data-v></span></span>
        ${ICON.chevron}
      </${onClick ? "button" : "label"}>
    `);
    if (onClick) r.addEventListener("click", onClick);
    r.set = (text) => (r.querySelector("[data-v]").textContent = text);
    return r;
  };
  const catRow = row("", "Categoría", pickCategory);
  const cardRow = row(ICON.card, "Pagado con", pickCard);
  const dateRow = row(ICON.calendar, "Fecha", null);
  const conceptRow = row(ICON.edit, "Concepto", pickConcept);
  // El teclado del iPhone no tiene el menos: el signo lo pone este interruptor.
  const refund = switchRow("Es una devolución", false, (on) => {
    const old = c.amountCents;
    change({ amountCents: on ? -Math.abs(old) : Math.abs(old) }, { amountCents: on ? -Math.abs(old) : Math.abs(old) }, put({ amountCents: old }));
  });
  refund.classList.add("dato");
  refund.prepend(html(`<span class="dato-ic">${iconSize(ICON.refund, 20)}</span>`));
  q("[data-rows]").append(catRow, cardRow, dateRow, conceptRow, refund);

  // El selector de fecha del sistema, invisible, encima de la fila. Se conserva la hora. En el iPhone avisa con cada día que se
  // toca y sigue abierto: se guarda al cerrarlo o cuando se deja de tocar.
  const date = html(`<input type="date" aria-label="Fecha del pago" style="position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;-webkit-appearance:none;appearance:none;font-size:16px">`);
  let picked = null;
  let timer = null;
  const saveDate = () => {
    clearTimeout(timer);
    if (picked === null) return;
    const now = picked;
    const old = c.occurredAt;
    picked = null;
    if (now !== old) change({ occurredAt: now }, { date: now }, put({ date: old }));
  };
  date.addEventListener("change", () => {
    if (!date.value) return;
    const [y, m, d] = date.value.split("-").map(Number);
    const t = new Date(c.occurredAt);
    picked = new Date(y, m - 1, d, t.getHours(), t.getMinutes()).getTime();
    drawDate(picked);
    clearTimeout(timer);
    timer = setTimeout(saveDate, 1200);
  });
  date.addEventListener("blur", saveDate);
  dateRow.append(date);
  const drawDate = (at) => dateRow.set(`${dayTitle(at)} · ${timeOf(at)}`);

  function draw() {
    const cat = categories.find((k) => k.id === c.categoryId);
    const card = cards.find((k) => k.id === c.cardId);
    q(".cab").style.setProperty("--color", cat ? cat.color : "var(--surface)");
    q("[data-name] > span").textContent = c.merchant;
    q("[data-concept-txt]").textContent = c.concept || "";
    const n = q("[data-amount] > span");
    n.firstElementChild.textContent = c.amountCents ? euros(c.amountCents).replace(/\s?€/, "") : "—";
    const long = n.firstElementChild.textContent.length;
    n.style.setProperty("--k", long <= 6 ? 1 : long <= 7 ? 0.88 : long <= 9 ? 0.7 : 0.56);

    const ic = catRow.querySelector("[data-ic]");
    ic.className = cat ? "ic-circle" : "dato-ic";
    ic.style.cssText = cat ? `width:38px;height:38px;background:${cat.color}` : "";
    ic.innerHTML = cat ? categoryIcon(cat.icon, 20) : iconSize(ICON.alert, 20);
    catRow.set(cat ? cat.name : "Sin categoría");
    const cash = !card && (c.noCard || (!c.walletCard && c.source === "manual"));
    cardRow.querySelector("[data-ic]").innerHTML = iconSize(cash ? ICON.cash : ICON.card, 20);
    cardRow.set(card ? `${card.name} ···· ${card.last4}` : cash ? "Efectivo u otros" : c.walletCard || "Tarjeta desconocida");
    if (picked === null) {
      drawDate(c.occurredAt);
      date.value = dayKey(c.occurredAt);
    }
    conceptRow.set(c.concept || "Añadir");
    refund.hidden = !c.amountCents;
    refund.set(c.amountCents < 0);
    q("[data-twin]").hidden = !c.repeatedOf;
    if (c.repeatedOf) q("[data-twin-text]").textContent = `Hay otro igual a las ${timeOf(c.repeatedAt)}. ¿Está repetido?`;
    drawDelete();
    setTimeout(() => el.classList.add("lista"), 50); // desde ahora, el color cambia poco a poco
  }

  function show(data) {
    c = data.charge;
    ({ cards, categories } = data);
    merchants = data.merchants || [];
    q("[data-hero]").hidden = q("[data-rows]").hidden = del.hidden = false;
    draw();
  }

  // ---------- Borrar y repetidos ----------
  function drawDelete() {
    del.classList.toggle("danger", confirmDelete);
    q("[data-del-hint]").textContent = confirmDelete ? "Toca otra vez la papelera para borrar este pago." : "";
  }
  del.addEventListener("click", () => {
    if (confirmDelete) return remove(del);
    confirmDelete = true;
    drawDelete();
  });
  async function remove(btn) {
    busy(btn, true);
    try {
      await queue;
      await deleteCharge(id);
      back("/");
    } catch (err) {
      error.textContent = err.message;
      busy(btn, false);
    }
  }
  q("[data-twin-del]").addEventListener("click", (e) => remove(e.currentTarget));
  q("[data-twin-two]").addEventListener("click", () => change({ repeatedOf: null }, { notRepeated: true }, null));
  q("[data-name]").addEventListener("click", pickName);
  q("[data-amount]").addEventListener("click", pickAmount);

  load(`/charges/${id}`)
    .then((data) => {
      show({ ...data, charge: { ...data.charge } });
      // Llegó sin importe legible o en otra moneda: se abre ya para escribirlo en euros.
      if (c.amountRaw !== null) setTimeout(() => el.isConnected && pickAmount(), 450);
    })
    .catch((err) => (error.textContent = err.message));
  // Tras Deshacer, o al volver a la app: como esté en el servidor.
  onReturn(el, () => c && queue.then(() => api(`/charges/${id}`)).then((data) => show({ ...data, charge: { ...data.charge } })).catch(() => {}));

  return el;
}
