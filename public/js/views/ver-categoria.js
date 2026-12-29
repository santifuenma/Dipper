// Pantalla "Tap en categoría" (Categoria.dc.html). El botón de arriba abre "Editar categoría".
import { onReturn, swr } from "../api.js";
import { emptyNote, fitMovements, movementGroups, movementsHead } from "../components.js";
import { html, ICON, iconSize } from "../dom.js";
import { euros, eurosInt, leftShown, monthLabel } from "../format.js";
import { categoryIcon } from "../icons.js";
import { view } from "./inicio.js";


export function renderVerCategoria(params) {
  const id = Number(params.get("id"));
  const el = html(`
    <div class="screen" style="padding-bottom:0">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span data-title class="title"></span>
        <a href="#/categoria?id=${id}" data-press aria-label="Editar categoría" class="round-btn">${ICON.edit}</a>
      </div>
      <div data-body style="padding:8px 0 max(16px, env(safe-area-inset-bottom))"></div>
      <div class="error" role="alert"></div>
    </div>
  `);
  const body = el.querySelector("[data-body]");

  const load = () => swr(`/month?month=${view.month || ""}&categoria=${id}`, (data) => {
      const cat = data.categories.find((c) => c.id === id);
      if (!cat) {
        el.querySelector(".error").textContent = "Esa categoría ya no existe.";
        return;
      }
      el.querySelector("[data-title]").textContent = cat.name;
      const mine = data.charges; // ya vienen solo los de esta categoría
      const spent = cat.spentCents;
      const budget = cat.budgetCents;
      const left = leftShown(budget, spent);
      const room = leftShown(cat.limitCents, spent); // lo que se puede gastar sin pasarse del mes, si otra se ha pasado
      const isCurrent = data.month === data.current;

      const top = html(`
        <div>
          <div style="position:relative;overflow:hidden;width:100%;height:164px;box-sizing:border-box;border:1.5px solid var(--line);border-radius:28px;background:var(--tile)">
            <div data-fill class="fill"></div>
            <div style="position:relative;z-index:2;height:100%;box-sizing:border-box;padding:14px 18px;display:flex;flex-direction:column;justify-content:space-between">
              <div style="display:flex;justify-content:space-between;align-items:flex-start">
                <span data-ic></span>
                <span data-budget style="font-size:16px;font-weight:700"></span>
              </div>
              <div>
                <div style="display:flex;align-items:baseline;gap:8px">
                  <span data-spent style="font-size:64px;font-weight:800;line-height:1;letter-spacing:-2.5px"></span>
                  <span style="font-size:30px;font-weight:700">€</span>
                  <span data-pill hidden class="de-mas" style="font-size:15px;padding:5px 12px"></span>
                </div>
                <div data-of style="font-size:16px;font-weight:700"></div>
              </div>
            </div>
          </div>
          <div data-pace hidden class="ritmo">
            <div data-pace-nums><div><b data-day></b><span data-day-txt></span></div><div><b data-days></b><span data-days-txt></span></div></div>
            <div data-warn hidden><span style="flex:none;display:flex">${iconSize(ICON.alert, 18)}</span><span data-warn-txt></span></div>
          </div>
          <div data-bycard-wrap>
            <div style="margin-top:24px;font-size:17px;font-weight:800">Por tarjeta</div>
            <div data-bycard style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"></div>
          </div>
        </div>
      `);
      const fill = top.querySelector("[data-fill]");
      fill.style.setProperty("--color", cat.color);
      fill.style.height = (budget > 0 ? Math.min(100, (spent / budget) * 100) : 0) + "%";
      top.querySelector("[data-ic]").innerHTML = categoryIcon(cat.icon, 34, 2);
      // Igual que en Inicio: en grande lo que queda; sin presupuesto, lo gastado.
      const big = top.querySelector("[data-spent]");
      big.textContent = eurosInt(budget > 0 ? Math.abs(left) : spent);
      if (big.textContent.length > 5) big.style.fontSize = "54px"; // 12.222: que quepa con su pastilla
      top.querySelector("[data-of]").textContent = `gastado ${budget > 0 ? eurosInt(spent) + " € " : ""}${isCurrent ? "este mes" : "en " + monthLabel(data.month)}`;
      top.querySelector("[data-budget]").textContent = budget > 0 ? `de ${eurosInt(budget)} €` : "sin tope";
      if (budget > 0) {
        const pill = top.querySelector("[data-pill]");
        pill.hidden = false;
        pill.textContent = left < 0 ? "de más" : left === 100 ? "restante" : "restantes";
        pill.classList.toggle("restan", left >= 0);
      }

      // Cómo llegar a fin de mes, en dos cifras: "29 € al día · 2 días". El aviso, solo si otras categorías se han pasado.
      if (isCurrent && budget > 0 && left > 0) {
        const set = (k, v) => (top.querySelector(`[data-${k}]`).textContent = v);
        const days = data.daysLeft;
        const none = !!cat.cutCents && room <= 0;
        top.querySelector("[data-pace]").hidden = false;
        top.querySelector("[data-pace-nums]").hidden = none;
        const perDay = cat.perDayCents;
        set("day", perDay === null ? `${eurosInt(room)} €` : perDay >= 100 ? `${eurosInt(Math.floor(perDay / 100) * 100)} €` : "< 1 €");
        set("day-txt", perDay === null ? "para hoy" : "al día");
        set("days", perDay === null ? "Hoy" : `${days} ${days === 1 ? "día" : "días"}`);
        set("days-txt", perDay === null ? "acaba el mes" : "hasta fin de mes");
        top.querySelector("[data-warn]").hidden = !cat.cutCents;
        set("warn-txt", none ? "Otras se han pasado: mejor no gastes más aquí" : `Otras se han pasado: aquí, hasta ${eurosInt(room)} €`);
      }

      const byCard = new Map(cat.byCard.map((x) => [x.cardId, x.spentCents]));
      const cardsWith = data.cards.filter((k) => byCard.get(k.id));
      top.querySelector("[data-bycard-wrap]").hidden = cardsWith.length === 0;
      top.querySelector("[data-bycard]").replaceChildren(
        ...cardsWith.map((k) => {
          const chip = html(`
            <a data-press style="display:flex;align-items:center;gap:8px;height:44px;box-sizing:border-box;padding:0 14px 0 10px;border:1.5px solid var(--line);border-radius:99px;background:var(--surface);font-size:15px;font-weight:700">
              <span data-dot aria-hidden="true" style="width:16px;height:16px;border-radius:50%;box-sizing:border-box;border:1.5px solid var(--line)"></span>
              <span data-txt></span>
            </a>
          `);
          chip.href = "#/ver-tarjeta?id=" + k.id;
          chip.querySelector("[data-dot]").style.background = k.color;
          chip.querySelector("[data-txt]").textContent = `${k.name} · ${eurosInt(byCard.get(k.id))} €`;
          return chip;
        })
      );

      const groups = mine.length
        ? movementGroups(mine, { cats: data.categories, cards: data.cards, mode: "card" })
        : emptyNote("Todavía no hay pagos en esta categoría este mes.");
      const head = movementsHead(`#/historial?categoria=${id}`);
      body.replaceChildren(top, head, groups);
      if (mine.length) fitMovements(el, groups, head.querySelector("[data-all]"));
    })
    .catch((err) => (el.querySelector(".error").textContent = err.message));

  load();
  onReturn(el, load);
  return el;
}
