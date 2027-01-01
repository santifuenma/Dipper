// Genera ios/DipperKit/Sources/DipperKit/IconData.generated.swift a partir de ICON (public/js/dom.js)
// y de los iconos de categoría (public/js/icons.js), para que la app nativa dibuje exactamente los mismos.
// Uso: node scripts/make-ios-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";

const objectOf = (file, name) => {
  const src = readFileSync(file, "utf8");
  const m = src.match(new RegExp(`const ${name} = \\{[\\s\\S]*?\\n\\};`))[0].replace(/^export /, "");
  return new Function(`${m};return ${name}`)();
};
const attr = (s, k) => (s.match(new RegExp(`\\s${k}="([^"]*)"`)) || [])[1];
const q = (s) => JSON.stringify(s);

function elements(inner) {
  const out = [];
  for (const m of inner.matchAll(/<(path|circle|rect)\b([^>]*)\/?>/g)) {
    const [, tag, a] = m;
    const filled = /\sfill="(?!none)/.test(a) ? "true" : "false";
    if (tag === "path") out.push(`.path(${q(attr(a, "d"))}, filled: ${filled})`);
    else if (tag === "circle") out.push(`.circle(cx: ${attr(a, "cx")}, cy: ${attr(a, "cy")}, r: ${attr(a, "r")}, filled: ${filled})`);
    else out.push(`.rect(x: ${attr(a, "x")}, y: ${attr(a, "y")}, w: ${attr(a, "width")}, h: ${attr(a, "height")}, rx: ${attr(a, "rx") || 0}, filled: ${filled})`);
  }
  return out;
}

const ICON = objectOf("public/js/dom.js", "ICON");
const lines = [];
for (const [name, svg] of Object.entries(ICON)) {
  const size = attr(svg, "width"), stroke = attr(svg, "stroke-width");
  lines.push(`        .${name}: IconSpec(size: ${size}, stroke: ${stroke}, elements: [${elements(svg).join(", ")}]),`);
}

const cats = readFileSync("public/js/icons.js", "utf8").match(/const PATHS = \{([\s\S]*?)\n\};/)[1];
const catLines = [];
const catNames = [];
for (const m of cats.matchAll(/^\s*(\w+): '(.*)',?\s*$/gm)) {
  catNames.push(m[1]);
  catLines.push(`        ${q(m[1])}: [${elements(m[2]).join(", ")}],`);
}

const names = Object.keys(ICON);
const KEYWORDS = new Set(["repeat", "default", "case", "switch", "in", "is", "as"]); // en Swift van entre comillas invertidas
writeFileSync(
  "ios/DipperKit/Sources/DipperKit/IconData.generated.swift",
  `// GENERADO por scripts/make-ios-icons.mjs a partir de public/js/dom.js y public/js/icons.js. No editar a mano.
/// Los iconos de la app, con el nombre que tienen en ICON (PWA).
public enum Icon: String, CaseIterable, Sendable {
${names.map((n) => `    case ${KEYWORDS.has(n) ? "`" + n + "`" : n}`).join("\n")}
}

/// Iconos de categoría (datos que elige cada uno).
public enum CategoryIcon {
    public static let keys = [${catNames.map(q).join(", ")}]
}

extension Icon {
    static let specs: [Icon: IconSpec] = [
${lines.join("\n")}
    ]
}

extension Icon {
    public static let allNames = [${names.map(q).join(", ")}]
}

extension CategoryIcon {
    static let elements: [String: [IconElement]] = [
${catLines.join("\n")}
    ]
}
`,
);
console.log(`${names.length} iconos, ${catLines.length} iconos de categoría`);
