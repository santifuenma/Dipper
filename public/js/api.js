// Llamadas a la API con tres ayudas para que las pantallas se vean al instante:
//  - Una misma consulta que ya va en camino se comparte (no se repite).
//  - swr(): enseña lo último que se sabe y lo actualiza en cuanto llega la respuesta (stale-while-revalidate).
//  - prefetch(): empieza a pedir los datos de una pantalla antes de entrar en ella (al tocar).
// Cualquier cambio (POST) vacía lo guardado, así que nunca se enseña algo anterior a tu propio cambio.

const mem = new Map(); // ruta -> datos
const inflight = new Map(); // ruta -> promesa
const warm = new Set(); // rutas que se piden de nuevo tras cada cambio (la del Inicio)
let gen = 0; // sube con cada cambio: una respuesta anterior al cambio no se guarda

// Lo que se guarda en el móvil: Inicio (se pinta antes de que responda el servidor) y lo que necesita Nuevo gasto. Con eso
// se puede abrir la app y apuntar un gasto sin conexión.
const COLD = { "/month": "dipper_cold", "/charges/new": "dipper_cold_nuevo" };
const coldUsed = new Set();

// Conexión: la dice la última petición, no el móvil (puede haber cobertura y no red). Avisa con "dipper:red".
export const net = { offline: false, dataAt: null }; // dataAt: de cuándo son los datos guardados que se enseñan
function setOffline(v) {
  if (net.offline === v) return;
  net.offline = v;
  window.dispatchEvent(new Event("dipper:red"));
}

// Algo ha cambiado sin pasar por la pantalla abierta (un borrado deshecho, la cola enviada): que se vuelva a pedir.
export const changed = () => window.dispatchEvent(new Event("dipper:cambio"));

function fetchJson(path, body) {
  return fetch("/api" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Un gasto nuevo no se queda esperando con mala cobertura: a los 10 s se guarda en el móvil (ver cola.js).
    signal: path === "/charges" && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
  }).catch(() => {
    // Sin red, el navegador da un error técnico en inglés.
    setOffline(true);
    throw Object.assign(new Error("No hay conexión. Inténtalo de nuevo."), { offline: true });
  }).then(async (res) => {
    setOffline(false);
    let data = {};
    try {
      data = await res.json();
    } catch {}
    if (!res.ok) {
      const err = new Error(data.error || "Algo ha fallado. Inténtalo de nuevo.");
      err.status = res.status;
      throw err;
    }
    return data;
  });
}

function get(path) {
  let p = inflight.get(path);
  if (!p) {
    const g = gen;
    p = fetchJson(path)
      .then((data) => {
        if (g === gen) store(path, data);
        return data;
      })
      .catch((err) => {
        // Sin conexión, lo último guardado en el móvil (si lo hay).
        const saved = err.offline && stored(path);
        if (!saved) throw err;
        net.dataAt = saved.at || null;
        mem.set(path, saved.data);
        return saved.data;
      })
      .finally(() => {
        if (inflight.get(path) === p) inflight.delete(path);
      });
    inflight.set(path, p);
  }
  return p;
}

function store(path, data) {
  mem.set(path, data);
  if (COLD[path]) {
    try {
      localStorage.setItem(COLD[path], JSON.stringify({ path, data, at: Date.now() }));
    } catch {}
  }
}

function stored(path) {
  if (!COLD[path]) return null;
  try {
    const c = JSON.parse(localStorage.getItem(COLD[path]) || "null");
    return c && c.path === path ? c : null;
  } catch {
    return null;
  }
}

function cold(path) {
  if (coldUsed.has(path)) return null;
  coldUsed.add(path);
  const c = stored(path);
  return c ? c.data : null;
}

function invalidate() {
  gen++;
  mem.clear();
  inflight.clear();
  for (const path of Object.keys(COLD)) coldUsed.add(path);
  for (const path of warm) get(path).catch(() => {});
}

export async function api(path, body) {
  if (body === undefined) return get(path);
  const res = await fetchJson(path, body);
  invalidate();
  return res;
}

// cb(datos, deMemoria): primero con lo que ya se sabe (si hay), luego con lo recién llegado.
// Si ya se enseñó algo y la red falla, no se avisa de error: se queda lo que había.
export function swr(path, cb) {
  const hit = mem.has(path) ? mem.get(path) : cold(path);
  if (hit) cb(hit, true);
  const before = hit ? JSON.stringify(hit) : null;
  return get(path)
    .then((data) => {
      // Si no ha cambiado nada, no se vuelve a pintar (así no se repiten las animaciones).
      if (before === null || JSON.stringify(data) !== before) cb(data, false);
      return data;
    })
    .catch((err) => {
      if (!hit) throw err;
    });
}

// Al volver a la app desde otra (p. ej. tras pagar) o si algo cambia por detrás (changed), repite fn mientras la pantalla siga abierta.
export function onReturn(el, fn) {
  const check = () => {
    if (document.visibilityState !== "visible") return;
    if (el.isConnected) fn();
    else document.removeEventListener("visibilitychange", check);
  };
  document.addEventListener("visibilitychange", check);
  const again = () => (el.isConnected ? fn() : window.removeEventListener("dipper:cambio", again));
  window.addEventListener("dipper:cambio", again);
}

// Una sola respuesta (sin repintar después): la que ya se precargó o, si no, la que llegue. Para pantallas con
// estado propio, como Pago, que no pueden recibir datos nuevos mientras se editan.
export function load(path) {
  return mem.has(path) ? Promise.resolve(mem.get(path)) : get(path);
}

export function prefetch(path) {
  if (!mem.has(path)) get(path).catch(() => {});
}

// Ruta que se vuelve a pedir sola después de cada cambio.
export function keepWarm(path) {
  warm.clear();
  warm.add(path);
}

// Al salir de la cuenta no debe quedar nada de ella en el dispositivo.
export function forgetData() {
  gen++;
  mem.clear();
  inflight.clear();
  warm.clear();
  try {
    for (const key of Object.values(COLD)) localStorage.removeItem(key);
  } catch {}
}
