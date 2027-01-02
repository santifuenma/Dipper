// Pantalla "Comparar": la conclusión (cuánto más o menos que el mes anterior y por qué), una barra por mes junto a la media y, debajo, en qué
// se ha gastado más y en qué menos, con las cifras de los dos meses.
// Arriba, lo gastado y lo ahorrado del mes: el que se toca manda en la conclusión, la gráfica y la lista.
// Los primeros días del mes no se compara (ver compareParts). Las cifras vienen calculadas de /api/compare.
import { api, changed, onReturn, swr } from "../api.js";
import { html, ICON, iconSize } from "../dom.js";
import { changeText, COMPARE_FROM, compareParts, conclusion, eurosInt, monthLabel, monthTitle, shiftMonth } from "../format.js";
import { categoryIcon } from "../icons.js";
import { askAmount, countTo, savingsSheet, tabBar, undoBar } from "../components.js";
import { go } from "../nav.js";
import { appear, smooth } from "../suave.js";
import { view } from "./inicio.js";

const HEIGHT = 148; // la barra más alta
const LOW = 36; // la más baja: con menos, las esquinas de 18 ya no cabrían y se aplastarían
const TRUE = 50; // desde aquí el alto es el que toca; por debajo se aprieta entre LOW y TRUE, y la que es menos sigue siendo más baja
const tall = (part) => Math.round(part * HEIGHT >= TRUE ? part * HEIGHT : LOW + part * HEIGHT * (1 - LOW / TRUE));
const SAVED = { name: "Ahorro", color: "#98EBC6", icon: "aho" };
const VISIBLE = 5; // meses a la vista; los demás, deslizando

export function renderComparar() {
  let data = null;
  let sel = view.month;
  let saving = false; // se está viendo el ahorro

  const el = html(`
    <div class="screen seccion comparar">
      <div class="topbar">
        <span class="title">Comparar</span>
      </div>
      <div class="cuerpo noscroll">
        <div data-box hidden>
          <div data-what class="que-es"></div>
          <div class="dos" data-sigue>
            <button type="button" data-spent data-press><small>Has gastado</small><b></b></button>
            <button type="button" data-saved data-press><small>Has ahorrado</small><b></b></button>
          </div>
          <div data-why class="card-box" hidden><span data-ic class="ic-circle"></span><span><b></b><small></small></span></div>
          <div data-note class="frente"></div>
          <div data-chart data-sigue class="grafica">
            <div>
              <div data-avg class="mes"><span><b></b><i class="vacia"></i></span><em>media</em><small>al mes</small></div>
              <div data-scroll class="noscroll"><div data-bars role="group" aria-label="Gasto de cada mes"></div></div>
            </div>
          </div>
          <div data-cats></div>
          <div data-empty hidden>No hay pagos en este mes ni en el anterior.</div>
          <div data-more></div>
        </div>
        <div class="error" role="alert"></div>
      </div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  el.append(tabBar("/comparar"));
  const short = (m) => monthTitle(m).slice(0, 3);
  const nameOf = (m) => monthLabel(m).split(" ")[0];
  const catOf = (id) => data.categories.find((c) => c.id === id) || { name: "Por revisar" };

  // La barra por dentro: un tramo por categoría, con su color, el mayor arriba. Solo se ve en el mes elegido.
  // Lo muy pequeño se dibuja de 3 px para que no desaparezca, si la barra da para ello.
  function split(m, high) {
    const cats = m.categories.filter((x) => x.cents > 0).sort((a, b) => b.cents - a.cents);
    const fits = high >= cats.length * 5;
    const box = html(`<span class="barra-cats" aria-hidden="true"></span>`);
    box.style.gap = fits ? "" : "0";
    for (const x of cats) {
      const part = document.createElement("span");
      part.style.flexGrow = x.cents;
      part.style.minHeight = fits ? "3px" : "0";
      part.style.background = catOf(x.id).color || "var(--track)";
      box.append(part);
    }
    return box;
  }

  function bars(rise) {
    const of = (m) => (saving ? (m.saved ? m.saved.cents : null) : m.totalCents); // null: no se apuntó
    const avg = saving ? data.averageSavedCents : data.averageCents;
    const top = Math.max(1, avg || 0, ...data.months.map((m) => of(m) || 0));
    const height = (cents) => tall(Math.max(0, cents) / top) + "px";
    q("[data-chart]").hidden = data.months.length < 2; // un mes solo no se compara con nada
    q("[data-chart] > div").style.setProperty("--columnas", Math.min(VISIBLE, data.months.length) + (avg > 0 ? 1 : 0));
    q("[data-chart]").classList.toggle("plana", !data.months.some((m) => of(m) > 0)); // sin nada que dibujar, más baja
    const mean = q("[data-avg]");
    const meanWas = mean.hidden;
    mean.hidden = !(avg > 0);
    if (meanWas && !mean.hidden && !rise) appear(mean, 0);
    mean.querySelector("b").textContent = eurosInt(avg || 0);
    mean.querySelector("i").style.height = height(avg || 0);
    q("[data-bars]").setAttribute("aria-label", saving ? "Ahorro de cada mes" : "Gasto de cada mes");
    // Con los mismos meses se reutilizan las barras: cambian de alto y de color sin volver a empezar.
    const old = [...q("[data-bars]").children];
    const same = old.length === data.months.length && old.every((b, i) => b.dataset.month === data.months[i].month);
    const drawn = data.months.map((m, i) => {
      const now = m.month === data.current;
      const cents = of(m);
      const b = same ? old[i] : html(`<button type="button" class="mes" data-press><span><b></b><i></i></span><em></em><small></small></button>`);
      b.dataset.month = m.month;
      b.setAttribute("aria-label", `${monthLabel(m.month)}${now ? ", hasta hoy" : ""}: ${cents === null ? "sin apuntar" : eurosInt(cents) + " €"}`);
      b.querySelector("b").textContent = cents === null ? "–" : cents || saving ? eurosInt(cents) : "";
      b.querySelector("em").textContent = short(m.month);
      b.querySelector("small").textContent = now ? "hasta hoy" : "";
      const bar = b.querySelector("i");
      bar.style.height = cents === null ? LOW + "px" : height(cents);
      bar.classList.toggle("vacia", !(cents > 0)); // un mes sin pagos o sin ahorro: hueco punteado
      bar.replaceChildren(...(saving || !(cents > 0) ? [] : [split(m, tall(cents / top))]));
      bar.classList.toggle("dividida", !!bar.children.length);
      if (rise) bar.style.animation = `crece .5s cubic-bezier(.3,1.2,.5,1) ${i * 45}ms backwards`;
      if (!same)
        b.addEventListener("click", () => {
          if (sel === m.month) return;
          sel = m.month;
          change(() => {
            mark();
            detail();
          });
        });
      return b;
    });
    if (!same) q("[data-bars]").replaceChildren(...drawn);
    mark();
  }

  function mark() {
    const m = data.months.find((x) => x.month === sel);
    const base = (saving ? savedCompares(m) : compareParts(m)) ? shiftMonth(sel, -1) : ""; // con el que se compara
    for (const b of q("[data-bars]").children) {
      b.setAttribute("aria-pressed", b.dataset.month === sel ? "true" : "false");
      b.classList.toggle("base", b.dataset.month === base);
    }
  }

  // Lo que hay bajo el título se cambia de una vez y cada parte va suave a su sitio.
  const change = (run) => smooth(q("[data-box]"), [...q("[data-box]").children].filter((x) => !("copia" in x.dataset)), run);

  // El ahorro del mes en marcha no se compara: al acabar, lo que sobre también puede sumar.
  const savedCompares = (m) => !!m.saved && m.savedBeforeCents !== null && m.month !== data.current;

  function figures(m) {
    const put = (btn, cents, on) => {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("papel", on);
      const b = btn.querySelector("b");
      const draw = (c) => {
        const text = c === null ? "" : eurosInt(c);
        b.textContent = text || "Sin apuntar";
        b.classList.toggle("sin", !text);
        b.style.setProperty("--k", text.length <= 6 ? 1 : text.length <= 7 ? 0.84 : 0.66);
        if (text) b.append(html(`<em>€</em>`));
      };
      // De una cifra a otra, cuenta; entre una cifra y "Sin apuntar", se funde.
      const was = btn.cents;
      btn.cents = cents;
      if (was === cents) return;
      if (was !== undefined && was !== null && cents !== null) return countTo(b, was, cents, draw);
      cancelAnimationFrame(b.counting);
      draw(cents);
      if (was !== undefined) appear(b, 8);
    };
    q("[data-what]").textContent = `En ${nameOf(m.month)}${m.month === data.current ? ", hasta hoy" : ""}`;
    put(q("[data-spent]"), m.totalCents, !saving);
    put(q("[data-saved]"), m.saved ? m.saved.cents : null, saving);
    el.classList.toggle("ahorrado", saving);
  }

  for (const [name, on] of [["spent", false], ["saved", true]])
    q(`[data-${name}]`).addEventListener("click", () => {
      if (saving === on) return;
      saving = on;
      change(() => {
        bars(false);
        detail();
      });
    });

  // Ahorro: cuánto más o menos que el mes anterior, lo que se lleva en total y de dónde sale.
  function savedDetail(m) {
    const last = nameOf(shiftMonth(m.month, -1));
    const name = nameOf(m.month);
    const now = m.month === data.current;
    const why = q("[data-why]");
    why.hidden = !savedCompares(m);
    if (!why.hidden) {
      const { text } = changeText(m.saved.cents, m.savedBeforeCents);
      why.querySelector("b").textContent = `${text || "Lo mismo"} que en ${last}`;
      why.querySelector("small").textContent = `Llevas ${eurosInt(data.savedTotalCents)}\u00a0€ ahorrados en total.`;
      const ic = why.querySelector("[data-ic]");
      ic.hidden = false;
      paint(ic, SAVED);
    }
    q("[data-note]").hidden = !why.hidden || !m.saved;
    q("[data-note]").textContent = now ? `Cuando acabe ${name} podrás compararlo con ${last}.` : `No apuntaste ahorro en ${last} para comparar.`;
    q("[data-empty]").hidden = !!m.saved;
    q("[data-empty]").textContent = now ? (data.toSave ? `Aún no has apartado tu ahorro de ${name}.` : `Aún no has elegido cuánto ahorrar en ${name}.`) : `No apuntaste ahorro en ${name}.`;
    const button = (text, run) => {
      const b = html(`<button type="button" class="btn btn-white"></button>`);
      b.textContent = text;
      b.addEventListener("click", run);
      return b;
    };
    q("[data-more]").replaceChildren(
      ...(m.saved ? [] : [now ? (data.toSave ? button("Apartar mi ahorro", () => savingsSheet(data.toSave)) : button("Elegir mi ahorro", () => ((view.month = data.current), go("/presupuesto")))) : button("Apuntar lo que ahorré", () => pastSheet(m))])
    );
    if (!m.saved) return q("[data-cats]").replaceChildren();
    const line = (cat, title, text, cents) => {
      const r = html(`<a><span data-ic class="ic-circle"></span><span data-n><b></b><small></small></span><span class="gastado"></span></a>`);
      paint(r.querySelector("[data-ic]"), cat);
      r.querySelector("b").textContent = title;
      r.querySelector("small").textContent = text;
      r.querySelector(".gastado").textContent = eurosInt(cents) + " €";
      return r;
    };
    const box = html(`<div class="card-box grupo"></div>`);
    if (m.saved.past) {
      const r = line(SAVED, "Ahorro apuntado", "Toca para cambiarlo", m.saved.asideCents);
      r.setAttribute("role", "button");
      r.tabIndex = 0;
      r.dataset.press = "";
      r.addEventListener("click", () => pastSheet(m));
      r.addEventListener("keydown", (e) => e.key === "Enter" && pastSheet(m));
      box.append(r);
    } else if (m.saved.asideCents !== null) box.append(line(SAVED, "Apartado", "Lo que confirmaste", m.saved.asideCents));
    if (m.saved.leftoverCents) box.append(line({ color: "#CDB6FF", svg: ICON.calendar }, "Lo que sobró", "Lo guardaste al acabar el mes", m.saved.leftoverCents));
    q("[data-cats]").replaceChildren(html(`<h2>De dónde sale</h2>`), box);
  }

  // Escribir lo que se ahorró en un mes pasado.
  function pastSheet(m) {
    const old = m.saved ? m.saved.asideCents : 0;
    const name = nameOf(m.month);
    const save = (cents) => api("/savings/past", { month: m.month, cents }).then(changed);
    const run = async (cents) => {
      if (cents === old) return;
      q(".error").textContent = "";
      try {
        await save(cents);
        undoBar(cents ? `${eurosInt(cents)} € de ahorro en ${name}` : `Sin ahorro en ${name}`, () => save(old));
      } catch (err) {
        q(".error").textContent = err.message;
      }
    };
    askAmount("Ahorro de " + name, SAVED, run, old || null, { label: "ese mes", text: "Tu presupuesto de ese mes no cambia.", remove: old ? { label: "Quitarlo", run: () => run(0) } : null });
  }

  function detail() {
    const at = data.months.findIndex((x) => x.month === sel);
    const m = data.months[at];
    figures(m);
    if (saving) return savedDetail(m);
    q("[data-more]").replaceChildren();
    const parts = compareParts(m);
    const last = nameOf(shiftMonth(m.month, -1));
    // Por qué no se compara: es pronto, o el mes anterior está vacío.
    const now = m.month === data.current;
    const soon = now && data.today < COMPARE_FROM && at > 0 && data.months[at - 1].totalCents > 0;
    const note = soon ? `Desde el día ${COMPARE_FROM} podrás compararlo con ${last}.` : `No hay pagos en ${last}${now && at > 0 ? ` a día ${data.today}` : ""} para comparar.`;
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

  const paintIcon = (ic, id) => paint(ic, catOf(id));
  // cat: { color, icon } de categoría o { color, svg }; sin icono, "Por revisar".
  function paint(ic, cat) {
    if (cat.svg) cat = { ...cat, icon: cat.svg };
    ic.style.background = cat.icon ? cat.color : "";
    ic.style.border = cat.icon ? "" : "1.5px dashed var(--line-dash)";
    ic.innerHTML = cat.svg ? iconSize(cat.svg, 20) : cat.icon ? categoryIcon(cat.icon, 20) : ICON.alert;
  }

  // Una categoría. Comparando: "Nov 117 € → Dic 72 €" y la diferencia en su pastilla; si no, solo lo gastado.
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
      change(() => {
        bars(first);
        detail();
      });
      const place = () => (box.clientWidth || box.closest("[hidden]") ? (box.scrollLeft = first ? box.scrollWidth : scroll) : requestAnimationFrame(place));
      place();
    }).catch((err) => (q(".error").textContent = err.message));
  load();
  onReturn(el, load);
  return el;
}
