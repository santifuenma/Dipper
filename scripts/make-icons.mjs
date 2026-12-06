// Genera los iconos de la PWA (public/) a partir del mismo icono que la app de iOS: bolitas de la marca sobre bandas onduladas.
// El dibujo está en scripts/make-ios-icon.swift (1024×1024); aquí solo se reduce a los tamaños de la PWA. Requiere macOS (swift y sips).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "dipper-icon-"));
try {
  execFileSync("swift", ["scripts/make-ios-icon.swift", tmp], { stdio: "inherit" });
  const big = join(tmp, "AppIcon.png");
  for (const [file, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) {
    execFileSync("sips", ["-z", String(size), String(size), big, "--out", join("public", file)], { stdio: "ignore" });
  }
  // El icono de la pantalla de inicio va DENTRO de index.html (data URI): iOS lo coge al «Añadir a pantalla de inicio» sin pedirlo aparte a la
  // red. Si esa segunda petición falla (una dirección de Cloudflare bloqueada, mala cobertura...), iOS pone en su lugar una letra gris genérica.
  const b64 = readFileSync("public/apple-touch-icon.png").toString("base64");
  const html = readFileSync("public/index.html", "utf8");
  const link = `<link rel="apple-touch-icon" href="data:image/png;base64,${b64}">`;
  if (!/<link rel="apple-touch-icon" href="[^"]*">/.test(html)) throw new Error("No encuentro el <link rel=apple-touch-icon> en public/index.html");
  writeFileSync("public/index.html", html.replace(/<link rel="apple-touch-icon" href="[^"]*">/, link));
  console.log("Iconos generados en public/ (y el de la pantalla de inicio, dentro de index.html)");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
