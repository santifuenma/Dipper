// Pantalla "Comparar": la conclusión (cuánto más o menos que el mes anterior y por qué), una barra por mes junto a la media y, debajo, en qué
// se ha gastado más y en qué menos, con las cifras de los dos meses.
// Los primeros días del mes no se compara (ver compareParts). Las cifras vienen calculadas de /api/compare.
import { onReturn, swr } from "../api.js";
import { html, ICON } from "../dom.js";
import { changeText, COMPARE_FROM, compareParts, conclusion, eurosInt, monthLabel, shiftMonth } from "../format.js";
import { categoryIcon } from "../icons.js";
import { tabBar } from "../components.js";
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
        <div data-why class="card-box" hidden><span data-ic class="ic-circle"></span><span><b></b><small></small></span></div>
        <div data-note class="frente"></div>
        <div data-chart class="grafica">
          <div>
            <div data-avg class="mes"><span><b></b><i class="vacia"></i></span><em>media</em><small>al mes</small></div>
            <div data-scroll class="noscroll"><div data-bars role="group" aria-label="Gasto de cada mes"></div></div>
          </div>
        </div>
        <div data-cats></div>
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
    const base = compareParts(data.months.find((x) => x.month === sel)) ? shiftMonth(sel, -1) : ""; // con el que se compara
    for (const b of q("[data-bars]").children) {
      b.setAttribute("aria-pressed", b.dataset.month === sel ? "true" : "false");
      b.classList.toggle("base", b.dataset.month === base);
    }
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
    const cats = m.categories.filter((x) => x.cents || (parts && x.beforeCents)).map((x) => ({ ...x, name: catOf(x.id).name, ...changeText(x.cents, x.beforeCents) }));
    const why = q("[data-why]");
    why.hidden = !parts;
    if (parts) {
      const end = conclusion(parts, changeText(m.totalCents, m.previous.totalCents).diff, cats);
      why.querySelector("b").textContent = end.title;
      why.querySelector("small").textContent = end.text;
      why.querySelector("[data-ic]").hidden = !end.main;
      if (end.main) paintIcon(why.querySelector("[data-ic]"), end.main.id);
    }
    q("[data-note]").textContent = note;
    q("[data-note]").hidden = !!parts || !m.categories.some((x) => x.cents); // sin pagos ya lo dice el recuadro

    const list = (title, items) => {
      if (!items.length) return [];
      const head = html(`<h2></h2>`);
      head.textContent = title;
      const box = html(`<div class="card-box grupo"></div>`);
      box.append(...items.map((x) => row(x, m, !!parts)));
      return [head, box];
    };
    let lists;
    if (!parts) lists = list("En qué has gastado", cats.sort((a, b) => b.cents - a.cents));
    else {
      const more = list("Has gastado más en", cats.filter((x) => x.diff > 0).sort((a, b) => b.diff - a.diff));
      const less = list("Has gastado menos en", cats.filter((x) => x.diff < 0).sort((a, b) => a.diff - b.diff));
      lists = m.totalCents < m.previous.totalCents ? [...less, ...more] : [...more, ...less]; // primero, lo que explica la conclusión
      const same = cats.filter((x) => !x.diff).map((x) => x.name);
      if (same.length) {
        const p = html(`<p class="iguales"></p>`);
        p.textContent = `Igual que en ${last}: ${new Intl.ListFormat("es").format(same)}.`;
        lists.push(p);
      }
    }
    q("[data-cats]").replaceChildren(...lists);
    q("[data-empty]").hidden = !!cats.length;
    q("[data-empty]").textContent = `No hay pagos en ${nameOf(m.month)}.`;
  }

  function paintIcon(ic, id) {
    const cat = catOf(id);
    ic.style.background = cat.icon ? cat.color : "";
    ic.style.border = cat.icon ? "" : "1.5px dashed var(--line-dash)";
    ic.innerHTML = cat.icon ? categoryIcon(cat.icon, 20) : ICON.alert;
  }

  // Una categoría. Comparando: "nov 117 € → dic 72 €" y la diferencia en su pastilla; si no, solo lo gastado.
  function row(x, m, compared) {
    const r = html(`<a data-press><span data-ic class="ic-circle"></span><span data-n><b></b></span></a>`);
    r.href = "#/historial?categoria=" + x.id;
    r.addEventListener("click", () => (view.month = m.month));
    paintIcon(r.querySelector("[data-ic]"), x.id);
    r.querySelector("[data-n] > b").textContent = x.name;
    if (!compared) r.append(html(`<span class="gastado">${eurosInt(x.cents)} €</span>`));
    else {
      const part = (month, cents) => `<span>${short(month)} ${eurosInt(cents)} €</span>`;
      r.querySelector("[data-n]").append(html(`<small>${part(m.previous.month, x.beforeCents)} <span><span aria-hidden="true">→</span> ${part(m.month, x.cents)}</span></small>`));
      r.append(html(`<span class="diferencia papel${x.diff > 0 ? " mas" : ""}">${x.text}</span>`));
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
