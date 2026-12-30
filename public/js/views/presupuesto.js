// Pantalla "Presupuesto" (Presupuesto.dc.html). Cada mes tiene el suyo: las flechas cambian de mes y lo que se toque en
// cada uno se recuerda hasta guardar, que los guarda todos. Con cambios sin guardar, Descartar y Guardar ocupan el sitio de la
// barra de secciones: no se puede salir y perderlos sin querer.
import { api } from "../api.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { eurosInt, leftShown, monthLabel, shiftMonth } from "../format.js";
import { categoryIcon } from "../icons.js";
import { view } from "./inicio.js";
import { askAmount, fitBudget, monthNav, openSheet, paydayChip, ROUND, switchRow, tabBar } from "../components.js";

const SAVED = "#98EBC6"; // el color del ahorro en toda la app

export function renderPresupuesto() {
  // extra: lo que sobró del mes anterior y se ha sumado a este (ya está en monthly). income: la nómina en céntimos; 0 = sin nómina. Con ella, primero se aparta el ahorro (savings) y se reparte el resto.
  let st = { monthly: 0, income: 0, savings: 0, saved: 0, extra: 0, payday: null, bud: new Map(), cats: [], spent: new Map(), loaded: false, dirty: false, following: false };
  const drafts = new Map(); // mes → lo que se ha tocado en esta visita
  const AHEAD = 12; // hasta un año por delante

  const el = html(`
    <div class="screen seccion reparto">
      <div class="topbar">
        <button type="button" data-discard class="link-u" style="font-size:15px;order:2" hidden>Descartar</button>
      </div>

      <div data-total class="card-box">
        <div data-what></div>
        <div>
          <button type="button" data-monthly data-press><span><span></span><em>€</em></span>${iconSize(ICON.edit, 18)}</button>
          <button type="button" data-fit data-press><b></b><span></span></button>
        </div>
        <div data-bar aria-hidden="true"></div>
      </div>

      <div data-rows class="noscroll"></div>

      <div class="error" role="alert"></div>
      <div data-foot hidden style="flex:none;padding:4px 0 max(16px, env(safe-area-inset-bottom))">
        <div data-following></div>
        <button type="button" data-save class="btn btn-lima" style="margin-top:4px">Guardar presupuesto</button>
      </div>
    </div>
  `);

  const q = (s) => el.querySelector(s);
  const month = monthNav((step) => st.month && show(shiftMonth(st.month, step)));
  q(".topbar").prepend(month);
  const bar = tabBar("/presupuesto");
  el.append(bar);
  // Al final de la lista, lo que también es parte del presupuesto. Con cambios sin guardar no se enseña: llevaría a otra pantalla.
  const extras = html(`
    <div style="flex:none;display:flex;flex-direction:column;gap:8px">
      <a href="#/categoria" data-press style="height:56px;box-sizing:border-box;border:1.5px dashed var(--line-dash);border-radius:24px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:16px;font-weight:700">${iconSize(ICON.plus, 20)}Añadir categoría</a>
      <a href="#/fijos" data-press class="card-box" style="height:56px;box-sizing:border-box;padding:0 14px 0 10px;display:flex;align-items:center;gap:10px">
        <span class="ic-circle papel" style="width:36px;height:36px;background:#CDB6FF;color:var(--ink)">${iconSize(ICON.repeat, 20)}</span>
        <span style="flex:1;font-size:16px;font-weight:700">Gastos fijos</span>
        <span style="font-size:13px;font-weight:600;color:var(--muted)">se apuntan solos</span>${iconSize(ICON.chevron, 18)}
      </a>
    </div>
  `);
  // Todo lo apartado hasta ahora, con nómina o sin ella.
  const savedRow = html(`<div class="card-box" style="height:56px;box-sizing:border-box;padding:0 14px 0 10px;display:flex;align-items:center;gap:10px"><span class="ic-circle papel" style="width:36px;height:36px;background:${SAVED}">${categoryIcon("aho", 20)}</span><span data-saved style="font-size:16px;font-weight:700"></span></div>`);
  extras.append(savedRow);
  function drawFoot() {
    savedRow.style.display = st.saved ? "flex" : "none";
    savedRow.querySelector("[data-saved]").textContent = `Llevas ${eurosInt(st.saved)} € apartados`;
    const dirty = [...drafts.values()].some((d) => d.dirty);
    extras.style.display = dirty ? "none" : "flex";
    q("[data-foot]").hidden = q("[data-discard]").hidden = !dirty;
    bar.hidden = dirty;
  }
  q("[data-discard]").addEventListener("click", () => {
    drafts.clear();
    show(st.month);
  });

  // Cuadrar de un toque: lo calcula el servidor, en proporción a lo que tiene cada categoría.
  const fitBtn = q("[data-fit]");
  fitBtn.addEventListener("click", async () => {
    const at = st;
    q(".error").textContent = "";
    busy(fitBtn, true);
    try {
      at.bud = await fitBudget(at.cats, at.bud, target(at));
      at.dirty = true;
      if (at === st) touch();
      else drawFoot();
    } catch (err) {
      q(".error").textContent = err.message;
    } finally {
      busy(fitBtn, false);
      if (at === st) drawTotal();
    }
  });

  // Sin nómina puesta, se ofrece al principio de la lista.
  const offer = html(`<button type="button" data-press style="flex:none;min-height:56px;padding:8px 14px 8px 10px;box-sizing:border-box;border:1.5px dashed var(--line-dash);border-radius:24px;background:transparent;color:var(--ink);display:flex;align-items:center;gap:10px;text-align:left;cursor:pointer"><span class="ic-circle papel" style="width:36px;height:36px;background:#98EBC6">${categoryIcon("aho", 20)}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:16px;font-weight:700">Poner mi nómina</span><span style="display:block;font-size:13px;font-weight:500;color:var(--muted)">y cuánto apartas para ahorro</span></span>${iconSize(ICON.chevron, 18)}</button>`);
  offer.addEventListener("click", askIncome);
  function askIncome() {
    let payday = st.payday;
    askAmount("Tu nómina", null, (cents) => {
      // A 0 se quita: el total para gastar pasa a ser lo que ya estaba repartido.
      if (st.income && !cents) st.monthly = assignedNow();
      st.income = cents;
      st.savings = Math.min(st.savings, cents);
      for (const d of drafts.values()) d.payday = payday; // el día es el mismo en todos los meses
      touch();
    }, st.income, { label: "cada mes", extra: paydayChip(payday, (d) => (payday = d)) });
  }
  const assignedNow = () => st.cats.reduce((a, c) => a + st.bud.get(c.id), 0);
  const target = (d) => (d.income ? d.income - d.savings + d.extra : d.monthly); // lo que hay para repartir
  const restText = (rest) => (rest > 0 ? `${eurosInt(rest)} € sin repartir` : rest < 0 ? `Te pasas ${eurosInt(-rest)} €` : "Todo repartido");

  // En la hoja, donde también se habla de lo gastado, se dice de qué se pasa.
  const sheetText = (rest) => (rest < 0 ? `Has repartido ${eurosInt(-rest)} € de más` : restText(rest));

  function drawTotal() {
    const rest = target(st) - assignedNow();
    const extra = st.extra ? ` · ${st.income ? "+ " : ""}${eurosInt(st.extra)} € de ${monthLabel(shiftMonth(st.month, -1)).split(" ")[0]}` : "";
    q("[data-what]").textContent = extra ? (st.income ? "Tu nómina" : "Para gastar en el mes") + extra : !st.income ? "Para gastar en el mes" : "Tu nómina" + (st.payday ? (st.payday === 32 ? " · cobras el último día hábil" : st.payday === 31 ? " · cobras a fin de mes" : ` · cobras el día ${st.payday}`) : "");
    q("[data-monthly] > span > span").textContent = eurosInt(st.income || st.monthly);
    q("[data-monthly]").setAttribute("aria-label", `${st.income ? "Tu nómina" : "Para gastar en el mes"}: ${eurosInt(st.income || st.monthly)} €. Cambiar`);
    fitBtn.firstElementChild.textContent = restText(rest);
    fitBtn.firstElementChild.classList.toggle("papel", rest < 0);
    fitBtn.lastElementChild.textContent = rest > 0 ? "Repartir" : rest < 0 ? "Ajustar" : "";
    fitBtn.disabled = !rest;
    drawBar(rest);
  }

  // A dónde va el dinero: un tramo por categoría, del ancho de lo que se lleva, y punteado lo que falta por repartir.
  function drawBar(rest) {
    const bar = q("[data-bar]");
    const was = new Map([...bar.children].map((s) => [s.dataset.id, s.getBoundingClientRect()]));
    const part = (id, cents, color) => {
      const s = html(`<i class="${color ? "tinte" : "resto"}"></i>`);
      s.dataset.id = id;
      s.style.flexGrow = cents / 100;
      if (color) s.style.setProperty("--color", color);
      return s;
    };
    bar.replaceChildren(
      ...[["ahorro", st.income ? st.savings : 0, SAVED], ...st.cats.map((c) => [c.id, st.bud.get(c.id), c.color]), ["resto", rest, null]].filter((x) => x[1] > 0).map((x) => part(...x))
    );
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const s of bar.children) {
      const a = was.get(s.dataset.id);
      const b = s.getBoundingClientRect();
      if (was.size && !a) s.animate([{ opacity: 0 }, { opacity: 1 }], 300);
      else if (a && b.width && (a.left !== b.left || a.width !== b.width))
        s.animate([{ transform: `translateX(${a.left - b.left}px) scaleX(${a.width / b.width})` }, { transform: "none" }], { duration: 450, easing: "cubic-bezier(.2,.9,.3,1)" });
    }
  }

  const touch = () => {
    st.dirty = true;
    drawRows();
    drawTotal();
    drawFoot();
  };

  // Una fila por categoría: cuánto se lleva y, en la barrita, cuánto se ha gastado ya. Tocarla abre la hoja para cambiarlo.
  function drawRows() {
    const box = html(`<div class="card-box grupo"></div>`);
    if (st.income) box.append(row({ name: "Ahorro", color: SAVED, icon: "aho" }, st.savings, null, changeSavings));
    box.append(...st.cats.map((c) => row(c, st.bud.get(c.id), st.spent.get(c.id) || 0, () => changeCategory(c))));
    q("[data-rows]").replaceChildren(...(st.income ? [] : [offer]), box, extras);
  }
  function row(c, cents, spent, onClick) {
    const over = cents > 0 && spent > cents; // a 0 = sin presupuesto: no hay de qué pasarse
    const b = html(`
      <button type="button" class="tinte">
        <span class="ic-circle" style="width:38px;height:38px;background:${c.color}">${categoryIcon(c.icon, 20)}</span>
        <span data-n><span></span></span>
        <span data-a><b></b></span>
      </button>
    `);
    b.style.setProperty("--color", c.color);
    b.querySelector("[data-n] > span").textContent = c.name;
    b.querySelector("[data-a] > b").textContent = eurosInt(cents) + " €";
    if (spent !== null) {
      const track = html(`<s aria-hidden="true"><i></i></s>`);
      track.firstElementChild.style.scale = `${cents > 0 ? Math.max(0, Math.min(1, spent / cents)) : 0} 1`;
      b.querySelector("[data-n]").append(track);
    }
    if (over) {
      b.classList.add("pasada");
      b.querySelector("[data-a]").append(html(`<small>te pasas ${eurosInt(-leftShown(cents, spent))} €</small>`));
    }
    b.setAttribute("aria-label", `${c.name}: ${eurosInt(cents)} €${spent === null ? "" : `, gastado ${eurosInt(spent)} €`}. Cambiar`);
    b.addEventListener("click", onClick);
    return b;
  }

  const changeCategory = (c) => {
    const spent = st.spent.get(c.id) || 0;
    stepSheet(c, st.bud.get(c.id), {
      note: (n) => [`Has gastado ${eurosInt(spent)} €`, sheetText(target(st) - assignedNow() + st.bud.get(c.id) - n)],
      done: (n) => st.bud.set(c.id, n),
    });
  };
  const changeSavings = () =>
    stepSheet({ name: "Tu ahorro", color: SAVED, icon: "aho" }, st.savings, {
      max: st.income,
      note: (n) => [st.saved ? `Llevas ${eurosInt(st.saved)} € apartados` : "Se aparta al cobrar", sheetText(st.income + st.extra - n - assignedNow())],
      done: (n) => (st.savings = n),
    });

  // Hoja con − y + de 10 en 10 €; tocar la cifra la escribe con el teclado. Fuera de la hoja, no cambia nada.
  function stepSheet(c, cents, { max = 100000000, note, done }) {
    const { sheet, close } = openSheet(c.name);
    let n = cents;
    const title = sheet.querySelector("[data-sheet-title]");
    title.classList.add("con-icono");
    title.prepend(html(`<span class="ic-circle" style="width:40px;height:40px;background:${c.color}">${categoryIcon(c.icon, 22)}</span>`));
    const body = html(`
      <div class="pasos">
        <div>
          <button type="button" data-press aria-label="Bajar 10 euros" style="${ROUND}">${iconSize(ICON.minus, 24)}</button>
          <button type="button" data-n data-press aria-label="Escribir la cantidad"><span></span><em>€</em></button>
          <button type="button" data-press aria-label="Subir 10 euros" style="${ROUND}">${iconSize(ICON.plus, 24)}</button>
        </div>
        <p aria-live="polite"><span></span><b></b></p>
        <button type="button" class="btn btn-lima">Listo</button>
      </div>
    `);
    const [down, amount, up] = body.firstElementChild.children;
    const draw = () => {
      amount.firstElementChild.textContent = eurosInt(n);
      body.querySelectorAll("p > *").forEach((x, i) => (x.textContent = note(n)[i]));
      down.disabled = n <= 0;
      up.disabled = n >= max;
    };
    const set = (v) => {
      n = Math.max(0, Math.min(max, v));
      draw();
    };
    down.addEventListener("click", () => set(n - 1000));
    up.addEventListener("click", () => set(n + 1000));
    amount.addEventListener("click", () => askAmount(c.name, c, set, n));
    body.querySelector(".btn").addEventListener("click", () => {
      close();
      if (n === cents) return;
      done(n);
      touch();
    });
    draw();
    sheet.append(body);
  }

  q("[data-monthly]").addEventListener("click", () =>
    st.income
      ? askIncome()
      : askAmount("Total del mes", null, (cents) => {
          st.monthly = cents;
          touch();
        }, st.monthly)
  );

  const save = q("[data-save]");
  save.addEventListener("click", async () => {
    if (!st.loaded) return;
    busy(save, true);
    try {
      // Del mes más antiguo al más nuevo: si uno vale también para los siguientes, los de después mandan sobre él.
      for (const d of [...drafts.values()].filter((d) => d.dirty).sort((a, b) => (a.month < b.month ? -1 : 1))) {
        await api("/budget", {
          month: d.month,
          only: !d.following,
          monthlyBudgetCents: d.monthly,
          incomeCents: d.income,
          savingsCents: d.savings,
          payday: d.payday,
          categories: d.cats.map((c) => ({ id: c.id, budgetCents: d.bud.get(c.id) })),
        });
        d.dirty = false;
      }
      drafts.clear();
      await show(st.month);
    } catch (err) {
      q(".error").textContent = err.message;
    } finally {
      busy(save, false);
    }
  });

  const switchEl = switchRow("Usarlo también en los meses siguientes", false, (v) => {
    st.following = v;
    st.dirty = true;
  });
  q("[data-following]").append(switchEl);

  let turn = 0;
  let current = null;
  async function show(want) {
    const id = ++turn;
    q(".error").textContent = "";
    try {
      let d = drafts.get(want);
      if (!d || !d.dirty) {
        const data = await api("/month?month=" + (want || ""));
        if (id !== turn) return;
        current = data.current;
        d = {
          month: data.month,
          monthly: data.monthlyBudgetCents,
          income: data.incomeCents || 0,
          savings: data.savingsCents || 0,
          saved: data.savedTotalCents || 0,
          extra: data.extraCents || 0,
          payday: data.payday,
          cats: data.categories,
          bud: new Map(data.categories.map((c) => [c.id, c.budgetCents])),
          spent: new Map(data.categories.map((c) => [c.id, c.spentCents])),
          loaded: true,
          dirty: false,
          following: false,
        };
        // Un mes anterior tocado en esta visita y marcado para los siguientes: este parte de él.
        const base = [...drafts.values()].filter((x) => x.dirty && x.following && x.month < d.month).sort((a, b) => (a.month < b.month ? 1 : -1))[0];
        if (base) Object.assign(d, { monthly: base.monthly - base.extra + d.extra, income: base.income, savings: base.savings, bud: new Map(base.bud) });
        drafts.set(d.month, d);
      }
      st = d;
      month.draw(st.month, shiftMonth(current, AHEAD));
      if (st.month <= current) view.month = st.month; // el mes elegido vale en todas las secciones; uno futuro, solo aquí
      drawFoot();
      switchEl.set(st.following);
      drawRows();
      drawTotal();
    } catch (err) {
      if (id === turn) q(".error").textContent = err.message;
    }
  }
  show(view.month || "");

  return el;
}
