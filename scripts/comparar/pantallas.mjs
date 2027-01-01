// Pantallas que se comparan. `pwa`: ruta de la web y, si hace falta, lo que se toca al llegar. `ios`: con qué se lanza la app.
export const SCREENS = [
  { id: "inicio", title: "Inicio", account: "llena", pwa: "/", ios: [] },
  { id: "inicio-pasada", title: "Inicio, pasado de presupuesto", account: "pasada", pwa: "/", ios: [] },
  { id: "inicio-vacia", title: "Inicio, recién creada", account: "vacia", pwa: "/", ios: [] },
  { id: "historial", title: "Historial", account: "llena", pwa: "/historial", ios: ["-devSeccion", "historial"] },
  { id: "comparar", title: "Comparar", account: "llena", pwa: "/comparar", ios: ["-devSeccion", "comparar"] },
  { id: "presupuesto", title: "Presupuesto", account: "llena", pwa: "/presupuesto", ios: ["-devSeccion", "presupuesto"] },
  { id: "nuevo-gasto", title: "Nuevo gasto, con una cuenta", account: "llena", pwa: "/nuevo-gasto", type: "27×2", ios: ["nuevoGasto", "-devImporte", "27×2"] },
  { id: "aspecto", title: "Hoja Aspecto", account: "llena", pwa: "/ajustes", tap: "text=Aspecto", ios: ["-devRoute", "ajustes", "-devHojaAspecto"] },
  // La barra de secciones a mitad de camino entre Inicio e Historial.
  ...[60, 130, 220, 330].map((ms) => ({ id: `barra-${ms}`, title: `Barra, a los ${ms} ms`, account: "llena", pwa: "/", tapFrame: [".tab[href='#/historial']", ms], ios: ["-devSeccion", "historial", "-devBarraEn", String(ms)] })),
];
export const MODES = ["claro", "oscuro"];

// iPhone 17: la hora ocupa 62 y la raya de abajo, 34. La web instalada empieza debajo de la hora.
export const PHONE = { width: 402, height: 874, top: 62, bottom: 34, scale: 3 };
