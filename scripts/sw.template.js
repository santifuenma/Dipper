// Service worker de Dipper (plantilla: `npm run build` genera public/sw.js con la versión y la lista de archivos).
// Dos trabajos:
//  1. Velocidad: guarda todos los archivos de la app (HTML, JS, CSS, iconos) y las fuentes, y los sirve desde el
//     dispositivo sin pasar por la red. Cada versión se descarga entera antes de usarse.
//  2. Avisos push: el aviso llega vacío; aquí se pregunta a la API qué pagos hay por revisar (con la sesión de la app).
// La API (/api/) nunca se guarda: los datos siempre vienen del servidor.

const VERSION = "__VERSION__";
const ASSETS = __ASSETS__; // archivo: huella de su contenido
const CACHE = "dipper-app-" + VERSION;
// Cada versión pide sus archivos en direcciones propias (/v/<versión>/js/app.js): así el iPhone no puede reutilizar los de la anterior,
// que guarda en memoria, y la app sabe cuál es la suya (actualizar.js). Solo existen aquí: el prefijo se quita al buscarlos.
const OWN = /^\/v\/[0-9a-f]+(?=\/)/;
const versioned = async (res) => {
  const page = (await res.text()).replace(/(src|href)="\/(js\/|style\.css)/g, `$1="/v/${VERSION}/$2`);
  return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
};
const FONTS = "dipper-fuentes";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(Object.entries(ASSETS).map(([url, hash]) => save(c, url, hash))))
      .then(() => self.skipWaiting())
  );
});

// Mientras se publica, el servidor mezcla unos segundos archivos nuevos y viejos: si alguno no es el de esta versión, no se
// instala y la app lo vuelve a intentar. "reload": se baja de la red, no de la caché del navegador.
async function save(cache, url, hash) {
  const res = await fetch(new Request(url, { cache: "reload" }));
  if (!res.ok) throw new Error(url + " " + res.status);
  const sum = await crypto.subtle.digest("SHA-256", await res.clone().arrayBuffer());
  const hex = [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!hex.startsWith(hash)) throw new Error(url + " es de otra versión");
  await cache.put(url, url === "/" ? await versioned(res) : res);
}

self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        if (k.startsWith("dipper-app-") && k !== CACHE) await caches.delete(k);
      }
      await self.clients.claim();
    })()
  )
);

// La página puede preguntar qué versión es (se enseña en Ajustes, para saber de un vistazo cuál tiene el móvil).
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "version" && e.source) e.source.postMessage({ type: "version", version: VERSION });
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    // /privacidad (Cloudflare redirige /privacidad.html a ella) es una página aparte (la enlaza la app nativa): se pide a la red, no se sustituye por el index.
    if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js" || url.pathname === "/privacidad.html" || url.pathname === "/privacidad") return;
    // La app es una sola página: cualquier navegación abre el index guardado.
    const path = url.pathname.replace(OWN, "");
    const own = path !== url.pathname;
    const key = req.mode === "navigate" ? "/" : own ? path : req;
    e.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match(key, { ignoreSearch: true }))
        .then((hit) => hit || fetch(own ? path : req))
        // Copia sin su dirección original: si la llevara, el navegador pediría desde ahí los archivos que importa.
        .then((res) => (own ? new Response(res.body, { status: res.status, headers: res.headers }) : res))
    );
    return;
  }

  // Fuentes de Google: una vez descargadas, siempre del dispositivo.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.open(FONTS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === "opaque") c.put(req, res.clone());
        return res;
      })
    );
  }
});

const euros = (cents) => (Math.abs(cents) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " €";

async function pendientes() {
  try {
    const res = await fetch("/api/pending", { credentials: "same-origin" });
    if (res.ok) return (await res.json()).items || [];
  } catch {}
  return null; // sin conexión o sin sesión
}

async function ultimo() {
  try {
    const res = await fetch("/api/push/ultimo", { credentials: "same-origin" });
    if (res.ok) return await res.json();
  } catch {}
  return {};
}

async function mostrar() {
  const [items, { item: last, notice }] = await Promise.all([pendientes(), ultimo()]);
  const n = items ? items.length : 0;
  let title = "Dipper";
  let body = "Tienes pagos por revisar.";
  let path = "/por-revisar";
  if (notice) ({ title, body, path } = notice); // pagos parados o resumen de la semana: el texto lo pone el servidor
  else if (last && !last.pending) {
    // Pago registrado y categorizado solo: se dice dónde ha ido, y si queda algo por revisar.
    title = `${last.merchant} · ${euros(last.amountCents)}`;
    body = `Registrado en ${last.category || "su categoría"}.`;
    if (last.note) body += " " + last.note; // cerca del tope de la categoría, o pasada
    if (n > 0) body += ` Tienes ${n} ${n === 1 ? "pago" : "pagos"} por revisar.`;
    else path = "/";
  } else if (items && n === 0) body = "No tienes pagos por revisar.";
  else if (n === 1) {
    const p = items[0];
    title = p.amountCents ? `${p.merchant} · ${euros(p.amountCents)}` : p.merchant;
    body = p.amountCents ? "¿En qué categoría lo ponemos?" : "No pudimos leer el importe. Tócalo para escribirlo.";
  } else if (n > 1) {
    title = `${n} pagos por revisar`;
    body = items.slice(0, 3).map((p) => `${p.merchant} ${euros(p.amountCents)}`).join(", ") + (n > 3 ? "…" : "");
  }
  try {
    if (n > 0) await self.navigator.setAppBadge(n);
    else await self.navigator.clearAppBadge();
  } catch {}
  // iOS exige enseñar siempre una notificación por cada aviso.
  await self.registration.showNotification(title, {
    body,
    tag: notice ? notice.kind : "pendientes",
    renotify: true,
    icon: "/icon-192.png",
    data: { path },
  });
}

self.addEventListener("push", (e) => e.waitUntil(mostrar()));

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const path = (e.notification.data && e.notification.data.path) || "/";
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (wins.length) {
        const w = wins[0];
        await w.focus();
        w.postMessage({ type: "go", path });
      } else {
        await self.clients.openWindow("/#" + path);
      }
    })()
  );
});
