// Iconos de categoría del diseño (dipper-diseno.zip).
const PATHS = {
  sup: '<path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L19.5 8H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  com: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3"/>',
  tra: '<rect x="4" y="5" width="16" height="12" rx="3"/><path d="M4 12h16"/><circle cx="8" cy="19" r="1.3"/><circle cx="16" cy="19" r="1.3"/>',
  oci: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  rop: '<path d="M8 4 3.5 7l2 3.5L8 9.5V20h8V9.5l2.5 1L20.5 7 16 4a4 4 0 0 1-8 0z"/>',
  sus: '<path d="M4 12a8 8 0 0 1 13.5-5.8L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.5 5.8L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  cas: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9"/><path d="M10 20v-5h4v5"/>',
  sal: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  gim: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  via: '<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>',
  reg: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M4 13h16M12 9v11"/><path d="M12 9C10 5 6.5 5.5 7.5 8c.3.8 2.5 1 4.5 1zM12 9c2-4 5.5-3.5 4.5-1-.3.8-2.5 1-4.5 1z"/>',
  mas: '<circle cx="7" cy="10" r="1.6"/><circle cx="10.5" cy="6.5" r="1.6"/><circle cx="14" cy="6.5" r="1.6"/><circle cx="17.5" cy="10" r="1.6"/><path d="M12 12c-2.6 0-5 3-5 5.3 0 1.8 1.6 2.2 3 1.8.8-.2 1.3-.4 2-.4s1.2.2 2 .4c1.4.4 3 0 3-1.8 0-2.3-2.4-5.3-5-5.3z"/>',
  edu: '<path d="M12 6C10 4.5 7 4 4 4.5V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6z"/><path d="M12 6v13.5"/>',
  caf: '<path d="M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v3M12 3v3"/>',
  gas: '<path d="M5 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14"/><path d="M3 20h14"/><path d="M5 10h10"/><path d="M15 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-2.5-2.5"/>',
  mov: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  fac: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  aho: '<circle cx="12" cy="12" r="8.5"/><path d="M15 9a4 4 0 1 0 0 6M8 11h5M8 13h5"/>',
  mus: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.5"/><circle cx="17" cy="16" r="2.5"/>',
  cin: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M4 11h16M8 7l2-4M13 7l2-4"/>',
  jue: '<path d="M7 8h10a4 4 0 0 1 4 4.5l-.7 3.5a2.2 2.2 0 0 1-4 .6L15 15H9l-1.3 1.6a2.2 2.2 0 0 1-4-.6L3 12.5A4 4 0 0 1 7 8z"/><path d="M8.5 10.5v3M7 12h3M16 11.5h.01M18 13h.01"/>',
  bel: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7L19 21l-.7-1.6-2-.7 2-.7z"/>',
  trb: '<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 13h16"/>',
  fie: '<path d="M5 4h14l-7 8z"/><path d="M12 12v8M8 20h8"/>',
  tec: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/>',
  coc: '<path d="M5 17v-5l2-5h10l2 5v5"/><path d="M3 12h18"/><path d="M5 17v2M19 17v2"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>',
};

export const CATEGORY_ICONS = Object.keys(PATHS);
// Colores de categoría. Los 6 de partida se ven siempre; los otros 35 van tras la flecha. Son pasteles distintos entre sí (no
// tonos de uno mismo), siete por fila: rosas y rojos, naranjas y amarillos, verdes, azules, y lilas y neutros. La tinta se lee en todos (6:1).
export const CATEGORY_COLORS = ["#CDF56B", "#FFC2A1", "#A9D8FF", "#FFA8D2", "#CDB6FF", "#98EBC6"];
export const PASTEL_COLORS = [
  ["#FFD1DC", "Rosa bebé"], ["#FF8F7D", "Coral"], ["#E8A08C", "Teja"], ["#FF8CA1", "Fresa"], ["#FF90E8", "Chicle"], ["#E57FC0", "Frambuesa"], ["#DDB4BC", "Rosa palo"],
  ["#FFD6B8", "Melocotón"], ["#FFB05C", "Mandarina"], ["#FFCB85", "Albaricoque"], ["#FFD84D", "Miel"], ["#FFF27A", "Limón"], ["#FFF3CC", "Vainilla"], ["#E3CFA4", "Arena"],
  ["#DDF0B4", "Pistacho"], ["#A5E66B", "Manzana"], ["#BFD0A8", "Salvia"], ["#C6F5E0", "Agua"], ["#6ADBA3", "Esmeralda"], ["#C8CA7C", "Oliva"], ["#8CD3BB", "Jade"],
  ["#5CDFD6", "Aguamarina"], ["#CFEBFF", "Hielo"], ["#85C5FF", "Cielo"], ["#62CFEF", "Turquesa"], ["#A5B8E2", "Vaquero"], ["#C2CEDC", "Bruma"], ["#9CA6FF", "Índigo"],
  ["#E2D8FF", "Lavanda"], ["#C79AFF", "Lila"], ["#E8A8F7", "Orquídea"], ["#CBAECD", "Malva"], ["#AF8AD0", "Ciruela"], ["#D2B49E", "Moka"], ["#E9E4DA", "Perla"],
];

// El color lo pone el contenedor (currentColor), como los iconos de ICON.
export function categoryIcon(icon, size = 20, stroke = 2.2) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[icon] || PATHS.sup}</svg>`;
}

// Colores de tarjeta del diseño: fondo y color del texto encima.
export const CARD_COLORS = [
  { bg: "#FF6B4A", fg: "#1B1B1F", name: "Tomate" },
  { bg: "#FFC93C", fg: "#1B1B1F", name: "Mostaza" },
  { bg: "#3F5BFF", fg: "#FFFFFF", name: "Cobalto" },
  { bg: "#1B1B1F", fg: "#FFFFFF", name: "Tinta" },
  { bg: "#7A4DF5", fg: "#FFFFFF", name: "Violeta" },
  { bg: "#6FE0AA", fg: "#1B1B1F", name: "Menta" },
];
const cardFg = (bg) => (CARD_COLORS.find((c) => c.bg === bg) || CARD_COLORS[0]).fg;
// Borde de la tarjeta: en las negras, gris claro para que dos seguidas se distingan.
const cardBorder = (bg) => (bg === "#1B1B1F" ? "#6A6A74" : "rgba(27,27,31,.22)");
// Pinta una tarjeta. Los tonos salen de .tarjeta en style.css: en modo oscuro, su color apagado con la letra clara.
export function paintCard(el, color) {
  el.classList.add("tarjeta");
  el.style.setProperty("--color", color);
  el.style.setProperty("--letra", cardFg(color));
  el.style.setProperty("--borde", cardBorder(color));
  el.style.background = "var(--tinte)";
  el.style.color = "var(--letra-tarjeta)";
  el.style.borderColor = "var(--borde-tarjeta)";
}
