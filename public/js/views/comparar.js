// Pantalla "Comparar": una barra redonda por mes, llena hasta lo gastado y con la marca de su presupuesto. Tocar una la compara
// con el mes anterior, también por categorías. Las cifras vienen calculadas de /api/compare.
import { onReturn, swr } from "../api.js";
import { html, ICON } from "../dom.js";
import { compareText, eurosInt, monthLabel } from "../format.js";
import { categoryIcon } from "../icons.js";
import { view } from "./inicio.js";

const HEIGHT = 168;

export function renderComparar() {
  let data = null;
  let sel = view.month;

  const el = html(`
    <div class="screen">
      <div class="topbar fija">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">Comparar</span>
        <span style="width:44px"></span>
      </div>
      <div data-box hidden style="flex:none;padding:8px 0 12px">
        <div class="card-box" style="border-radius:28px;padding:16px 0 14px">
          <div style="padding:0 18px">
            <div data-month style="font-size:15px;font-weight:600;color:var(--muted)"></div>
            <div style="display:flex;align-items:baseline;gap:6px"><span data-total style="font-size:52px;font-weight:800;line-height:1;letter-spacing:-2px"></span><span style="font-size:26px;font-weight:700">€</span></div>
            <div data-diff style="margin-top:4px;min-height:20px;font-size:15px;font-weight:700"></div>
          </div>
          <div data-bars class="noscroll" role="group" aria-label="Gasto por mes" style="display:flex;gap:8px;overflow-x:auto;overscroll-behavior-x:contain;margin-top:14px;padding:0 18px"></div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:12px;padding:0 18px;font-size:13px;font-weight:600;color:var(--muted)">
            <span aria-hidden="true" style="width:18px;height:3px;border-radius:2px;background:var(--ink)"></span>
            <span data-budget></span>
          </div>
        </div>
        <div style="margin:24px 0 8px;display:flex;align-items:center;justify-content:space-between;gap:12px">
          <span style="font-size:17px;font-weight:800">Por categoría</span>
          <span data-legend style="display:flex;gap:12px;font-size:13px;font-weight:600;color:var(--muted)">
            <span style="display:flex;align-items:center;gap:6px"><span aria-hidden="true" class="papel" style="width:14px;height:8px;box-sizing:border-box;border-radius:99px;border:1px solid var(--line);background:#CDF56B"></span><span data-now></span></span>
            <span data-before-key style="display:flex;align-items:center;gap:6px"><span aria-hidden="true" style="width:14px;height:8px;border-radius:99px;background:var(--line-dash)"></span><span data-before></span></span>
          </span>
        </div>
        <div data-cats class="card-box grupo"></div>
        <div data-empty hidden style="padding:16px;border:1.5px dashed var(--line-dash);border-radius:20px;font-size:15px;font-weight:600;color:var(--muted);text-align:center">Sin pagos en este mes ni en el anterior.</div>
      </div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const short = (m) => monthLabel(m).slice(0, 3);

  function bars() {
    const top = Math.max(1, ...data.months.map((m) => Math.max(m.totalCents, m.budgetCents))) * 1.15;
    q("[data-bars]").replaceChildren(
      ...data.months.map((m) => {
        const b = html(`
          <button type="button" data-press style="flex:0 0 calc((100% - 40px) / 6);min-width:0;border:0;padding:0;background:transparent;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px">
            <span data-v style="font-size:12px;font-weight:700;letter-spacing:-.2px"></span>
            <span aria-hidden="true" style="position:relative;display:block;width:100%;max-width:46px;height:${HEIGHT}px">
              <span style="position:absolute;inset:0;overflow:hidden;box-sizing:border-box;border:1.5px solid var(--line);border-radius:99px;background:var(--bg)"><span data-fill class="fill"></span></span>
              <span data-mark style="position:absolute;left:-3px;right:-3px;height:3px;border-radius:2px;background:var(--ink)"></span>
            </span>
            <span data-m style="height:26px;padding:0 9px;border-radius:99px;display:flex;align-items:center;font-size:13px;font-weight:700"></span>
          </button>
        `);
        const on = m.month === sel;
        b.dataset.month = m.month;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.setAttribute("aria-label", `${monthLabel(m.month)}: ${eurosInt(m.totalCents)} € de ${eurosInt(m.budgetCents)} €`);
        b.querySelector("[data-v]").textContent = m.totalCents ? eurosInt(m.totalCents) : "–";
        b.querySelector("[data-m]").textContent = short(m.month);
        const fill = b.querySelector("[data-fill]");
        fill.style.height = (Math.max(0, m.totalCents) / top) * 100 + "%";
        if (m.totalCents <= 0) fill.hidden = true;
        b.querySelector("[data-mark]").style.bottom = `calc(${(m.budgetCents / top) * 100}% - 1.5px)`;
        b.querySelector("[data-mark]").hidden = !m.budgetCents;
        b.addEventListener("click", () => {
          sel = m.month;
          mark();
          detail();
        });
        return b;
      })
    );
    mark();
  }

  // Solo cambia el color del elegido: las barras no vuelven a subir.
  function mark() {
    for (const b of q("[data-bars]").children) {
      const on = b.dataset.month === sel;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.querySelector("[data-fill]").style.color = on ? "#CDF56B" : "#CDB6FF";
      const m = b.querySelector("[data-m]");
      m.style.background = on ? "var(--ink)" : "transparent";
      m.style.color = on ? "var(--on-ink)" : "var(--muted)";
    }
  }

  function detail() {
    const m = data.months.find((x) => x.month === sel);
    const before = m.previous;
    q("[data-month]").textContent = "gastado en " + monthLabel(m.month);
    q("[data-total]").textContent = eurosInt(m.totalCents);
    q("[data-diff]").textContent = before ? compareText(m, true) + (before.sameDay ? " a estas alturas" : "") : "Sin mes anterior con el que comparar";
    const left = Math.round(m.budgetCents / 100) - Math.round(m.totalCents / 100);
    q("[data-budget]").textContent = !m.budgetCents ? "Sin presupuesto" : `Presupuesto: ${eurosInt(m.budgetCents)} € · ${left >= 0 ? (m.month === data.current ? "quedan" : "sobraron") : "te pasaste"} ${eurosInt(Math.abs(left) * 100)} €`;
    q("[data-now]").textContent = short(m.month);
    q("[data-before-key]").style.display = before ? "flex" : "none";
    q("[data-before]").textContent = before ? short(before.month) : "";
    const top = Math.max(1, ...m.categories.map((c) => Math.max(c.cents, c.beforeCents)));
    const width = (cents) => (cents > 0 ? `max(8px, ${(cents / top) * 100}%)` : "0");
    q("[data-cats]").hidden = !m.categories.length;
    q("[data-empty]").hidden = !!m.categories.length;
    q("[data-legend]").style.visibility = m.categories.length ? "visible" : "hidden";
    q("[data-cats]").replaceChildren(
      ...m.categories.map((x) => {
        const cat = data.categories.find((c) => c.id === x.id) || { name: "Por revisar", color: "#FFFFFF" };
        const r = html(`
          <a>
            <span data-ic class="ic-circle" style="width:38px;height:38px;box-sizing:border-box"></span>
            <span style="flex:1;min-width:0">
              <span style="display:flex;align-items:baseline;gap:8px">
                <span data-n style="flex:1;min-width:0;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
                <span data-d style="flex:none;font-size:13px;font-weight:600;color:var(--muted)"></span>
                <span data-c style="flex:none;font-size:17px;font-weight:800"></span>
              </span>
              <span aria-hidden="true" style="display:flex;flex-direction:column;gap:3px;margin-top:5px">
                <span data-a class="papel" style="height:9px;box-sizing:border-box;border-radius:99px;border:1px solid var(--line);transform-origin:0 50%"></span>
                <span data-b style="height:6px;border-radius:99px;background:var(--line-dash)"></span>
              </span>
            </span>
          </a>
        `);
        r.href = "#/movimientos?categoria=" + x.id;
        r.addEventListener("click", () => (view.month = m.month));
        const ic = r.querySelector("[data-ic]");
        if (cat.icon) {
          ic.style.background = cat.color;
          ic.innerHTML = categoryIcon(cat.icon, 19);
        } else {
          ic.style.border = "1.5px dashed var(--line-dash)";
          ic.innerHTML = ICON.alert;
        }
        r.querySelector("[data-n]").textContent = cat.name;
        r.querySelector("[data-c]").textContent = eurosInt(x.cents) + " €";
        const diff = Math.round(x.cents / 100) - Math.round(x.beforeCents / 100);
        r.querySelector("[data-d]").textContent = !before ? "" : diff ? (diff > 0 ? "+" : "") + eurosInt(diff * 100) + " €" : "igual";
        const a = r.querySelector("[data-a]");
        a.style.width = width(x.cents);
        a.style.background = cat.color;
        if (x.cents <= 0) a.style.visibility = "hidden";
        r.querySelector("[data-b]").style.width = before ? width(x.beforeCents) : "0";
        return r;
      })
    );
  }

  const load = () =>
    swr("/compare", (res) => {
      const first = !data;
      data = res;
      if (!data.months.some((m) => m.month === sel)) sel = data.current;
      q("[data-box]").hidden = false;
      const scroll = q("[data-bars]").scrollLeft;
      bars();
      detail();
      const box = q("[data-bars]");
      const place = () => (box.clientWidth ? (box.scrollLeft = first ? box.scrollWidth : scroll) : requestAnimationFrame(place));
      place();
    }).catch((err) => (q(".error").textContent = err.message));
  load();
  onReturn(el, load);
  return el;
}
