// Pantalla "Comparar": una barra por mes, junto a la media, y debajo qué ha cambiado frente al mes anterior, empezando por lo que más.
// Los primeros días del mes no se compara (ver compareParts). Las cifras vienen calculadas de /api/compare.
import { onReturn, swr } from "../api.js";
import { html, ICON } from "../dom.js";
import { changeText, COMPARE_FROM, compareParts, eurosInt, monthLabel, shiftMonth } from "../format.js";
import { categoryIcon } from "../icons.js";
import { drawCompare, tabBar } from "../components.js";
import { view } from "./inicio.js";

const HEIGHT = 148; // la barra más alta
const VISIBLE = 5; // meses a la vista; los demás, deslizando

export function renderComparar() {
  let data = null;
  let sel = view.month;

  const el = html(`
    <div class="screen seccion comparar">
      <div class="topbar fija">
        <span class="title">Comparar</span>
      </div>
      <div data-box hidden>
        <div data-what class="que-es"></div>
        <div data-total class="euros"><span></span><em>€</em></div>
        <div data-compare class="frente"><b></b><span></span></div>
        <div data-chart class="grafica">
          <div>
            <div data-avg class="mes"><span><b></b><i class="vacia"></i></span><em>media</em><small>al mes</small></div>
            <div data-scroll class="noscroll"><div data-bars role="group" aria-label="Gasto de cada mes"></div></div>
          </div>
        </div>
        <h2 data-head></h2>
        <div data-cats class="card-box grupo"></div>
        <div data-empty hidden>No hay pagos en este mes ni en el anterior.</div>
      </div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  el.append(tabBar("/comparar"));
  const short = (m) => monthLabel(m).slice(0, 3);
  const nameOf = (m) => monthLabel(m).split(" ")[0];
  const catOf = (id) => data.categories.find((c) => c.id === id) || { name: "Por revisar" };

  function bars(rise) {
    const avg = data.averageCents;
    const top = Math.max(1, avg || 0, ...data.months.map((m) => m.totalCents));
    const height = (cents) => Math.max(12, Math.round((cents / top) * HEIGHT)) + "px";
    q("[data-chart]").hidden = data.months.length < 2; // un mes solo no se compara con nada
    q("[data-chart] > div").style.setProperty("--columnas", Math.min(VISIBLE, data.months.length) + (avg > 0 ? 1 : 0));
    const mean = q("[data-avg]");
    mean.hidden = !(avg > 0);
    mean.querySelector("b").textContent = eurosInt(avg || 0);
    mean.querySelector("i").style.height = height(avg || 0);
    q("[data-bars]").replaceChildren(
      ...data.months.map((m, i) => {
        const now = m.month === data.current;
        const b = html(`<button type="button" class="mes" data-press><span><b></b><i></i></span><em></em><small></small></button>`);
        b.dataset.month = m.month;
        b.setAttribute("aria-label", `${monthLabel(m.month)}${now ? ", hasta hoy" : ""}: ${eurosInt(m.totalCents)} €`);
        b.querySelector("b").textContent = m.totalCents ? eurosInt(m.totalCents) : "";
        b.querySelector("em").textContent = short(m.month);
        b.querySelector("small").textContent = now ? "hasta hoy" : "";
        const bar = b.querySelector("i");
        bar.style.height = height(m.totalCents);
        bar.classList.toggle("vacia", m.totalCents <= 0); // un mes sin pagos: hueco punteado
        if (rise) bar.style.animation = `rise .5s cubic-bezier(.3,1.35,.5,1) ${i * 45}ms backwards`;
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

  function mark() {
    for (const b of q("[data-bars]").children) b.setAttribute("aria-pressed", b.dataset.month === sel ? "true" : "false");
  }

  function detail() {
    const at = data.months.findIndex((x) => x.month === sel);
    const m = data.months[at];
    const parts = compareParts(m);
    const last = nameOf(shiftMonth(m.month, -1));
    // Por qué no se compara: es pronto, o el mes anterior está vacío.
    const now = m.month === data.current;
    const soon = now && data.today < COMPARE_FROM && at > 0 && data.months[at - 1].totalCents > 0;
    const note = soon ? `Desde el día ${COMPARE_FROM} podrás compararlo con ${last}.` : `No hay pagos en ${last}${now && at > 0 ? ` a día ${data.today}` : ""} para comparar.`;
    q("[data-what]").textContent = "Has gastado en " + nameOf(m.month);
    const total = eurosInt(m.totalCents);
    q("[data-total] > span").textContent = total;
    q("[data-total]").style.setProperty("--k", total.length <= 5 ? 1 : total.length <= 7 ? 0.88 : 0.7);
    drawCompare(q("[data-compare]"), parts, m.categories.some((x) => x.cents) ? note : ""); // sin pagos ya lo dice el recuadro

    // Comparando, primero lo que más ha cambiado; si no, en qué se ha ido más.
    const cats = m.categories
      .filter((x) => x.cents || (parts && x.beforeCents))
      .map((x) => ({ ...x, ...changeText(x.cents, x.beforeCents) }))
      .sort((a, b) => (parts && Math.abs(b.diff) - Math.abs(a.diff)) || b.cents - a.cents);
    q("[data-head]").textContent = parts ? "Qué ha cambiado" : "En qué has gastado";
    q("[data-head]").hidden = q("[data-cats]").hidden = !cats.length;
    q("[data-empty]").hidden = !!cats.length;
    q("[data-empty]").textContent = `No hay pagos en ${nameOf(m.month)}.`;
    q("[data-cats]").replaceChildren(...cats.map((x) => row(x, m, !!parts)));
  }

  // Una categoría. Comparando: "72 € · antes 117 €" y la diferencia en su pastilla; si no, solo lo gastado.
  function row(x, m, compared) {
    const cat = catOf(x.id);
    const r = html(`<a data-press><span data-ic class="ic-circle"></span><span data-n><b></b></span></a>`);
    r.href = "#/historial?categoria=" + x.id;
    r.addEventListener("click", () => (view.month = m.month));
    const ic = r.querySelector("[data-ic]");
    if (cat.icon) {
      ic.style.background = cat.color;
      ic.innerHTML = categoryIcon(cat.icon, 20);
    } else {
      ic.style.border = "1.5px dashed var(--line-dash)";
      ic.innerHTML = ICON.alert;
    }
    r.querySelector("[data-n] > b").textContent = cat.name;
    if (!compared) r.append(html(`<span class="gastado">${eurosInt(x.cents)} €</span>`));
    else {
      r.querySelector("[data-n]").append(html(`<small><strong>${eurosInt(x.cents)} €</strong> · antes ${eurosInt(x.beforeCents)} €</small>`));
      r.append(html(x.diff ? `<span class="diferencia papel${x.diff > 0 ? " mas" : ""}">${x.text}</span>` : `<span class="igual">igual</span>`));
    }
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
      const place = () => (box.clientWidth || box.closest("[hidden]") ? (box.scrollLeft = first ? box.scrollWidth : scroll) : requestAnimationFrame(place));
      place();
    }).catch((err) => (q(".error").textContent = err.message));
  load();
  onReturn(el, load);
  return el;
}
