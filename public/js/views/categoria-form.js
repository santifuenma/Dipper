// Pantalla "Editar categoría" (nueva, mismo estilo que Nueva tarjeta). Sin ?id= crea una categoría.
import { api } from "../api.js";
import { back } from "../nav.js";
import { busy, html, ICON } from "../dom.js";
import { CATEGORY_COLORS, CATEGORY_ICONS, categoryIcon, pastelize } from "../icons.js";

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
        <div style="flex:none;position:relative;overflow:hidden;width:100%;height:min(164px,16dvh);box-sizing:border-box;border:1.5px solid rgba(27,27,31,.22);border-radius:28px;background:#fff">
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

  const ring = (on) => (on ? "0 0 0 3px #F1EDF9,0 0 0 5px #1B1B1F" : "none");

  // De serie se ven los 6 iconos y los 6 colores de siempre; el resto está tras un botón. Si el elegido es de los extras, se ve igualmente.
  const BASE_ICONS = CATEGORY_ICONS.slice(0, 6);
  const BASE_COLORS = CATEGORY_COLORS.slice(0, 6);
  const visibleIcons = () => (st.moreIcons ? CATEGORY_ICONS : [...BASE_ICONS, ...(BASE_ICONS.includes(st.icon) ? [] : [st.icon])]);
  const visibleColors = () => (st.moreColors ? CATEGORY_COLORS : [...BASE_COLORS, ...(BASE_COLORS.includes(st.color) ? [] : [st.color])]);
  function moreToggle(kind) {
    const open = kind === "icons" ? st.moreIcons : st.moreColors;
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-expanded", open ? "true" : "false");
    b.textContent = open ? "Menos" : kind === "icons" ? "Más iconos" : "Más colores";
    b.style.cssText = "height:44px;padding:0 16px;border-radius:99px;border:1.5px dashed rgba(27,27,31,.4);background:transparent;color:#1B1B1F;font:700 14px/1 inherit;font-family:inherit;cursor:pointer";
    b.addEventListener("click", () => {
      if (kind === "icons") st.moreIcons = !st.moreIcons;
      else st.moreColors = !st.moreColors;
      st.anim = open ? null : kind;
      draw();
    });
    return b;
  }

  const RAINBOW = "conic-gradient(#FF8A8A,#FFE08A,#B7E4A0,#8FD9E8,#B7B3FF,#E7B8FF,#FF8A8A)";
  const custom = document.createElement("label");
  custom.setAttribute("aria-label", "Color personalizado");
  custom.title = "Otro color";
  custom.classList.add("pop"); // entra con rebote cada vez que se abre "Más colores"
  const picker = document.createElement("input");
  picker.type = "color";
  picker.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0";
  custom.append(picker);
  // El color elegido se aclara si es muy oscuro para que el icono y el texto (tinta) se lean, como los demás pasteles.
  picker.addEventListener("input", () => {
    st.color = pastelize(picker.value);
    draw();
  });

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
        b.style.cssText = `width:44px;height:44px;border-radius:50%;border:1.5px solid rgba(27,27,31,.22);color:#1B1B1F;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;background:${on ? st.color : "#fff"};transform:${on ? "scale(1.1)" : "none"};box-shadow:${ring(on)}`;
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
      ...visibleColors().map((c, i) => {
        const b = document.createElement("button");
        b.type = "button";
        const on = c === st.color;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.setAttribute("aria-label", "Color " + c);
        if (st.anim === "colors" && !BASE_COLORS.includes(c)) {
          b.classList.add("pop");
          b.style.animationDelay = (i - BASE_COLORS.length) * 25 + "ms";
        }
        b.style.cssText = `width:44px;height:44px;border-radius:50%;border:1.5px solid rgba(27,27,31,.22);cursor:pointer;transition:transform .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;background:${c};transform:${on ? "scale(1.1)" : "none"};box-shadow:${ring(on)}`;
        b.addEventListener("click", () => {
          st.color = c;
          draw();
        });
        return b;
      })
    );

    const isCustom = !CATEGORY_COLORS.includes(st.color);
    custom.style.cssText = `position:relative;overflow:hidden;width:44px;height:44px;border-radius:50%;border:1.5px solid rgba(27,27,31,.22);cursor:pointer;box-sizing:border-box;transition:transform .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;background:${isCustom ? st.color : RAINBOW};transform:${isCustom ? "scale(1.1)" : "none"};box-shadow:${ring(isCustom)}`;
    custom.setAttribute("aria-pressed", isCustom ? "true" : "false");
    if (isCustom) picker.value = st.color.toLowerCase();
    if (st.moreColors) swatches.append(custom);
    swatches.append(moreToggle("colors"));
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
