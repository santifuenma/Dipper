// Pantalla "Bienvenida": prepara el primer mes de las cuentas nuevas con sus números reales, en nueve pantallas. Todo se guarda al
// tocar Continuar y el servidor recuerda en cuál vas (se retoma aunque cierres la app o vayas a Conectar Apple Pay y vuelvas).
// Quien la repite desde Ajustes ve lo que ya tiene: solo se guarda lo que cambie.
import { api } from "../api.js";
import { go, session } from "../app.js";
import { askAmount, budgetRow, categorySheet, categoryTiles, countTo, dayChip, dayText, dots, fitBudget, openSheet, paydayChip, switchRow } from "../components.js";
import { busy, html, ICON, iconSize } from "../dom.js";
import { eurosInt, leftShown, monthKey } from "../format.js";
import { categoryIcon } from "../icons.js";
import { enableFaceId, faceIdEnabledHere, faceIdError, passkeySupported } from "../passkey.js";
import { disablePush, enablePush, pushEnabledHere, pushSupported } from "../push.js";

const DONE = 8; // al llegar a "Listo" ya está terminada
const TOTAL = DONE + 1; // pantallas

// Categorías que se ofrecen además de las de partida. El id es provisional: hasta que se elige una no se crea.
const IDEAS = [
  ["cas", "Casa", "#FFD84D"], ["sal", "Salud", "#FF8CA1"], ["coc", "Coche", "#85C5FF"], ["gim", "Deporte", "#6ADBA3"], ["via", "Viajes", "#9CA6FF"],
  ["reg", "Regalos", "#FFB05C"], ["mas", "Mascotas", "#D2B49E"], ["edu", "Estudios", "#FFF27A"], ["bel", "Belleza", "#E8A8F7"], ["fie", "Fiesta", "#C79AFF"],
].map(([icon, name, color]) => ({ id: icon, icon, name, color }));
const CASA = IDEAS[0];
const SUBS = { id: "sus", icon: "sus", name: "Suscripciones", color: "#98EBC6" };

// Gastos fijos que casi todo el mundo tiene. Sin importe: lo pone cada uno.
const COMMON = [["Alquiler", CASA], ["Luz", CASA], ["Internet y móvil", CASA], ["Netflix", SUBS]];

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Guarda en qué paso vas, en el servidor y en la sesión (así lo sabe el resto de la app).
function saveStep(step) {
  const u = session.user;
  if (u) session.user = { ...u, onboarding: { ...(u.onboarding || {}), step } };
  return api("/onboarding", { step }).catch(() => {});
}

const standalone = () => window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;

const circle = (icon, color) => `<span class="ic-circle" aria-hidden="true" style="background:${color}">${icon}</span>`;

// Caja con icono, título y una línea debajo; `end` va a la derecha.
function infoBox(icon, color, title, text, end = null) {
  const b = html(`<div class="card-box caja">${circle(icon, color)}<span><b></b><small></small></span></div>`);
  b.querySelector("b").textContent = title;
  b.querySelector("small").textContent = text;
  if (end) b.append(end);
  return b;
}

// Recuadro de categoría, como los del Inicio. put(cents): cambia lo que queda, contando; level(0-100): sube el líquido.
function tile(c, cents, tag = "div") {
  const t = html(`
    <${tag} class="recuadro">
      <span class="fill"></span>
      <span class="ic-circle tile-ic" style="background:var(--circulo)">${categoryIcon(c.icon, 17)}</span>
      <span data-txt><b></b><span><strong></strong> <small></small></span></span>
    </${tag}>
  `);
  t.style.setProperty("--color", c.color);
  t.querySelector("b").textContent = c.name;
  const draw = (v) => {
    t.querySelector("strong").textContent = eurosInt(Math.abs(v)) + " €";
    t.querySelector("small").textContent = v < 0 ? "de más" : Math.abs(v) === 100 ? "restante" : "restantes";
  };
  let now = cents;
  t.put = (v) => {
    countTo(t, now, v, draw);
    now = v;
  };
  t.level = (pct) => (t.querySelector(".fill").style.height = `max(5px, ${Math.min(100, Math.max(0, pct))}%)`);
  draw(cents);
  t.level(0);
  return t;
}

export function renderOnboarding() {
  const first = (session.user.name || "").trim().split(/\s+/)[0];
  let step = Math.min(Math.max(session.user.onboarding ? session.user.onboarding.step : 0, 0), DONE);
  // plain: aún no ha guardado ningún presupuesto. fixed: gastos fijos de la lista (on: lo paga; id: ya creado; mine: creado aquí).
  const data = { income: 150000, savings: 0, payday: null, plain: false, cats: [], bud: new Map(), fixed: [], loaded: null };

  const el = html(`
    <div class="screen bienvenida">
      <div class="topbar">
        <button type="button" data-prev class="icon-btn" aria-label="Paso anterior">${ICON.back}</button>
        <div data-progress style="display:flex;gap:4px;width:158px" role="img"></div>
        <button type="button" data-skip style="font-size:15px;font-weight:700;padding:10px 0;text-decoration:underline;min-width:44px;text-align:right;cursor:pointer;background:none;border:0;color:inherit">Saltar</button>
      </div>
      <div data-page>
        <div data-dots hidden>${dots(28, { ring: "var(--bg)" })}</div>
        <div style="flex:none;margin-top:8px">
          <h1 data-title></h1>
          <div data-sub style="margin-top:6px;font-size:15px;font-weight:500;line-height:1.3;color:var(--muted)"></div>
        </div>
        <div data-body></div>
      </div>
      <div class="error" role="alert"></div>
      <div style="flex:none;margin-top:10px">
        <button type="button" data-main class="btn btn-lima"></button>
        <button type="button" data-alt class="link-u" style="display:block;margin:8px auto 0;font-size:15px" hidden></button>
      </div>
    </div>
  `);
  const q = (s) => el.querySelector(s);
  const error = q(".error");
  const main = q("[data-main]");
  const alt = q("[data-alt]");
  const body = q("[data-body]");
  let token = 0; // si cambias de paso mientras algo carga, lo que llegue tarde se ignora
  let onSkip = null; // Saltar deja como estaba lo que se haya tocado sin guardar
  let timers = [];

  // ── Datos ──────────────────────────────────────────────────────────────────

  const load = () =>
    (data.loaded ||= Promise.all([api("/month"), api("/fixed")]).then(([m, f]) => {
      Object.assign(data, { income: m.incomeCents, savings: m.savingsCents || 0, payday: m.payday, plain: !m.budgeted });
      data.cats = m.categories.map(({ id, icon, name, color }) => ({ id, icon, name, color }));
      data.used = new Set(m.categories.filter((c) => c.charges > 0).map((c) => c.id));
      data.bud = new Map(m.categories.map((c) => [c.id, c.budgetCents]));
      data.fixed = f.items.map((x) => ({ ...x, on: true }));
      for (const [name, cat] of COMMON) if (!data.fixed.some((x) => same(x.name, name))) data.fixed.push({ name, cat, amountCents: 0, day: 1, on: false });
    }).catch((err) => {
      data.loaded = null; // al volver a entrar en el paso se intenta otra vez
      throw err;
    }));

  const target = () => data.income - Math.min(data.savings, data.income);
  const assigned = () => data.cats.reduce((a, c) => a + data.bud.get(c.id), 0);
  // La categoría de un gasto fijo: la suya, la que ya tenga ese icono o la que habrá que crear.
  const catOf = (x) => data.cats.find((c) => c.id === x.categoryId) || (x.cat && data.cats.find((c) => c.id === x.cat.id || c.icon === x.cat.icon)) || x.cat || { icon: "fac", color: "#E9E4DA", name: "" };

  async function addCategory({ icon, name, color }) {
    const { category } = await api("/categories", { icon, name, color });
    data.cats.push(category);
    data.bud.set(category.id, 0);
    return category;
  }

  const save = () =>
    api("/budget", {
      monthlyBudgetCents: data.income,
      incomeCents: data.income,
      savingsCents: Math.min(data.savings, data.income),
      payday: data.payday,
      categories: data.cats.map((c) => ({ id: c.id, budgetCents: data.bud.get(c.id) })),
    }).then(() => (data.plain = false));
  const refit = async () => (data.bud = await fitBudget(data.cats, data.bud, target(), true));

  // ── Marco ──────────────────────────────────────────────────────────────────

  function frame(title, sub, { mainLabel = "Continuar", onMain = next, altLabel, onAlt = next, skip = true, prev = true } = {}) {
    q("[data-title]").textContent = title;
    q("[data-sub]").textContent = sub;
    q("[data-dots]").hidden = step > 0;
    error.textContent = "";
    onSkip = null;
    main.textContent = mainLabel;
    // El botón es el mismo en todos los pasos: se libera aquí (un "ocupado" del paso anterior le quita los toques).
    busy(main, false);
    main.disabled = false;
    main.onclick = onMain;
    alt.hidden = !altLabel;
    alt.textContent = altLabel || "";
    alt.onclick = onAlt;
    q("[data-skip]").style.visibility = skip ? "visible" : "hidden";
    q("[data-prev]").style.visibility = prev && step > 0 ? "visible" : "hidden";
    q("[data-progress]").setAttribute("aria-label", `Paso ${step + 1} de ${TOTAL}`);
    q("[data-progress]").replaceChildren(
      ...Array.from({ length: TOTAL }, (_, i) => {
        const s = document.createElement("span");
        s.style.cssText = `flex:1;height:8px;border-radius:4px;background:${i <= step ? "var(--ink)" : "var(--track)"}`;
        return s;
      })
    );
    body.className = "";
    body.replaceChildren();
  }

  const next = () => goTo(step + 1);
  async function goTo(n) {
    if (n > DONE) return go("/");
    busy(main, true);
    step = n;
    await saveStep(step);
    draw();
  }

  // Hace algo que puede fallar y, si sale bien, pasa al siguiente.
  const then = (work) => async () => {
    busy(main, true);
    error.textContent = "";
    try {
      await work();
      await next();
    } catch (err) {
      error.textContent = err.message;
      busy(main, false);
    }
  };

  // Los pasos con datos se pintan cuando ya se sabe lo que hay.
  function withData(paint) {
    const my = token;
    main.disabled = true;
    load()
      .then(() => {
        if (my !== token) return;
        main.disabled = false;
        paint();
      })
      .catch((err) => my === token && (error.textContent = err.message));
  }

  const listBox = () => html(`<div class="noscroll lista-pasos"></div>`);
  const hint = (text) => {
    const p = html(`<p class="pie"></p>`);
    p.textContent = text;
    return p;
  };
  const addButton = (text, onClick) => {
    const b = html(`<button type="button" data-press class="anadir">${iconSize(ICON.plus, 20)}<span></span></button>`);
    b.querySelector("span").textContent = text;
    b.addEventListener("click", onClick);
    return b;
  };

  // ── Pasos ──────────────────────────────────────────────────────────────────

  function hola() {
    frame(first ? `Hola, ${first}` : "Hola", "Dipper te dice cuánto dinero te queda este mes.", { mainLabel: "Empezar", skip: false });
    load().catch(() => {});
    const c = { icon: "sup", name: "Súper", color: "#CDF56B" };
    const demo = html(`<div class="demo" aria-hidden="true"></div>`);
    const pay = infoBox(categoryIcon("sup", 20), c.color, "Mercadona", "Pagado con Apple Pay", html(`<strong>24 €</strong>`));
    const box = tile(c, 38000);
    box.level(18);
    demo.append(pay, box);
    body.append(demo, hint("Pagas y ves al momento lo que te queda. Vamos a preparar tu mes."));
    pay.style.opacity = "0";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return (pay.style.opacity = "1");
    // Un pago cae en su categoría: el líquido sube y baja lo que queda. Se repite mientras se mira.
    let left = 380;
    const turn = () => {
      if (!pay.isConnected && el.isConnected) return;
      const fall = box.offsetTop + 40;
      pay.animate(
        [{ opacity: 0, transform: "translateY(-30px)" }, { opacity: 1, transform: "none", offset: 0.18 }, { opacity: 1, transform: "none", offset: 0.6 }, { opacity: 0, transform: `translateY(${fall}px) scale(.7)` }],
        { duration: 2100, easing: "cubic-bezier(.4,.1,.3,1)" }
      );
      timers.push(setTimeout(() => {
        left = left < 290 ? 380 : left - 24;
        box.put(left * 100);
        box.level(18 + ((380 - left) / 24) * 14);
      }, 1800));
      timers.push(setTimeout(turn, 3300));
    };
    timers.push(setTimeout(turn, 600));
  }

  function dinero() {
    const was = {};
    frame("¿Cuánto dinero tienes para el mes?", "Tu sueldo, tu paga o lo que quieras gastar.", {
      onMain: then(async () => {
        if (!data.plain && data.income === was.income && data.payday === was.payday) return;
        if (data.plain || data.income !== was.income) await refit();
        await save();
      }),
    });
    withData(() => {
      Object.assign(was, { income: data.income, savings: data.savings, payday: data.payday });
      onSkip = () => Object.assign(data, was);
      const box = html(`
        <div class="centro">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <button type="button" data-down class="round-btn grande" aria-label="Bajar 50 euros">${iconSize(ICON.minus, 22)}</button>
            <button type="button" data-amount class="monto" aria-label="Escribir el importe"><span class="toca"></span><small>€</small></button>
            <button type="button" data-up class="round-btn grande" aria-label="Subir 50 euros">${iconSize(ICON.plus, 22)}</button>
          </div>
        </div>
      `);
      const b = (s) => box.querySelector(s);
      const put = (cents) => {
        data.income = Math.max(0, cents);
        b(".toca").textContent = eurosInt(data.income);
        b(".monto").classList.toggle("larga", data.income >= 1000000);
        main.disabled = !data.income;
      };
      b("[data-down]").addEventListener("click", () => put(data.income - 5000));
      b("[data-up]").addEventListener("click", () => put(data.income + 5000));
      b("[data-amount]").addEventListener("click", () => askAmount("Dinero para el mes", null, put, data.income, { label: "cada mes" }));
      put(data.income);
      const day = html(`<div style="display:flex;justify-content:center"></div>`);
      day.append(paydayChip(data.payday, (d) => (data.payday = d)));
      box.append(hint("Toca la cifra para escribir la tuya."), day);
      body.append(box);
    });
  }

  function ahorro() {
    let was = 0;
    frame("¿Quieres ahorrar algo?", "Lo apartas al cobrar y repartes el resto.", {
      onMain: then(async () => {
        if (!data.plain && data.savings === was) return;
        await refit();
        await save();
      }),
    });
    withData(() => {
      was = data.savings;
      onSkip = () => (data.savings = was);
      const box = html(`
        <div class="centro">
          <div class="linea" aria-hidden="true"><i style="background:#98EBC6"></i><i style="background:#CDB6FF"></i></div>
          <div style="display:flex;justify-content:space-between">
            <button type="button" data-s class="mitad" aria-label="Escribir el ahorro"><small>Ahorro</small><span><b class="toca"></b> €</span></button>
            <div class="mitad" style="text-align:right"><small>Para gastar</small><span><b data-g></b> €</span></div>
          </div>
          <div data-chips style="display:flex;flex-wrap:wrap;gap:8px"></div>
        </div>
      `);
      const b = (s) => box.querySelector(s);
      const part = (n) => Math.round((data.income * n) / 10000) * 100; // en euros enteros
      const options = [[0, "Nada"], [5, "5 %"], [10, "10 %"], [20, "20 %"]];
      const put = (cents) => {
        data.savings = Math.min(cents, data.income);
        paint();
      };
      const ask = () => askAmount("Tu ahorro", null, put, data.savings, { label: "cada mes" });
      const paint = () => {
        b(".toca").textContent = eurosInt(data.savings);
        b("[data-g]").textContent = eurosInt(target());
        const pct = data.income ? (data.savings / data.income) * 100 : 0;
        b(".linea i").style.width = pct + "%";
        b(".linea i + i").style.width = 100 - pct + "%";
        const on = options.findIndex(([n]) => part(n) === data.savings);
        b("[data-chips]").replaceChildren(
          ...[...options.map(([n, text]) => [text, () => put(part(n))]), ["Otra cantidad", ask]].map(([text, run], i) => {
            const c = html(`<button type="button" class="chip"></button>`);
            c.textContent = text;
            const mine = i === (on < 0 ? options.length : on);
            c.setAttribute("aria-pressed", mine ? "true" : "false");
            if (mine) c.style.background = "#98EBC6";
            c.addEventListener("click", run);
            return c;
          })
        );
      };
      b("[data-s]").addEventListener("click", ask);
      paint();
      body.append(box);
    });
  }

  function fijos() {
    frame("¿Qué pagas todos los meses?", "Dipper los apunta por ti el día que se pagan.", { onMain: then(saveFixed) });
    withData(() => {
      const list = listBox();
      const ask = (x) =>
        askAmount(x.name, catOf(x), (cents) => {
          if (!cents) return;
          Object.assign(x, { amountCents: cents, on: true, edited: true, day: x.picked || x.day });
          paint();
        }, x.amountCents, {
          label: "cada mes",
          extra: dayChip(x.day, (d) => (x.picked = d)),
          remove: x.on ? { label: "Quitar este gasto", run: () => off(x) } : null,
        });
      const off = (x) => {
        x.on = false;
        paint();
      };
      const row = (x) => {
        const c = catOf(x);
        const r = html(`
          <div class="card-box fila-dinero">
            ${circle(categoryIcon(c.icon, 20), c.color)}
            <button type="button" data-name><b></b><small></small></button>
            <button type="button" data-amount class="toca"></button>
            <button type="button" data-mark class="marca"></button>
          </div>
        `);
        const b = (s) => r.querySelector(s);
        b("b").textContent = x.name;
        b("small").textContent = x.on ? dayText(x.day) : "";
        b("[data-amount]").hidden = !x.on;
        b("[data-amount]").textContent = eurosInt(x.amountCents) + " €";
        b("[data-amount]").setAttribute("aria-label", "Cambiar " + x.name);
        b("[data-mark]").setAttribute("aria-label", (x.on ? "Quitar " : "Poner ") + x.name);
        b("[data-mark]").classList.toggle("on", x.on);
        b("[data-mark]").innerHTML = x.on ? iconSize(ICON.check, 16) : "";
        b("[data-name]").addEventListener("click", () => ask(x));
        b("[data-amount]").addEventListener("click", () => ask(x));
        b("[data-mark]").addEventListener("click", () => (x.on ? off(x) : ask(x)));
        return r;
      };
      const paint = () =>
        list.replaceChildren(
          ...data.fixed.map(row),
          addButton("Otro gasto fijo", () =>
            newFixedSheet((x) => {
              data.fixed.push(x);
              ask(x);
              paint();
            })
          ),
          hint("Toca los que pagues y pon cuánto. Si no tienes ninguno, sigue.")
        );
      paint();
      body.append(list);
    });
  }

  // Nombre y categoría de un gasto fijo que no está en la lista; el importe y el día se piden después.
  function newFixedSheet(done) {
    const { sheet, close } = openSheet("Otro gasto fijo");
    const form = html(`
      <form novalidate style="margin-top:14px">
        <input type="text" maxlength="40" autocomplete="off" aria-label="Nombre" placeholder="Por ejemplo, el gimnasio" class="input">
        <span class="label" style="margin-top:14px">¿En qué categoría va?</span>
        <div class="tejas noscroll" style="max-height:min(38dvh, 262px);margin-top:4px"></div>
        <button type="submit" class="btn btn-lima" style="margin-top:12px" disabled>Continuar</button>
      </form>
    `);
    const input = form.querySelector("input");
    const button = form.querySelector(".btn");
    const options = data.cats.some((c) => c.icon === "cas") ? [...data.cats] : [CASA, ...data.cats];
    let picked = null;
    const ready = () => (button.disabled = !picked || !input.value.trim());
    const paint = () => {
      const box = form.querySelector(".tejas");
      const top = box.scrollTop;
      box.replaceChildren(
        ...categoryTiles(options, picked && picked.id, monthKey(Date.now()), (id) => {
          picked = options.find((c) => c.id === id);
          // Recién creada con "Nueva".
          if (typeof id === "number" && !data.cats.includes(picked)) {
            data.cats.push(picked);
            data.bud.set(id, 0);
          }
          ready();
          paint();
        })
      );
      box.scrollTop = top;
    };
    paint();
    input.addEventListener("input", ready);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (button.disabled) return;
      close();
      done({ name: input.value.trim(), cat: picked, categoryId: typeof picked.id === "number" ? picked.id : undefined, amountCents: 0, day: 1, on: false });
    });
    sheet.append(form);
  }

  // Crea, cambia o quita lo que se haya tocado. Cada paso deja su marca: si falla a medias, al reintentar sigue por donde iba.
  async function saveFixed() {
    let changed = false;
    for (const x of data.fixed) {
      if (!x.on && x.id) {
        await api(`/fixed/${x.id}/delete`, { undo: x.mine === true });
        x.id = null;
        changed = true;
      } else if (x.on && (!x.id || x.edited)) {
        let cat = catOf(x);
        if (typeof cat.id !== "number") {
          cat = await addCategory(cat);
          // La de casa, la primera: suele ser la más grande.
          if (cat.icon === "cas") {
            data.cats = [cat, ...data.cats.filter((c) => c !== cat)];
            await api("/categories/order", { ids: data.cats.map((c) => c.id) }).catch(() => {});
          }
        }
        x.categoryId = cat.id;
        if (x.id) await api("/fixed/" + x.id, { amountCents: x.amountCents, day: x.day, categoryId: cat.id, cardId: x.cardId, merchant: x.noMerchant ? "" : x.name, concept: x.concept, thisMonth: x.mine === true });
        else {
          x.key ||= crypto.randomUUID();
          const { id } = await api("/fixed", { name: x.name, amountCents: x.amountCents, day: x.day, categoryId: cat.id, clientKey: x.key });
          Object.assign(x, { id, mine: true, key: null });
        }
        x.edited = false;
        changed = true;
      }
    }
    if (changed) data.refit = true;
    if (!data.refit) return;
    await refit();
    await save();
    data.refit = false;
  }

  function mes() {
    let was = null;
    let dirty = data.plain;
    frame("Así queda tu mes", "Ya lo hemos repartido. Toca una categoría para cambiarla o quitarla.", { onMain: then(async () => dirty && save()) });
    withData(async () => {
      // Quien se saltó los pasos anteriores empieza también con todo repartido.
      if (data.plain) {
        const my = token;
        dirty = true;
        await refit().catch(() => {});
        if (my !== token) return;
      }
      was = new Map(data.bud);
      onSkip = () => (data.bud = new Map([...data.bud.keys()].map((id) => [id, was.get(id) || 0])));
      const head = html(`<div class="cuadre"><span></span><button type="button" class="papel"></button></div>`);
      head.querySelector("span").textContent = `Para gastar ${eurosInt(target())} €`;
      const pill = head.querySelector("button");
      const check = () => {
        const free = target() - assigned();
        pill.textContent = !free ? "Todo repartido" : free > 0 ? `Quedan ${eurosInt(free)} € · Repartir` : `Te pasas ${eurosInt(-free)} € · Ajustar`;
        pill.style.background = free < 0 ? "#FFC2A1" : "#98EBC6";
        pill.disabled = !free;
      };
      const list = listBox();
      let rows = [];
      const fail = (err) => (error.textContent = err.message);
      const removeOf = (c) => async () => {
        try {
          await api(`/categories/${c.id}/delete`, {});
          data.cats = data.cats.filter((x) => x !== c);
          data.bud.delete(c.id);
          paint();
        } catch (err) {
          fail(err);
        }
      };
      // Con gastos fijos o pagos dentro no se quita desde aquí: se quedarían sin categoría.
      const sheetOf = (c) => () => {
        const inside = data.fixed.filter((x) => x.on && x.id && x.categoryId === c.id).map((x) => x.name);
        return {
          text: inside.length ? `Aquí van tus gastos fijos: ${inside.join(", ")}.` : "",
          remove: inside.length || data.used.has(c.id) || data.cats.length < 2 ? null : { label: "Quitar esta categoría", run: removeOf(c) },
        };
      };
      const paint = () => {
        rows = data.cats.map((c) =>
          budgetRow(c, {
            get: () => data.bud.get(c.id),
            set: (v) => {
              data.bud.set(c.id, v);
              dirty = true;
            },
            onChange: check,
            sheet: sheetOf(c),
          })
        );
        list.replaceChildren(...rows, addButton("Añadir categoría", add));
        check();
      };
      const add = () => {
        const ideas = IDEAS.filter((i) => !data.cats.some((c) => c.icon === i.icon || same(c.name, i.name)));
        categorySheet("Nueva categoría", ideas, null, monthKey(Date.now()), async (id) => {
          try {
            const idea = ideas.find((c) => c.id === id);
            if (typeof id === "number") {
              data.cats.push(idea);
              data.bud.set(id, 0);
            } else await addCategory(idea);
            paint();
            list.scrollTop = list.scrollHeight;
            rows[rows.length - 1].edit();
          } catch (err) {
            fail(err);
          }
        });
      };
      pill.addEventListener("click", async () => {
        busy(pill, true);
        try {
          await refit();
          dirty = true;
          rows.forEach((r) => r.draw());
          check();
        } catch (err) {
          fail(err);
        }
        busy(pill, false);
      });
      paint();
      body.append(head, list);
    });
  }

  // Un pago de mentira para aprender el gesto: no se guarda.
  function prueba() {
    frame("Prueba tu primer pago", "Has pagado 12 €. ¿En qué lo has gastado?");
    withData(() => {
      main.disabled = true;
      const pay = infoBox(ICON.applePay, "#FFC93C", "Bar Manolo", "Toca una categoría", html(`<strong>12 €</strong>`));
      const grid = html(`<div class="rejilla noscroll"></div>`);
      const foot = hint("Es solo una prueba: no se guarda.");
      const cats = data.cats.filter((c) => c.icon !== "cas");
      const tiles = (cats.length ? cats : data.cats).map((c) => {
        const cents = data.bud.get(c.id);
        const t = tile(c, cents, "button");
        t.type = "button";
        t.setAttribute("aria-pressed", "false");
        t.addEventListener("click", () => {
          for (const x of tiles) x.pick(x === t);
          pay.querySelector("small").textContent = c.name;
          foot.textContent = "¡Eso es! La próxima vez que pagues en Bar Manolo, Dipper ya sabrá dónde va.";
          main.disabled = false;
        });
        t.pick = (on) => {
          if ((t.getAttribute("aria-pressed") === "true") === on) return;
          t.setAttribute("aria-pressed", on ? "true" : "false");
          t.put(on ? cents - 1200 : cents);
          t.level(on ? Math.max(30, cents ? (1200 / cents) * 100 : 100) : 0);
        };
        return t;
      });
      grid.append(...tiles);
      foot.style.minHeight = "38px";
      body.append(pay, grid, foot);
    });
  }

  function applepay() {
    const open = () => go("/conectar-apple-pay");
    frame("Que los pagos lleguen solos", "Conecta Apple Pay y no tendrás que apuntarlos.", { mainLabel: "Conectar Apple Pay", onMain: open, altLabel: "Lo haré luego", skip: false });
    const box = html(`<div class="centro" style="gap:10px"></div>`);
    const other = infoBox(ICON.plus, "#CDF56B", "Lo demás, con el +", "Efectivo, Bizum o compras por internet.");
    other.classList.add("punteada");
    box.append(
      infoBox(ICON.applePay, "#A9D8FF", "Pagas con el iPhone", "En cualquier tienda, como siempre."),
      infoBox(categoryIcon("sup", 20), "#FFA8D2", "Aparece en Dipper", "Con el sitio, el importe y la tarjeta."),
      other
    );
    const foot = hint("Se hace una sola vez, con la app Atajos del iPhone. Es la parte más larga: déjala para luego si tienes prisa.");
    body.append(box, foot);
    // Al volver de conectarlo, lo que toca es seguir.
    const my = token;
    api("/applepay/status")
      .then((c) => {
        if (my !== token || c.state === "none") return;
        foot.textContent = c.state === "ok" ? "Ya está conectado." : "Ya casi está. Puedes terminarlo cuando quieras desde Ajustes.";
        main.textContent = "Continuar";
        main.onclick = next;
        alt.textContent = "Ver cómo se conecta";
        alt.onclick = open;
      })
      .catch(() => {});
  }

  // Interruptor en una caja. turn(v) lo cambia de verdad: si falla, vuelve a como estaba y dice por qué.
  function switchBox(icon, color, title, text, on, turn, reason = (err) => err.message) {
    const sw = switchRow("", on, async (v) => {
      error.textContent = "";
      busy(sw, true);
      try {
        await turn(v);
      } catch (err) {
        sw.set(!v);
        error.textContent = reason(err);
      }
      busy(sw, false);
    });
    sw.setAttribute("aria-label", title);
    return infoBox(icon, color, title, text, sw);
  }

  async function avisos() {
    const my = token;
    frame("Dos cosas más", "Actívalas si quieres. Puedes cambiarlas en Ajustes.");
    main.disabled = true;
    const box = html(`<div class="centro" style="gap:10px"></div>`);
    body.append(box);
    const configured = await api("/push/key").then(() => true, () => false);
    const pushOn = configured && (await pushEnabledHere());
    if (my !== token) return;
    main.disabled = false;
    if (!standalone()) {
      const home = infoBox(ICON.home, "#FFC93C", "Dipper en tu pantalla de inicio", "En Safari, toca Compartir y «Añadir a pantalla de inicio». Ábrela desde ahí para activar los avisos.");
      home.classList.add("punteada");
      box.append(home);
    } else if (configured && pushSupported()) {
      box.append(switchBox(ICON.bell, "#FFC93C", "Avisos", "De cada pago nuevo y un resumen los lunes.", pushOn, (v) => (v ? enablePush() : disablePush())));
    }
    if (passkeySupported()) {
      const face = switchBox(ICON.faceId, "#CDB6FF", "Face ID", "Para entrar sin escribir la contraseña.", faceIdEnabledHere(), async () => {
        await enableFaceId();
        lock();
      }, faceIdError);
      // Una vez puesto se quita en Ajustes, no aquí.
      const lock = () => (face.querySelector("[role=switch]").disabled = true);
      if (faceIdEnabledHere()) lock();
      box.append(face);
    }
    if (box.children.length < 2) q("[data-title]").textContent = "Una cosa más";
    if (!box.children.length) next();
  }

  function listo() {
    frame(first ? `Listo, ${first}` : "Listo", "Este es tu mes. Se irá llenando según gastes.", { mainLabel: "Ir al inicio", skip: false, prev: false });
    const my = token;
    api("/month")
      .then((m) => {
        if (my !== token) return;
        // La cifra es la misma que se verá en Inicio: el ahorro cuenta hasta que se diga que está apartado.
        if (m.savingsCents > 0 && !m.savingsDone) q("[data-sub]").textContent = `Este es tu mes. Incluye los ${eurosInt(m.savingsCents)} € de tu ahorro hasta que los apartes.`;
        const total = html(`<div class="monto" style="display:flex;align-items:baseline;gap:8px"><span></span><small style="font-size:16px"></small></div>`);
        const grid = html(`<div class="rejilla noscroll"></div>`);
        total.querySelector("small").textContent = m.leftCents < 0 ? "de más" : "te quedan";
        countTo(total, 0, Math.abs(m.leftCents), (v) => (total.querySelector("span").textContent = eurosInt(v) + " €"));
        grid.append(
          ...m.categories.map((c) => {
            const t = tile(c, leftShown(c.budgetCents, c.spentCents));
            t.level(c.budgetCents > 0 ? (c.spentCents / c.budgetCents) * 100 : 0);
            return t;
          })
        );
        body.append(total, grid);
      })
      .catch(() => {});
  }

  const VIEWS = [hola, dinero, ahorro, fijos, mes, prueba, applepay, avisos, listo];
  function draw() {
    token++;
    timers.forEach(clearTimeout);
    timers = [];
    VIEWS[step]();
    const page = q("[data-page]");
    page.classList.remove("entra");
    void page.offsetWidth; // para que la entrada se repita en cada paso
    page.classList.add("entra");
  }

  q("[data-skip]").addEventListener("click", () => {
    if (onSkip) onSkip();
    next();
  });
  q("[data-prev]").addEventListener("click", () => step > 0 && goTo(step - 1));

  draw();
  return el;
}
