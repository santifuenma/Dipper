// Aspecto de la app en este dispositivo: "claro" (de partida), "oscuro" o "auto" (el del iPhone).
// Script normal en <head>, no módulo: se aplica antes de pintar y no hay destello del otro modo.
(() => {
  const KEY = "dipper_aspecto";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const get = () => {
    try {
      const v = localStorage.getItem(KEY);
      return v === "oscuro" || v === "auto" ? v : "claro";
    } catch {
      return "claro";
    }
  };
  let current = get();
  const apply = () => {
    const dark = current === "oscuro" || (current === "auto" && system.matches);
    document.documentElement.toggleAttribute("data-oscuro", dark);
    document.querySelector('meta[name="theme-color"]').content = dark ? "#17161C" : "#F1EDF9";
  };
  window.aspecto = {
    get: () => current,
    set(v) {
      current = v;
      try {
        localStorage.setItem(KEY, v);
      } catch {}
      apply();
    },
  };
  system.addEventListener("change", apply);
  apply();
})();
