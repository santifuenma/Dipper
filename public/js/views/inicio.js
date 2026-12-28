// Pantalla "Inicio" (Inicio.dc.html).
import { closeSheet, dots, guidedTour, makeReorderable, monthNav, planSheet, tabBar } from "../components.js";
import { api, keepWarm, onReturn, prefetch, swr } from "../api.js";
import { inOnboarding, session } from "../app.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { compareText, eurosInt, leftShown, monthLabel, shiftMonth } from "../format.js";
import { cardBorder, cardFg, categoryIcon } from "../icons.js";
import { setBadge } from "../push.js";
import { enableFaceId, faceIdEnabledHere, faceIdError, passkeySupported } from "../passkey.js";

// Mes que se está viendo; se conserva al ir y volver de otras pantallas.
export const view = { month: null, current: null };

const ASK_KEY = "dipper_faceid_ask";
const PLAN_KEY = "dipper_recorte"; // recorte ya explicado: mes y categorías pasadas

export function renderInicio() {
  const el = html(`
    <div class="screen seccion">
      <div class="topbar">
        <a href="#/ajustes" data-press aria-label="Ajustes" class="round-btn dash">${ICON.gear}</a>
      </div>

      <div style="position:relative;flex:none">
      <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:20px;font-size:15px;font-weight:600;color:var(--muted)">
        <span data-spent-label></span>
        <a href="#/comparar" data-press class="hit" style="display:flex;align-items:center;gap:2px;font-size:13px;white-space:nowrap"><span data-compare></span>${iconSize(ICON.chevron, 14)}</a>
      </div>
      <a href="#/historial" data-press aria-label="Ver los pagos del mes" style="display:flex;flex-direction:column">
        <div style="display:flex;align-items:baseline;gap:6px;margin-top:2px">
          <span data-total style="font-size:min(92px,10.8dvh);font-weight:800;line-height:.9;letter-spacing:-3.5px">0</span>
          <span style="font-size:38px;font-weight:700">€</span>
        </div>
        <div data-sub style="font-size:17px;font-weight:700;margin-top:4px;min-height:22px"></div>
        <div data-segs style="flex:none;display:flex;gap:3px;height:14px;margin-top:10px"></div>
      </a>
      <button type="button" data-plan data-press hidden class="papel" style="position:absolute;right:0;bottom:24px;height:44px;border:0;padding:0;background:transparent;color:var(--ink);display:flex;align-items:center;cursor:pointer">
        <span class="pill" style="display:flex;align-items:center;gap:6px;background:#FFC2A1;padding:6px 8px 6px 10px">${iconSize(ICON.alert, 16)}<span data-plan-text></span>${iconSize(ICON.chevron, 14)}</span>
      </button>
      </div>

      <div data-cards class="noscroll" style="flex:none;margin:var(--inicio-hueco) -20px 0;padding:10px 20px 6px;overflow-x:hidden;overscroll-behavior-x:contain;scroll-padding-left:20px">
        <div data-track class="abanico" style="position:relative"></div>
      </div>

      <a href="#/por-revisar" data-revisar data-press hidden style="flex:none;margin-top:6px;height:clamp(40px,6.05dvh,48px);box-sizing:border-box;border:1.5px dashed var(--line-dash);border-radius:20px;display:flex;align-items:center;gap:10px;padding:0 12px 0 14px">
        <span aria-hidden="true" style="display:flex;flex:none">${ICON.alert}</span>
        <span data-pending style="flex:1;min-width:0;font-size:15px;font-weight:800"></span>
        <span data-pending-sub style="flex:none;font-size:14px;font-weight:700;color:var(--muted)"></span>
        <span aria-hidden="true" style="display:flex;flex:none;color:var(--muted)">${iconSize(ICON.chevron, 16)}</span>
      </a>
      <div data-reminder hidden style="flex:none;margin-top:6px;height:46px;box-sizing:border-box;border:1.5px dashed var(--line-dash);border-radius:20px;display:flex;align-items:center">
        <a data-reminder-link data-press style="flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:10px;padding:0 6px 0 14px">
          <span aria-hidden="true" style="display:flex;flex:none">${ICON.info}</span>
          <span data-reminder-text style="flex:1;min-width:0;font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
        </a>
        <button type="button" data-reminder-off class="round-btn sm" aria-label="Quitar este recordatorio" style="margin-right:6px">${ICON.close}</button>
      </div>

      <div data-tiles style="margin-top:calc(4px + var(--inicio-hueco));display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;flex:1 1 0;min-height:0"></div>

      <div class="error" role="alert" style="text-align:center"></div>
    </div>
  `);

  const q = (s) => el.querySelector(s);
  let data = null;
  let loadId = 0;
  const month = monthNav((step) => {
    view.month = shiftMonth(view.month || data.current, step);
    load();
  });
  q(".topbar").prepend(month);
  el.append(tabBar("/", () => {
    if (!view.current || view.month === view.current) return;
    view.month = view.current; // tocar Inicio estando en Inicio: al mes en marcha
    load();
  }));

  function segs(spent, budget) {
    const lit = budget > 0 ? Math.min(20, Math.round((spent / budget) * 20)) : 0;
    return Array.from({ length: 20 }, (_, i) => {
      const s = document.createElement("span");
      s.style.cssText = "flex:1;border-radius:4px;background:" + (i < lit ? "var(--ink)" : "var(--track)");
      return s;
    });
  }

  // Tarjetas en abanico: plegadas, la de más gasto del mes va a la izquierda y encima y las
  // demás asoman por su derecha, repartidas hasta el borde. Al tocarlas se despliegan en fila; tocar fuera las pliega.
  const CARD_W = 204;
  const CARD_GAP = 12;
  // Plegadas, lo que asoma cada tarjeta de detrás: el hueco a la derecha repartido entre ellas.
  const peek = (n) => (n > 1 ? Math.max(26, (Math.min(window.innerWidth, 480) - 40 - CARD_W) / (n - 1)) : 0);
  let expanded = false;
  let cardEls = [];

  function layoutCards(animate) {
    const n = cardEls.length;
    const open = expanded || n <= 1;
    const wrap = q("[data-cards]");
    const track = q("[data-track]");
    const PEEK = peek(n);
    track.style.width = (open ? n * CARD_W + (n - 1) * CARD_GAP : CARD_W + (n - 1) * PEEK) + "px";
    wrap.style.overflowX = open ? "auto" : "hidden";
    wrap.style.scrollSnapType = open ? "x mandatory" : "none";
    cardEls.forEach((a, i) => {
      a.style.transition = animate
        ? `translate .6s cubic-bezier(.3,1.25,.5,1) ${(open ? i : n - 1 - i) * 35}ms`
        : "none";
      a.style.translate = (open ? i * (CARD_W + CARD_GAP) : i * PEEK) + "px 0"; // translate y no left: lo mueve la GPU
      a.style.boxShadow = open || i === n - 1 ? "none" : "6px 0 12px var(--track)";
      // Plegadas, solo la de encima enseña lo gastado (de las demás asomaría un trozo de la pastilla).
      const pill = a.querySelector("[data-spent]");
      pill.style.transition = "opacity .3s";
      pill.style.opacity = open || i === 0 ? "1" : "0";
      // Los textos de una tarjeta de detrás se corren hasta la parte que asoma; si no caben, no se ven a medias.
      const behind = !open && i > 0;
      const fitsText = PEEK >= 120;
      a.querySelectorAll("[data-name], [data-low]").forEach((t) => {
        t.style.transition = animate ? "translate .6s cubic-bezier(.3,1.25,.5,1), opacity .3s" : "none";
        t.style.translate = behind && fitsText ? `${CARD_W - PEEK}px 0` : "none";
        t.style.opacity = behind && !fitsText ? "0" : "1";
      });
      a.querySelector("[data-name]").style.maxWidth = behind && fitsText ? PEEK - (a.dataset.nologo ? 28 : 64) + "px" : "";
    });
  }

  function setExpanded(v) {
    if (expanded === v) return;
    expanded = v;
    if (v) setTilesOpen(false);
    if (!v) q("[data-cards]").scrollTo({ left: 0, behavior: "smooth" });
    layoutCards(true);
  }

  function drawCards() {
    const sorted = [...data.cards].sort((a, b) => b.spentCents - a.spentCents || a.id - b.id);
    // Lo pagado sin tarjeta (efectivo, Bizum, recibos) cierra el abanico: así las tarjetas suman el total del mes.
    if (sorted.length && data.noCardCents) sorted.push({ id: 0, name: "Sin tarjeta", color: "#FFFFFF", spentCents: data.noCardCents });
    cardEls = sorted.map((c, i) => {
      const a = html(`
        <a data-card style="position:absolute;top:0;left:0;width:${CARD_W}px;height:100%;scroll-snap-align:start;box-sizing:border-box;padding:14px;border:1.5px solid var(--line);border-radius:20px;display:flex;flex-direction:column;justify-content:space-between">
          <span style="display:flex;justify-content:space-between;align-items:center">
            <span data-name style="font-size:17px;font-weight:800;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
            <span aria-hidden="true" style="display:flex;flex:none">
              <span style="width:18px;height:18px;box-sizing:border-box;border-radius:50%;border:2px solid currentColor"></span>
              <span style="width:18px;height:18px;margin-left:-8px;border-radius:50%;background:currentColor"></span>
            </span>
          </span>
          <span style="display:flex;justify-content:space-between;align-items:flex-end">
            <span data-low>
              <span aria-hidden="true" class="tarjeta-chip" style="width:26px;height:19px;box-sizing:border-box;border-radius:5px;border:2px solid currentColor;margin-bottom:7px"></span>
              <span data-last style="font-size:14px;font-weight:600;letter-spacing:1.5px"></span>
            </span>
            <span data-spent style="flex:none;white-space:nowrap;font-size:15px;font-weight:800;padding:4px 10px;border-radius:99px;background:#FFFFFF;color:#1B1B1F"></span>
          </span>
        </a>
      `);
      a.href = c.id ? `#/ver-tarjeta?id=${c.id}` : "#/historial?tarjeta=0";
      a.addEventListener("pointerdown", () => prefetch(`/month?month=${view.month || ""}&tarjeta=${c.id}`), { passive: true });
      a.style.zIndex = String(sorted.length - i);
      a.style.background = c.color;
      a.style.color = cardFg(c.color);
      a.style.borderColor = cardBorder(c.color);
      a.querySelector("[data-name]").textContent = c.name;
      a.querySelector("[data-last]").textContent = c.id ? "···· " + c.last4 : "Efectivo y otros";
      if (!c.id) a.querySelector("[data-last]").style.cssText = "display:block;font-size:14px;font-weight:600;line-height:1.2;text-wrap:balance";
      if (!c.id) a.dataset.nologo = "1";
      if (!c.id) a.querySelectorAll("[aria-hidden]").forEach((d) => (d.style.visibility = "hidden"));
      a.querySelector("[data-spent]").textContent = eurosInt(c.spentCents) + " €";
      a.addEventListener("click", (e) => {
        // Plegadas, el primer toque solo las despliega.
        if (!expanded && sorted.length > 1) {
          e.preventDefault();
          setExpanded(true);
        }
      });
      return a;
    });
    if (!cardEls.length) {
      // Sin tarjetas: un hueco para añadir la primera (el resto se añade desde Ajustes).
      const add = html(`
        <a href="#/tarjeta" data-press style="position:absolute;top:0;left:0;width:${CARD_W}px;height:100%;box-sizing:border-box;border:1.5px dashed var(--line-dash);border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:700">
          ${iconSize(ICON.plus, 24)}
          Añadir tu primera tarjeta
        </a>
      `);
      q("[data-track]").replaceChildren(add);
      q("[data-track]").style.width = CARD_W + "px";
      return;
    }
    q("[data-track]").replaceChildren(...cardEls);
    layoutCards(false);
  }

  // Tocar fuera de las tarjetas (o en el hueco entre ellas) las vuelve a plegar.
  el.addEventListener("click", (e) => {
    if (expanded && !e.target.closest("[data-card]")) setExpanded(false);
    if (tilesOpen && !e.target.closest("[data-tiles] a")) setTilesOpen(false);
  });

  // Con más de 6 categorías los recuadros no se encogen: mantienen el alto que tienen con 6, se solapan (cada fila asoma por debajo
  // de la anterior, dejando ver el nombre y el importe) y, como las tarjetas, al tocarlos se abren en una rejilla con scroll.
  let tilesOpen = false;
  const TILE_GAP = 8;
  const TILE_VISIBLE = 52; // lo que asoma de cada fila solapada: el nombre y el importe

  function setTilesOpen(v) {
    if (tilesOpen === v) return;
    tilesOpen = v;
    if (v) setExpanded(false);
    layoutTiles(true);
  }

  function layoutTiles(animate, done, tries = 0) {
    const tiles = q("[data-tiles]");
    const n = data.categories.length;
    const stack = n > 6;
    tiles.dataset.locked = stack && !tilesOpen ? "1" : ""; // apiladas y cerradas, mantener pulsado no reordena
    if (!stack) {
      tilesOpen = false;
      tiles.style.overflowY = "";
      tiles.style.alignContent = "";
      tiles.style.gridTemplateRows = `repeat(${Math.max(3, Math.ceil(n / 2))},minmax(84px,1fr))`;
      if (done) done();
      return;
    }
    const H = tiles.clientHeight;
    if (!H) {
      // Hace falta el tamaño real del hueco, así que espera a que esté en pantalla.
      if (tries < 40) setTimeout(() => layoutTiles(animate, done, tries + 1), 25);
      return;
    }
    const rows = Math.ceil(n / 2);
    const T = Math.max(84, Math.floor((H - 2 * TILE_GAP) / 3)); // el alto de cada recuadro con 6 categorías
    const step = Math.max(TILE_VISIBLE, rows > 1 ? (H - T) / (rows - 1) : T + TILE_GAP); // distancia entre filas al estar solapadas
    // Cada recuadro se coloca de verdad donde se ve (filas más juntas), sin desplazarlo: el iPhone no pinta el texto de lo que
    // cree fuera del hueco, y la última fila salía vacía. El desplazamiento solo se usa para animar el cambio.
    const before = animate ? [...tiles.children].map((a) => a.getBoundingClientRect().top) : null;
    tiles.style.gridTemplateRows = tilesOpen ? `repeat(${rows},${T}px)` : `repeat(${rows - 1},${step - TILE_GAP}px) ${T}px`;
    tiles.style.alignContent = "start";
    tiles.classList.add("noscroll");
    tiles.style.overscrollBehavior = "contain";
    tiles.style.overflowY = tilesOpen ? "auto" : "hidden";
    if (!tilesOpen) tiles.scrollTop = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    [...tiles.children].forEach((a, i) => {
      const r = a.style.gridRow ? Number(a.style.gridRow) - 1 : 0;
      a.style.height = T + "px";
      a.style.alignSelf = "start";
      a.classList.toggle("tapada", !tilesOpen && r > 0);
      a.style.zIndex = String(1000 - r); // la fila de arriba queda por encima de la siguiente
      a.style.boxShadow = tilesOpen || r === rows - 1 ? "none" : "0 8px 14px rgba(27,27,31,.12)";
      if (a.sliding) a.sliding.cancel();
      const dy = before ? before[i] - a.getBoundingClientRect().top : 0;
      if (!dy || still) return;
      a.sliding = a.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], {
        duration: 600,
        delay: (tilesOpen ? r : rows - 1 - r) * 35,
        easing: "cubic-bezier(.3,1.25,.5,1)",
        fill: "backwards",
      });
    });
    if (done) done();
  }

  function drawTiles() {
    const tiles = q("[data-tiles]");
    tiles.style.gridTemplateRows = `repeat(${Math.max(3, Math.ceil(data.categories.length / 2))},minmax(84px,1fr))`;
    tiles.replaceChildren(
      ...data.categories.map((t) => {
        const spent = t.spentCents;
        const limit = t.limitCents ?? t.budgetCents; // lo guardado por una versión anterior no lo trae
        const over = t.budgetCents > 0 && spent > t.budgetCents;
        const a = html(`
          <a data-press class="papel" style="display:block;position:relative;overflow:hidden;min-height:0;box-sizing:border-box;border:1.5px solid var(--line-soft);border-radius:20px;background:var(--tile)">
            <div data-fill class="fill"></div>
            <div style="position:relative;z-index:2;height:100%;box-sizing:border-box;padding:8px 10px;display:flex;flex-direction:column;justify-content:space-between">
              <div data-top style="display:flex;justify-content:space-between;align-items:flex-start">
                <span data-ic class="ic-circle tile-ic" style="width:min(32px,3.5dvh);height:min(32px,3.5dvh)"></span>
                <span data-over hidden style="flex:none;font-size:12px;font-weight:800;padding:3px 8px;border-radius:99px;background:var(--ink);color:#FFC2A1"></span>
              </div>
              <div data-bottom>
                <div data-name style="font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
                <div style="display:flex;align-items:baseline;gap:5px">
                  <span data-amount style="font-size:25px;font-weight:800;letter-spacing:-.6px;line-height:1.1"></span>
                  <span data-of style="font-size:13px;font-weight:600"></span>
                  <span data-mini class="tile-mini" hidden></span>
                </div>
              </div>
            </div>
          </a>
        `);
        a.href = `#/ver-categoria?id=${t.id}`;
        a.addEventListener("pointerdown", () => prefetch(`/month?month=${view.month || ""}&categoria=${t.id}`), { passive: true });
        a.dataset.id = t.id;
        a.addEventListener("click", (e) => {
          // Apiladas, el primer toque solo las abre.
          if (data.categories.length > 6 && !tilesOpen) {
            e.preventDefault();
            setTilesOpen(true);
          }
        });
        if (over) a.classList.add("wob");
        const fill = a.querySelector("[data-fill]");
        fill.style.color = t.color;
        a.dataset.pct = String(limit > 0 ? Math.min(100, (spent / limit) * 100) : t.cutCents ? 100 : 0);
        fill.style.height = a.dataset.pct + "%";
        // El icono va en un círculo de su color: así la categoría tiene color aunque esté vacía.
        const ic = a.querySelector("[data-ic]");
        ic.style.background = t.color;
        ic.innerHTML = categoryIcon(t.icon, 17);
        a.querySelector("[data-name]").textContent = t.name;
        a.querySelector("[data-amount]").textContent = eurosInt(spent) + " €";
        a.querySelector("[data-of]").textContent = t.budgetCents > 0 ? "de " + eurosInt(limit) : "";
        if (over) {
          const pill = a.querySelector("[data-over]");
          pill.hidden = false;
          pill.textContent = "+" + eurosInt(-leftShown(t.budgetCents, spent)) + " €";
          a.classList.add("pasada");
          const mini = a.querySelector("[data-mini]");
          mini.hidden = false;
          mini.textContent = pill.textContent;
        } else if (t.cutCents) {
          // Recortada para cubrir lo que se ha pasado otra.
          const pill = a.querySelector("[data-over]");
          pill.hidden = false;
          pill.style.cssText += ";padding:1.5px 8px;border:1.5px dashed var(--line-dash);background:var(--surface);color:var(--ink)";
          pill.textContent = leftShown(limit, spent) > 0 ? `recorta ${eurosInt(t.cutCents)} €` : "sin margen";
          pill.setAttribute("aria-label", `Recortada ${eurosInt(t.cutCents)} € este mes`);
        } else if (t.state === "near") {
          const pill = a.querySelector("[data-over]");
          pill.hidden = false;
          pill.style.cssText += ";background:var(--surface);color:var(--ink)";
          pill.textContent = "quedan " + eurosInt(leftShown(t.budgetCents, spent)) + " €";
        }
        return a;
      })
    );
    tiles.resetOrder();
    layoutTiles(false, () => placeEmptyWave(tiles));
  }

  // El líquido marca exactamente lo gastado. Sin gasto, la ola queda en la franja de debajo del
  // importe para que se vea.
  // Hace falta el tamaño real del recuadro, así que espera a que esté en pantalla.
  function placeEmptyWave(tiles, tries = 0) {
    const first = tiles.firstElementChild;
    if (!first || !first.isConnected || !first.clientHeight) {
      if (tries < 40) setTimeout(() => placeEmptyWave(tiles, tries + 1), 25);
      return;
    }
    for (const a of tiles.children) {
      if (Number(a.dataset.pct) > 0) continue;
      const fill = a.querySelector("[data-fill]");
      const box = a.getBoundingClientRect();
      const text = a.querySelector("[data-bottom]").getBoundingClientRect();
      const under = box.bottom - text.bottom - 10; // la ola (10 px) cabe bajo el importe
      fill.style.height = Math.max(0, under) + "px";
      fill.style.bottom = Math.min(0, under) + "px";
    }
  }


  // Mantener pulsada una categoría y arrastrarla cambia el orden en toda la app.
  makeReorderable(q("[data-tiles]"), {
    onOrder: (els) => {
      const ids = els.map((a) => Number(a.dataset.id));
      data.categories.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
      api("/categories/order", { ids }).catch((err) => (q(".error").textContent = err.message));
    },
  });

  function draw() {
    const m = view.month || (data && data.current);
    if (!m) return;
    q("[data-spent-label]").textContent = "gastado en " + monthLabel(m);
    // Se puede avanzar hasta el último mes con pagos (los hay de meses futuros).
    month.draw(m, data && data.latest);
    if (!data) return;

    // Las cifras vienen calculadas del servidor; aquí solo se ponen en pantalla.
    q("[data-total]").textContent = eurosInt(data.totalCents);
    const left = leftShown(data.monthlyBudgetCents, data.totalCents);
    q("[data-sub]").textContent = left >= 0 ? `quedan ${eurosInt(left)} € de aire` : `te pasaste ${eurosInt(-left)} €`;
    q("[data-segs]").replaceChildren(...segs(data.totalCents, data.monthlyBudgetCents));
    if (!view.month || view.month === data.current) setBadge(data.pendingCount);
    // Solo si hay algo que hacer; entonces va antes que el recordatorio de configuración.
    q("[data-revisar]").hidden = !data.pendingCount;
    q("[data-pending]").textContent = `${data.pendingCount} ${data.pendingCount === 1 ? "pago" : "pagos"} por revisar`;
    q("[data-pending-sub]").textContent = data.pendingCents ? `${eurosInt(data.pendingCents)} €` : "";
    showReminder();
    q("[data-compare]").textContent = compareText(data, true) || "comparar meses";
    const plan = data.plan && (data.plan.cutCents || data.plan.uncoveredCents) ? data.plan : null;
    q("[data-plan]").hidden = !plan;
    if (plan) {
      q("[data-plan-text]").textContent = plan.uncoveredCents ? "sin margen" : `recorta ${eurosInt(plan.cutCents)} €`;
      announcePlan(plan);
    }
    drawCards();
    drawTiles();
  }
  q("[data-plan]").addEventListener("click", () => planSheet(data));

  // La explicación sale sola la primera vez que una categoría se pasa en el mes; después, tocando la etiqueta.
  function announcePlan(plan) {
    const key = [data.month, ...plan.over.map((o) => o.categoryId).sort((a, b) => a - b)].join(":");
    const tour = session.user && session.user.onboarding && session.user.onboarding.tour;
    if (tour || inOnboarding() || document.querySelector(".sheet-bg")) return;
    try {
      const seen = (localStorage.getItem(PLAN_KEY) || "").split(":");
      if (seen[0] === data.month && plan.over.every((o) => seen.includes(String(o.categoryId)))) return;
      localStorage.setItem(PLAN_KEY, key);
    } catch {
      return;
    }
    setTimeout(() => el.isConnected && data.plan && planSheet(data), 700);
  }

  // El mes actual siempre se pide como "/month" (así coincide con lo guardado del arranque anterior).
  const monthPath = () => (!view.month || view.month === view.current ? "/month" : "/month?month=" + view.month);

  async function load() {
    const id = ++loadId;
    const path = monthPath();
    keepWarm(path);
    try {
      // Primero lo último que se sabe y, al llegar, lo actualizado.
      await swr(path, (res) => {
        if (id !== loadId) return;
        data = res;
        view.current = res.current;
        if (!view.month) view.month = res.month;
        draw();
      });
    } catch (err) {
      q(".error").textContent = err.message;
    }
  }

  // Cuentas nuevas: la primera vez, guía de 3 globos; después, un recordatorio suave de lo que falta por configurar.
  const REMINDERS = {
    tarjeta: ["Falta añadir tu tarjeta", "#/tarjeta"],
    applepay: ["Falta conectar Apple Pay", "#/conectar-apple-pay"],
    avisos: ["Falta activar los avisos", "#/ajustes"],
    faceid: ["Falta activar Face ID", "#/ajustes"],
  };
  const setOnboarding = (patch) => {
    if (session.user) session.user = { ...session.user, onboarding: { ...session.user.onboarding, ...patch } };
  };

  // Lo que ocupa la franja de debajo de las tarjetas. Que hayan dejado de llegar pagos va antes que lo que falta por configurar.
  let stopped = null;
  async function checkApplePay() {
    try {
      const c = await api("/applepay/status");
      if (c.state !== "quiet" || localStorage.dipper_parado === String(c.lastPaymentAt) || !el.isConnected) return false;
      stopped = String(c.lastPaymentAt);
      q("[data-reminder-text]").textContent = `Hace ${c.quietDays} días que no llega ningún pago`;
      q("[data-reminder-link]").href = "#/conectar-apple-pay";
      reminding = true;
      showReminder();
      return true;
    } catch {
      return false;
    }
  }

  let reminding = false;
  function showReminder() {
    q("[data-reminder]").hidden = !reminding || !!(data && data.pendingCount);
  }

  async function reminder() {
    try {
      const { checklist } = await api("/onboarding");
      const todo = checklist.find((c) => !c.done);
      if (!todo) {
        setOnboarding({ reminder: false });
        return api("/onboarding", { reminderOff: true });
      }
      if (!el.isConnected) return;
      const [text, href] = REMINDERS[todo.id];
      q("[data-reminder-text]").textContent = text;
      q("[data-reminder-link]").href = href;
      reminding = true;
      showReminder();
    } catch {}
  }
  q("[data-reminder-off]").addEventListener("click", () => {
    reminding = false;
    showReminder();
    if (stopped) return void (localStorage.dipper_parado = stopped); // de este parón no se vuelve a hablar
    setOnboarding({ reminder: false });
    api("/onboarding", { reminderOff: true }).catch(() => {});
  });

  function guide() {
    const ob = session.user && session.user.onboarding;
    if (!ob || inOnboarding()) return;
    if (!ob.tour) return void checkApplePay().then((shown) => !shown && ob.reminder && reminder());
    // Hace falta el tamaño real de los recuadros: se espera a que el Inicio esté colocado.
    setTimeout(() => {
      if (!el.isConnected) return;
      guidedTour(
        [
          { target: () => q("[data-tiles]"), title: "Tus categorías", text: "Cada recuadro se llena según lo que gastas. Tócalo para ver sus pagos; mantenlo pulsado y arrástralo para ordenarlas." },
          { target: () => q(".tabs [href='#/historial']"), title: "Todos tus pagos", text: "Aquí están todos. Si alguno de Apple Pay llega sin categoría, te lo diremos en Inicio para que la elijas." },
          { target: () => q("[href='#/nuevo-gasto']"), title: "Añade a mano", text: "Efectivo, Bizum o recibos: toca el + y apúntalos, con concepto y fecha si quieres." },
        ],
        () => {
          setOnboarding({ tour: false });
          api("/onboarding", { tourSeen: true }).catch(() => {});
          if (ob.reminder) reminder();
        }
      );
    }, 900);
  }

  draw();
  load().then(guide);
  onReturn(el, () => {
    // Si se estaba viendo el mes actual, se sigue en el actual aunque haya cambiado de mes entretanto.
    if (view.month === view.current) view.month = null;
    load();
  });
  maybeAskFaceId(el);
  return el;
}

// "¿Entrar con Face ID la próxima vez?": una sola vez, tras entrar con contraseña.
function maybeAskFaceId(screen) {
  if (!session.justLoggedIn) return;
  session.justLoggedIn = false;
  let asked = false;
  try {
    asked = localStorage.getItem(ASK_KEY) === "no";
  } catch {}
  if (asked || !passkeySupported() || faceIdEnabledHere()) return;

  const bg = html(`
    <div class="sheet-bg">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="faceid-title">
        <span aria-hidden="true" style="display:flex;padding-left:8px;margin-bottom:14px">
          ${dots(26)}
        </span>
        <div id="faceid-title" style="font-size:28px;font-weight:800;letter-spacing:-.8px;line-height:1.05">¿Entrar con Face ID la próxima vez?</div>
        <div style="margin-top:8px;font-size:16px;font-weight:500;line-height:1.35;color:var(--muted)">Así no tendrás que escribir la contraseña.</div>
        <div class="error" role="alert" style="margin-top:10px"></div>
        <button type="button" data-yes class="btn btn-lima" style="margin-top:18px">Activar</button>
        <button type="button" data-no class="btn btn-white" style="margin-top:10px">Ahora no</button>
      </div>
    </div>
  `);
  const close = () => closeSheet(bg);
  bg.querySelector("[data-no]").addEventListener("click", () => {
    try {
      localStorage.setItem(ASK_KEY, "no");
    } catch {}
    close();
  });
  const yes = bg.querySelector("[data-yes]");
  yes.addEventListener("click", async () => {
    busy(yes, true);
    try {
      await enableFaceId();
      close();
    } catch (err) {
      bg.querySelector(".error").textContent = faceIdError(err);
      busy(yes, false);
    }
  });
  // Se coloca sobre el contenedor fijo (no dentro de la pantalla, que puede tener scroll).
  setTimeout(() => {
    if (screen.isConnected) document.getElementById("app").append(bg);
  }, 700);
}
