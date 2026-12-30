// Guarda una copia de la base de datos en R2 (almacén privado de Cloudflare) antes de cambiarla.
// Lo ejecutan solas las órdenes `publicar` y `publicar:pruebas`. Si algo falla, termina con error y no se publica.
// Uso: node scripts/copia.mjs real       → solo si hay migraciones pendientes
//      node scripts/copia.mjs pruebas    → siempre, para comprobar en cada publicación que la copia funciona
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ALMACEN = "dipper-copias";
const REGLA = "borrar-a-los-30-dias";
const ENTORNOS = {
  real: { base: "dipper", env: [], siempre: false },
  pruebas: { base: "dipper-pruebas", env: ["--env", "pruebas"], siempre: true },
};

const nombre = process.argv[2];
const entorno = Object.hasOwn(ENTORNOS, nombre ?? "") ? ENTORNOS[nombre] : null;
if (!entorno) {
  console.error("Uso: node scripts/copia.mjs real | pruebas");
  process.exit(1);
}

// La salida no se enseña: al exportar, Wrangler escribe un enlace para descargar la base entera.
const wrangler = (...args) =>
  execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: "0" }, // sin colores, para poder leer las listas
  });

const intenta = (paso, fn) => {
  try {
    return fn();
  } catch (e) {
    const detalle = `${e.stdout ?? ""}\n${e.stderr ?? ""}`.trim() || e.message;
    throw new Error(`${paso}\n${detalle.replace(/https?:\/\/\S+/g, "(enlace oculto)")}`);
  }
};

const huella = (archivo) => createHash("sha256").update(readFileSync(archivo)).digest("hex");

function preparaAlmacen() {
  const existe = intenta("No se pudo mirar el almacén. ¿Está activado R2 en Cloudflare?", () =>
    wrangler("r2", "bucket", "list")
  );
  if (!new RegExp(`\\b${ALMACEN}\\s*$`, "m").test(existe)) {
    intenta("No se pudo crear el almacén.", () => wrangler("r2", "bucket", "create", ALMACEN, "--location", "weur"));
  }
  // Las copias se borran solas a los 30 días: es lo que promete la página de privacidad.
  const reglas = intenta("No se pudieron leer las reglas del almacén.", () =>
    wrangler("r2", "bucket", "lifecycle", "list", ALMACEN)
  );
  if (!reglas.includes(REGLA)) {
    intenta("No se pudo poner el borrado a los 30 días.", () =>
      wrangler("r2", "bucket", "lifecycle", "add", ALMACEN, REGLA, "--expire-days", "30", "--force")
    );
  }
}

function copia() {
  if (!entorno.siempre) {
    const lista = intenta("No se pudieron mirar las migraciones.", () =>
      wrangler("d1", "migrations", "list", entorno.base, "--remote", ...entorno.env)
    );
    if (lista.includes("No migrations to apply")) {
      console.log("La base de datos no cambia: no hace falta copia.");
      return;
    }
  }

  preparaAlmacen();

  const carpeta = mkdtempSync(join(tmpdir(), "dipper-copia-"));
  try {
    const archivo = join(carpeta, "copia.sql");
    const vuelta = join(carpeta, "vuelta.sql");
    intenta("No se pudo copiar la base de datos.", () =>
      wrangler("d1", "export", entorno.base, "--remote", "--skip-confirmation", "--output", archivo, ...entorno.env)
    );
    if (!/CREATE TABLE[^(]*\busers\b/i.test(readFileSync(archivo, "utf8"))) {
      throw new Error("La copia no tiene la tabla de usuarios: no vale.");
    }

    const destino = `${ALMACEN}/${nombre}/${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.sql`;
    intenta("No se pudo guardar la copia.", () => wrangler("r2", "object", "put", destino, "--file", archivo, "--remote"));
    // Se vuelve a descargar para asegurar que lo guardado es igual que lo copiado.
    intenta("No se pudo comprobar la copia.", () => wrangler("r2", "object", "get", destino, "--file", vuelta, "--remote"));
    if (huella(archivo) !== huella(vuelta)) throw new Error("La copia guardada no coincide con la base.");
    console.log(`Copia guardada y comprobada: ${destino}`);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
}

try {
  copia();
} catch (e) {
  console.error(`Sin copia no se publica. ${e.message}`);
  process.exit(1);
}
