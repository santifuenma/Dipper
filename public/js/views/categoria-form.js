// Pantalla "Editar categoría" (nueva, mismo estilo que Nueva tarjeta). Sin ?id= crea una categoría.
import { api } from "../api.js";
import { back } from "../nav.js";
import { busy, html, ICON } from "../dom.js";
import { CATEGORY_COLORS, CATEGORY_ICONS, PASTEL_COLORS, PASTEL_COLUMNS, categoryIcon } from "../icons.js";

export function renderCategoriaForm(params) {
  const id = Number(params.get("id")) || null;
  const st = { name: "", icon: CATEGORY_ICONS[0], color: CATEGORY_COLORS[0], charges: 0, confirmDelete: false, moreIcons: false, moreColors: false, anim: null };

  const el = html(`
    <div class="screen">
      <div class="topbar">
        <a href="#/" data-back class="icon-btn" aria-label="Volver">${ICON.back}</a>
        <span class="title">${id ? "Editar categoría" : "Nueva categoría"}</span>
        ${id ? `<button type="button" data-delete class="round-btn dash" aria-label="Borrar categoría">${ICON.trash}</button>` : `<span style="width:44px"></span>`}
      </div>

      <div style="flex:1;min-height:0;padding:8px 0 4px;display:flex;flex-direction:column">
        <div class="papel" style="flex:none;position:relative;overflow:hidden;width:100%;height:min(164px,16dvh);box-sizing:border-box;border:1.5px solid var(--line);border-radius:28px;background:var(--tile)">
          <div data-fill class="fill" style="height:62%"></div>
          <div style="position:relative;z-index:2;height:100%;box-sizing:border-box;padding:14px 18px;display:flex;flex-direction:column;justify-content:space-between">
            <span data-picon></span>
            <span data-pname style="font-size:30px;font-weight:800;letter-spacing:-1px;line-height:1.05"></span>
          </div>
        </div>

        <!-- Con tantos iconos y colores el formulario no cabe: la vista previa queda fija y esto se desplaza (el margen deja ver los anillos) -->
        <div data-scroll style="flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -8px;padding:0 8px 8px">
        <div data-delete-hint class="hint-danger" style="margin-top:10px"></div>
        <form novalidate style="margin-top:12px;display:flex;flex-direction:column;gap:12px">
          <label style="display:block">
            <span class="label" style="margin-bottom:6px">Nombre</span>
            <input name="name" type="text" maxlength="24" placeholder="Súper" class="input">
          </label>
          <div>
            <div class="label" style="margin-bottom:8px">Icono</div>
            <div data-icons style="display:flex;gap:10px;flex-wrap:wrap;padding:4px"></div>
          </div>
          <div>
            <div class="label" style="margin-bottom:8px">Color</div>
            <div data-swatches style="display:flex;gap:10px;flex-wrap:wrap;padding:4px"></div>
          </div>
          <div class="error" role="alert"></div>
        </form>
        </div>
      </div>

      <button type="button" data-save class="btn btn-lima" style="flex:none;margin-top:10px" disabled>Guardar categoría</button>
    </div>
  `);

  const form = el.querySelector("form");
  const fill = el.querySelector("[data-fill]");
  const picon = el.querySelector("[data-picon]");
  const pname = el.querySelector("[data-pname]");
  const icons = el.querySelector("[data-icons]");
  const swatches = el.querySelector("[data-swatches]");
  const save = el.querySelector("[data-save]");
  const del = el.querySelector("[data-delete]");
  const delHint = el.querySelector("[data-delete-hint]");
  const error = el.querySelector(".error");

  const ring = (on) => (on ? "0 0 0 3px var(--bg),0 0 0 5px var(--ink)" : "none");

  // De serie se ven los 6 iconos y los 6 colores de siempre; el resto está tras un botón. Si el elegido es de los extras, se ve igualmente.
  const BASE_ICONS = CATEGORY_ICONS.slice(0, 6);
  const BASE_COLORS = CATEGORY_COLORS.slice(0, 6);
  const visibleIcons = () => (st.moreIcons ? CATEGORY_ICONS : [...BASE_ICONS, ...(BASE_ICONS.includes(st.icon) ? [] : [st.icon])]);
  const knownColor = (c) => BASE_COLORS.includes(c) || PASTEL_COLORS.includes(c);
  // Un color que ya tenga la categoría y no esté en la gama (de versiones anteriores) se sigue viendo.
  const visibleColors = () => [...BASE_COLORS, ...(st.moreColors ? (knownColor(st.color) ? [] : [st.color]) : BASE_COLORS.includes(st.color) ? [] : [st.color])];
  function moreToggle(kind) {
    const open = kind === "icons" ? st.moreIcons : st.moreColors;
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-expanded", open ? "true" : "false");
    b.textContent = open ? "Menos" : kind === "icons" ? "Más iconos" : "Más colores";
    b.style.cssText = "height:44px;padding:0 16px;border-radius:99px;border:1.5px dashed var(--line-dash);background:transparent;color:var(--ink);font:700 14px/1 inherit;font-family:inherit;cursor:pointer";
    b.addEventListener("click", () => {
      if (kind === "icons") st.moreIcons = !st.moreIcons;
      else st.moreColors = !st.moreColors;
      st.anim = open ? null : kind;
      draw();
    });
    return b;
  }

  // La gama grande: 9 matices (columnas) × 5 niveles (filas), todos pasteles que cuadran con los de partida.
  function paletteGrid() {
    const g = document.createElement("div");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", "Más colores");
    g.style.cssText = `flex:0 0 100%;display:grid;grid-template-columns:repeat(${PASTEL_COLUMNS},minmax(0,1fr));gap:6px;margin-top:2px`;
    PASTEL_COLORS.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      const on = c === st.color;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", "Color " + c);
      b.style.cssText = `aspect-ratio:1;padding:0;border-radius:50%;border:1.5px solid var(--line);cursor:pointer;background:${c};transition:transform .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;transform:${on ? "scale(1.15)" : "none"};box-shadow:${on ? "0 0 0 2px var(--bg),0 0 0 4px var(--ink)" : "none"}`;
      if (st.anim === "colors") {
        b.classList.add("pop");
        b.style.animationDelay = i * 12 + "ms";
      }
      b.addEventListener("click", () => {
        st.color = c;
        draw();
      });
      g.append(b);
    });
    return g;
  }

  function draw() {
    fill.style.color = st.color;
    picon.innerHTML = categoryIcon(st.icon, 34, 2);
    pname.textContent = st.name.trim() || "Nombre";
    pname.style.opacity = st.name.trim() ? "1" : ".45";

    icons.replaceChildren(
      ...visibleIcons().map((ic, i) => {
        const b = document.createElement("button");
        b.type = "button";
        const on = ic === st.icon;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.setAttribute("aria-label", "Icono " + ic);
        b.style.cssText = `width:44px;height:44px;border-radius:50%;border:1.5px solid var(--line);color:var(--ink);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;background:${on ? st.color : "var(--surface)"};transform:${on ? "scale(1.1)" : "none"};box-shadow:${ring(on)}`;
        b.classList.toggle("papel", on);
        b.innerHTML = categoryIcon(ic, 20);
        if (st.anim === "icons" && !BASE_ICONS.includes(ic)) {
          b.classList.add("pop");
          b.style.animationDelay = (i - BASE_ICONS.length) * 25 + "ms";
        }
        b.addEventListener("click", () => {
          st.icon = ic;
          draw();
        });
        return b;
      }),
      moreToggle("icons")
    );

    swatches.replaceChildren(
      ...visibleColors().map((c) => {
        const b = document.createElement("button");
        b.type = "button";
        const on = c === st.color;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.setAttribute("aria-label", "Color " + c);
        b.style.cssText = `width:44px;height:44px;border-radius:50%;border:1.5px solid var(--line);cursor:pointer;transition:transform .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;background:${c};transform:${on ? "scale(1.1)" : "none"};box-shadow:${ring(on)}`;
        b.addEventListener("click", () => {
          st.color = c;
          draw();
        });
        return b;
      }),
      moreToggle("colors"),
      ...(st.moreColors ? [paletteGrid()] : [])
    );
    st.anim = null;

    save.disabled = !st.name.trim();
    if (del) {
      del.classList.toggle("danger", st.confirmDelete);
      const pagos =
        st.charges === 0 ? "" : st.charges === 1 ? " Su pago volverá a Por revisar." : ` Sus ${st.charges} pagos volverán a Por revisar.`;
      delHint.textContent = st.confirmDelete ? "Toca otra vez la papelera para borrarla." + pagos : "";
    }
  }

  form.addEventListener("input", () => {
    error.textContent = "";
    st.name = form.name.value;
    draw();
  });

  save.addEventListener("click", async () => {
    if (save.disabled) return;
    busy(save, true);
    try {
      await api(id ? `/categories/${id}` : "/categories", { name: st.name, icon: st.icon, color: st.color });
      back("/categorias");
    } catch (err) {
      error.textContent = err.message;
    } finally {
      busy(save, false);
    }
  });

  if (del) {
    del.addEventListener("click", async () => {
      if (!st.confirmDelete) {
        st.confirmDelete = true;
        draw();
        return;
      }
      busy(del, true);
      try {
        await api(`/categories/${id}/delete`, {});
        back("/categorias");
      } catch (err) {
        error.textContent = err.message;
        busy(del, false);
      }
    });
  }

  draw();
  if (id) {
    api("/categories")
      .then(({ categories }) => {
        const c = categories.find((x) => x.id === id);
        if (!c) {
          error.textContent = "Esa categoría ya no existe.";
          return;
        }
        Object.assign(st, { name: c.name, icon: c.icon, color: c.color, charges: c.charges });
        st.moreIcons = !BASE_ICONS.includes(c.icon);
        st.moreColors = !BASE_COLORS.includes(c.color);
        form.name.value = c.name;
        draw();
      })
      .catch((err) => (error.textContent = err.message));
  }

  return el;
}
