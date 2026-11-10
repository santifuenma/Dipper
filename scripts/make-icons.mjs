// Genera los iconos de la PWA (public/) a partir del mismo icono que la app de iOS: bolitas de la marca sobre bandas onduladas.
// El dibujo está en scripts/make-ios-icon.swift (1024×1024); aquí solo se reduce a los tamaños de la PWA. Requiere macOS (swift y sips).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "dipper-icon-"));
try {
  execFileSync("swift", ["scripts/make-ios-icon.swift", tmp], { stdio: "inherit" });
  const big = join(tmp, "AppIcon.png");
  for (const [file, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) {
    execFileSync("sips", ["-z", String(size), String(size), big, "--out", join("public", file)], { stdio: "ignore" });
  }
  console.log("Iconos generados en public/");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
