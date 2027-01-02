// Avisos push de la PWA: registrar el service worker y activar o quitar los avisos en este dispositivo.
import { watchUpdates } from "./actualizar.js";
import { api } from "./api.js";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// Registra el service worker, vigila si hay versión nueva (actualizar.js) y le deja mandar la app a una pantalla al tocar un aviso.
export function startServiceWorker(go) {
  if (!("serviceWorker" in navigator)) return;
  if (location.search.startsWith("?v=")) history.replaceState(history.state, "", "/" + location.hash); // viene de actualizarse
  const first = !navigator.serviceWorker.controller; // la primera instalación no es una actualización
  navigator.serviceWorker.register("/sw.js").then((reg) => {
    if (!first) return watchUpdates(reg);
    navigator.serviceWorker.addEventListener("controllerchange", () => watchUpdates(reg), { once: true });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data && e.data.type === "go" && typeof e.data.path === "string") go(e.data.path);
  });
}

// Versión de la app que está sirviendo el service worker (null si aún no hay uno).
export function appVersion() {
  return new Promise((resolve) => {
    const c = "serviceWorker" in navigator && navigator.serviceWorker.controller;
    if (!c) return resolve(null);
    const done = (v) => {
      navigator.serviceWorker.removeEventListener("message", onMsg);
      resolve(v);
    };
    const onMsg = (e) => e.data && e.data.type === "version" && done(e.data.version);
    navigator.serviceWorker.addEventListener("message", onMsg);
    c.postMessage({ type: "version" });
    setTimeout(() => done(null), 1500);
  });
}

const toBytes = (b64) => {
  const s = b64.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
};

async function current() {
  const reg = await navigator.serviceWorker.ready;
  return { reg, sub: await reg.pushManager.getSubscription() };
}

export async function pushEnabledHere() {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    return !!(await current()).sub;
  } catch {
    return false;
  }
}

// Hay que llamarla desde un toque del usuario: iOS no deja pedir el permiso de otra forma.
export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Los avisos están bloqueados. Actívalos en Ajustes de iOS → Dipper → Notificaciones.");
  const { key } = await api("/push/key");
  const { reg, sub: old } = await current();
  const sub = old || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
  await api("/push/subscribe", sub.toJSON());
}

// Al abrir la app con sesión: si este dispositivo tiene los avisos permitidos, vuelve a mandar su suscripción
// al servidor. Si Apple la renovó o el servidor la borró por caducada, así se recupera sin tocar Ajustes.
export async function syncPush() {
  if (!pushSupported() || Notification.permission !== "granted") return;
  try {
    const { reg, sub: old } = await current();
    let sub = old;
    if (!sub) {
      const { key } = await api("/push/key");
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
    }
    await api("/push/subscribe", sub.toJSON());
  } catch {}
}

export async function disablePush() {
  const { sub } = await current();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await api("/push/unsubscribe", { endpoint });
}

export const testPush = () => api("/push/test", {});

// Número de pagos por revisar sobre el icono de la app (si el sistema lo permite).
export function setBadge(n) {
  try {
    if (n > 0) navigator.setAppBadge(n);
    else navigator.clearAppBadge();
  } catch {}
}
