// Pantalla "Presupuesto" (Presupuesto.dc.html). Cada mes tiene el suyo: las flechas cambian de mes y lo que se toque en
// cada uno se recuerda hasta guardar, que los guarda todos.
import { api } from "../api.js";
import { back } from "../nav.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { eurosInt, monthLabel, shiftMonth } from "../format.js";
import { view } from "./inicio.js";
import { askAmount, budgetRow, ROUND, switchRow } from "../components.js";

export function renderPresupuesto() {
  let st = { monthly: 0, bud: new Map(), cats: [], spent: new Map(), loaded: false, dirty: false, following: false };
  const drafts = new Map(); // mes → lo que se ha tocado en esta visita
  const AHEAD = 12; // hasta un año por delante

  const el = html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Presupuesto</span>
        <span style="width:44px"></span>
      </div>

      <div style="flex:none;margin-top:8px" class="card-box" data-total-card>
        <div style="padding:6px 16px 12px">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <button type="button" data-prev class="icon-btn" style="margin-left:2px" aria-label="Mes anterior">${ICON.back}</button>
            <span data-month aria-live="polite" style="font-size:17px;font-weight:800"></span>
            <button type="button" data-next class="icon-btn" style="margin:0 2px 0 0" aria-label="Mes siguiente">${ICON.forward}</button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px">
            <button type="button" data-mdown class="round-btn" aria-label="Bajar 50 euros" style="${ROUND};width:48px;height:48px">${iconSize(ICON.minus, 22)}</button>
            <div style="display:flex;align-items:baseline;gap:6px">
              <span data-monthly data-press role="button" tabindex="0" aria-label="Escribir el total del mes" style="font-size:56px;font-weight:800;line-height:1;letter-spacing:-2.2px;cursor:pointer"></span>
              <span style="font-size:26px;font-weight:700">€</span>
            </div>
            <button type="button" data-mup class="round-btn" aria-label="Subir 50 euros" style="${ROUND};width:48px;height:48px">${iconSize(ICON.plus, 22)}</button>
          </div>
          <div data-segs style="display:flex;gap:3px;height:14px;margin-top:12px"></div>
          <div style="display:flex;justify-content:center;margin-top:10px">
            <span data-free class="papel" style="font-size:15px;font-weight:800;padding:5px 14px;border-radius:99px;border:1.5px solid var(--line);transition:background .2s"></span>
          </div>
        </div>
      </div>

      <div style="flex:none;margin-top:20px;display:flex;justify-content:space-between;align-items:baseline">
        <span style="font-size:17px;font-weight:800">Por categoría</span>
        <span style="font-size:13px;font-weight:600;color:var(--muted)">toca la cifra para escribirla</span>
      </div>

      <div data-rows class="noscroll" style="flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:8px -20px 0;padding:0 20px 4px;display:flex;flex-direction:column;gap:8px"></div>

      <div class="error" role="alert"></div>
      <div data-following style="flex:none;margin-top:4px"></div>
      <button type="button" data-save class="btn btn-lima" style="flex:none;margin-top:4px">Guardar presupuesto</button>
    </div>
  `);

  const q = (s) => el.querySelector(s);

  function drawTotal() {
    const assigned = st.cats.reduce((a, c) => a + st.bud.get(c.id), 0);
    const free = st.monthly - assigned;
    const over = free < 0;
    const lit = st.monthly > 0 ? Math.min(20, Math.round((assigned / st.monthly) * 20)) : 0;
    q("[data-monthly]").textContent = eurosInt(st.monthly);
    q("[data-segs]").replaceChildren(
      ...Array.from({ length: 20 }, (_, i) => {
        const s = document.createElement("span");
        s.style.cssText = "flex:1;border-radius:4px;transition:background .25s;background:" + (i < lit ? (over ? "#FF6B4A" : "var(--ink)") : "var(--track)");
        return s;
      })
    );
    const freeEl = q("[data-free]");
    freeEl.textContent = over ? `Te pasas ${eurosInt(-free)} € del total` : free === 0 ? "Todo asignado" : `${eurosInt(free)} € sin asignar`;
    freeEl.style.background = over ? "#FFC2A1" : free === 0 ? "#CDF56B" : "var(--surface)";
  }

  const touch = () => {
    st.dirty = true;
    drawTotal();
  };

  const rowFor = (c) =>
    budgetRow(c, {
      get: () => st.bud.get(c.id),
      set: (cents) => st.bud.set(c.id, cents),
      spent: st.spent.get(c.id) || 0,
      onChange: touch,
    });

  q("[data-mdown]").addEventListener("click", () => {
    st.monthly = Math.max(0, st.monthly - 5000);
    touch();
  });
  q("[data-mup]").addEventListener("click", () => {
    st.monthly += 5000;
    touch();
  });
  q("[data-monthly]").addEventListener("click", () =>
    askAmount("Total del mes", null, (cents) => {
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
          categories: d.cats.map((c) => ({ id: c.id, budgetCents: d.bud.get(c.id) })),
        });
        d.dirty = false;
      }
      back("/");
    } catch (err) {
      q(".error").textContent = err.message;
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
  async function show(month) {
    const id = ++turn;
    q(".error").textContent = "";
    try {
      let d = drafts.get(month);
      if (!d || !d.dirty) {
        const data = await api("/month?month=" + (month || ""));
        if (id !== turn) return;
        current = data.current;
        d = {
          month: data.month,
          monthly: data.monthlyBudgetCents,
          cats: data.categories,
          bud: new Map(data.categories.map((c) => [c.id, c.budgetCents])),
          spent: new Map(data.categories.map((c) => [c.id, c.spentCents])),
          loaded: true,
          dirty: false,
          following: false,
        };
        // Un mes anterior tocado en esta visita y marcado para los siguientes: este parte de él.
        const base = [...drafts.values()].filter((x) => x.dirty && x.following && x.month < d.month).sort((a, b) => (a.month < b.month ? 1 : -1))[0];
        if (base) Object.assign(d, { monthly: base.monthly, bud: new Map(base.bud) });
        drafts.set(d.month, d);
      }
      st = d;
      q("[data-month]").textContent = monthLabel(st.month);
      q("[data-next]").disabled = st.month >= shiftMonth(current, AHEAD);
      q("[data-next]").style.opacity = q("[data-next]").disabled ? ".25" : "1";
      switchEl.set(st.following);
      q("[data-rows]").replaceChildren(...st.cats.map(rowFor));
      drawTotal();
    } catch (err) {
      if (id === turn) q(".error").textContent = err.message;
    }
  }
  q("[data-prev]").addEventListener("click", () => st.month && show(shiftMonth(st.month, -1)));
  q("[data-next]").addEventListener("click", () => st.month && show(shiftMonth(st.month, 1)));
  show(view.month || "");

  return el;
}
