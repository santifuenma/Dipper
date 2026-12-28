// Pantalla "Comparar": una barra redonda por mes; más alta, más gasto. La elegida se abre en los colores de sus categorías y debajo
// se ve qué ha subido y qué ha bajado frente al mes anterior. Las cifras vienen calculadas de /api/compare.
import { onReturn, swr } from "../api.js";
import { html, ICON } from "../dom.js";
import { eurosInt, leftShown, monthLabel } from "../format.js";
import { categoryIcon } from "../icons.js";
import { view } from "./inicio.js";

const HEIGHT = 176;
const VISIBLE = 6; // meses a la vista; los demás, deslizando
const UP = "#FFC2A1"; // gastas más
const DOWN = "#CDF56B"; // gastas menos
const REST = "#CDB6FF"; // meses sin elegir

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
        <div style="padding:0 4px">
          <div data-month style="font-size:15px;font-weight:600;color:var(--muted)"></div>
          <div style="display:flex;align-items:baseline;gap:6px;margin-top:2px"><span data-total style="font-size:64px;font-weight:800;line-height:.95;letter-spacing:-2.5px"></span><span style="font-size:30px;font-weight:700">€</span><span data-of style="font-size:15px;font-weight:600;color:var(--muted);white-space:nowrap"></span></div>
          <div style="display:flex;align-items:center;min-height:34px;margin-top:8px"><span data-diff class="pill papel" style="color:var(--ink);white-space:nowrap"></span></div>
        </div>

        <div data-scroll class="noscroll" style="margin:16px -20px 0;padding:0 20px;overflow-x:auto;overscroll-behavior-x:contain">
          <div data-inner style="position:relative">
            <div data-bars role="group" aria-label="Gasto de cada mes" style="display:flex;gap:10px"></div>
            <div data-avg aria-hidden="true" style="position:absolute;left:0;right:0;border-top:2px dashed var(--ink);pointer-events:none"></div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px 18px;margin:12px 4px 0;font-size:13px;font-weight:600;color:var(--muted)">
          <span data-avg-key style="display:flex;align-items:center;gap:7px"><span aria-hidden="true" style="width:18px;border-top:2px dashed var(--ink)"></span><span data-avg-text></span></span>
          <span data-over-key style="display:flex;align-items:center;gap:7px"><span aria-hidden="true" class="papel" style="width:12px;height:12px;box-sizing:border-box;border-radius:50%;border:1px solid var(--line);background:${UP}"></span>Te pasaste del presupuesto</span>
        </div>

        <div style="margin:24px 4px 8px;display:flex;align-items:baseline;justify-content:space-between;gap:12px">
          <span style="font-size:17px;font-weight:800">En qué se fue</span>
          <span data-before style="font-size:13px;font-weight:600;color:var(--muted)"></span>
        </div>
        <div data-cats class="card-box grupo"></div>
        <div data-empty hidden style="padding:16px;border:1.5px dashed var(--line-dash);border-radius:20px;font-size:15px;font-weight:600;color:var(--muted);text-align:center">Sin pagos en este mes ni en el anterior.</div>
      </div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const short = (m) => monthLabel(m).slice(0, 3);
  const catOf = (id) => data.categories.find((c) => c.id === id) || { name: "Por revisar", color: "#FFFFFF" };
  const isOver = (m) => m.budgetCents > 0 && leftShown(m.budgetCents, m.totalCents) < 0;

  // "↑ 50 € más que en nov" en melocotón o "↓ 80 € menos…" en lima: la flecha dice lo mismo que el color.
  function change(node, cents, beforeCents, tail) {
    const diff = Math.round(cents / 100) - Math.round(beforeCents / 100);
    node.style.background = diff > 0 ? UP : diff < 0 ? DOWN : "var(--surface)";
    node.textContent = diff ? `${diff > 0 ? "↑" : "↓"} ${eurosInt(Math.abs(diff) * 100)} € ${diff > 0 ? "más" : "menos"} ${tail}` : `Igual ${tail}`;
  }

  function bars(rise) {
    const top = Math.max(1, data.averageCents || 0, ...data.months.map((m) => m.totalCents));
    const height = (cents) => Math.max(0, (cents / top) * HEIGHT);
    const n = data.months.length;
    q("[data-inner]").style.width = `calc((100% + 10px) * ${n / VISIBLE} - 10px)`;
    q("[data-bars]").replaceChildren(
      ...data.months.map((m, i) => {
        const b = html(`
          <button type="button" data-press style="flex:1 1 0;min-width:0;border:0;padding:0;background:transparent;cursor:pointer;display:flex;flex-direction:column;align-items:center">
            <span style="width:100%;height:${HEIGHT + 24}px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px">
              <span data-v style="position:relative;z-index:1;padding:0 4px;border-radius:9px;background:var(--bg);font-size:13px;font-weight:700;line-height:18px;letter-spacing:-.2px"></span>
              <span data-bar aria-hidden="true" class="papel" style="position:relative;flex:none;width:100%;box-sizing:border-box;border:1.5px solid var(--line);border-radius:18px;overflow:hidden;transform-origin:50% 100%">
                <span data-parts style="position:absolute;inset:0;display:flex;flex-direction:column-reverse;gap:2px;background:var(--surface);transition:opacity .25s"></span>
              </span>
            </span>
            <span data-m style="margin-top:8px;height:28px;padding:0 10px;border-radius:99px;display:flex;align-items:center;font-size:14px;font-weight:700"></span>
          </button>
        `);
        b.dataset.month = m.month;
        b.setAttribute("aria-label", `${monthLabel(m.month)}: ${eurosInt(m.totalCents)} €${isOver(m) ? ", te pasaste del presupuesto" : ""}`);
        b.querySelector("[data-v]").textContent = m.totalCents ? eurosInt(m.totalCents) : "";
        b.querySelector("[data-m]").textContent = short(m.month);
        const bar = b.querySelector("[data-bar]");
        if (m.totalCents > 0) {
          bar.style.height = Math.max(12, height(m.totalCents)) + "px";
          bar.style.background = isOver(m) ? UP : REST;
          b.querySelector("[data-parts]").append(
            ...m.categories.filter((x) => x.cents > 0).map((x) => {
              const part = document.createElement("span");
              part.style.cssText = `flex:${x.cents} 1 0;background:${catOf(x.id).color}`;
              return part;
            })
          );
        } else {
          // Un mes sin pagos: hueco punteado, para que se vea que está vacío.
          bar.style.cssText += ";height:12px;border:1.5px dashed var(--line-dash);background:transparent";
          b.querySelector("[data-parts]").remove();
        }
        if (rise) bar.style.animation = `rise .5s cubic-bezier(.3,1.35,.5,1) ${i * 45}ms backwards`;
        b.addEventListener("click", () => {
          sel = m.month;
          mark();
          detail();
        });
        return b;
      })
    );
    const avg = data.averageCents;
    q("[data-avg]").hidden = !(avg > 0);
    q("[data-avg]").style.top = HEIGHT + 23 - height(avg || 0) + "px";
    q("[data-avg-key]").style.display = avg > 0 ? "flex" : "none";
    q("[data-avg-text]").textContent = `Tu media: ${eurosInt(avg || 0)} €`;
    q("[data-over-key]").style.display = data.months.some(isOver) ? "flex" : "none";
    mark();
  }

  // Al elegir un mes su barra se abre por categorías; las barras no vuelven a subir.
  function mark() {
    for (const b of q("[data-bars]").children) {
      const on = b.dataset.month === sel;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      const parts = b.querySelector("[data-parts]");
      if (parts) parts.style.opacity = on ? "1" : "0";
      b.querySelector("[data-v]").style.color = on ? "var(--ink)" : "var(--muted)";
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
    q("[data-of]").textContent = m.budgetCents > 0 ? `de ${eurosInt(m.budgetCents)}` : "";
    const diff = q("[data-diff]");
    if (before) change(diff, m.totalCents, before.totalCents, `que en ${short(before.month)}${before.sameDay ? " a estas alturas" : ""}`);
    else {
      diff.style.background = "var(--surface)";
      diff.textContent = "Sin mes anterior con el que comparar";
    }
    q("[data-before]").textContent = before && m.categories.length ? before.sameDay ? `frente a ${short(before.month)} a estas alturas` : `frente a ${monthLabel(before.month)}` : "";
    q("[data-cats]").hidden = !m.categories.length;
    q("[data-empty]").hidden = !!m.categories.length;
    const top = Math.max(1, ...m.categories.flatMap((x) => [x.cents, x.beforeCents]));
    q("[data-cats]").replaceChildren(...m.categories.map((x) => row(x, m, before, top)));
  }

  // Una categoría: dos barras con su mes escrito al lado (arriba el elegido, en su color; debajo el anterior, en gris)
  // y a la derecha lo gastado y la diferencia dicha con palabras. Todas las barras de la lista usan la misma escala.
  function row(x, m, before, top) {
    const cat = catOf(x.id);
    const r = html(`
      <a style="padding:12px 14px">
        <span data-ic class="ic-circle" style="box-sizing:border-box"></span>
        <span style="flex:1;min-width:0">
          <span style="display:flex;align-items:baseline;gap:10px">
            <span data-n style="flex:1;min-width:0;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
            <span data-c style="flex:none;font-size:17px;font-weight:800;white-space:nowrap"></span>
          </span>
          <span style="display:flex;align-items:center;gap:10px;margin-top:5px">
            <span data-lines style="flex:1;min-width:0;display:grid;grid-template-columns:auto 1fr;gap:3px 8px;align-items:center;font-size:12px;font-weight:600;line-height:14px;color:var(--muted)"></span>
            <span data-d style="flex:none;min-width:88px;display:flex;align-items:center;justify-content:flex-end;gap:6px;font-size:13px;font-weight:700;white-space:nowrap"></span>
          </span>
        </span>
      </a>
    `);
    r.href = "#/movimientos?categoria=" + x.id;
    r.addEventListener("click", () => (view.month = m.month));
    const ic = r.querySelector("[data-ic]");
    if (cat.icon) {
      ic.style.background = cat.color;
      ic.innerHTML = categoryIcon(cat.icon, 20);
    } else {
      ic.style.border = "1.5px dashed var(--line-dash)";
      ic.innerHTML = ICON.alert;
    }
    r.querySelector("[data-n]").textContent = cat.name;
    r.querySelector("[data-c]").textContent = eurosInt(x.cents) + " €";
    const line = (month, cents, color) => {
      const label = document.createElement("span");
      label.textContent = short(month);
      if (cents <= 0) {
        // Sin gasto (o con más devuelto que gastado) no hay barra: se dice.
        const none = document.createElement("span");
        none.textContent = cents < 0 ? eurosInt(cents) + " €" : "nada";
        return [label, none];
      }
      const bar = html(`<span aria-hidden="true" style="height:10px;box-sizing:border-box;border-radius:99px;border:1px solid var(--line)"></span>`);
      bar.style.background = color;
      if (color === "var(--surface)") bar.style.border = "1.5px dashed var(--line-dash)"; // por revisar, como su icono
      bar.style.width = `max(10px, ${(cents / top) * 100}%)`;
      return [label, bar];
    };
    const lines = r.querySelector("[data-lines]");
    lines.append(...line(m.month, x.cents, cat.icon ? cat.color : "var(--surface)"));
    const d = r.querySelector("[data-d]");
    if (!before) {
      d.remove();
      return r;
    }
    lines.append(...line(before.month, x.beforeCents, "var(--line)"));
    const diff = Math.round(x.cents / 100) - Math.round(x.beforeCents / 100);
    if (diff) {
      const dot = html(`<span aria-hidden="true" class="papel" style="flex:none;width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:var(--ink)"></span>`);
      dot.style.background = diff > 0 ? UP : DOWN;
      dot.textContent = diff > 0 ? "↑" : "↓";
      d.append(dot);
    }
    d.append(diff ? `${eurosInt(Math.abs(diff) * 100)} € ${diff > 0 ? "más" : "menos"}` : "igual");
    return r;
  }

  const load = () =>
    swr("/compare", (res) => {
      const first = !data;
      data = res;
      if (!data.months.some((m) => m.month === sel)) sel = data.current;
      q("[data-box]").hidden = false;
      const box = q("[data-scroll]");
      const scroll = box.scrollLeft;
      bars(first);
      detail();
      const place = () => (box.clientWidth ? (box.scrollLeft = first ? box.scrollWidth : scroll) : requestAnimationFrame(place));
      place();
    }).catch((err) => (q(".error").textContent = err.message));
  load();
  onReturn(el, load);
  return el;
}
