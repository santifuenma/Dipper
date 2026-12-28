// Gastos apuntados sin conexión: se guardan en el móvil y se envían solos al volver la red. Cada uno lleva su clave
// (clientKey), así que reenviarlo no lo duplica. Al salir de la cuenta se quedan aquí, con su dueño, hasta que vuelva a entrar.
// Avisa con "dipper:cola" cuando la lista cambia.
import { api, changed } from "./api.js";
import { session } from "./app.js";

const KEY = "dipper_cola";
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};
function write(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event("dipper:cola"));
}
const mine = (x) => session.user && x.user === session.user.id;

// Los de esta cuenta, del más nuevo al más antiguo: { key, body, at, error }. error = el servidor no lo ha aceptado.
export const queued = () => read().filter(mine).reverse();
export const queuedOne = (key) => queued().find((x) => x.key === key) || null;
export const dequeue = (key) => write(read().filter((x) => x.key !== key));

export function enqueue(body) {
  write([...read().filter((x) => x.key !== body.clientKey), { key: body.clientKey, user: session.user.id, body, at: Date.now(), error: null }]);
}

let sending = false;
export async function sendQueue() {
  if (sending || !session.user) return;
  sending = true;
  let sent = 0;
  try {
    for (const x of queued().reverse()) {
      if (x.error) continue; // espera a que se corrija
      try {
        await api("/charges", x.body);
        dequeue(x.key);
        sent++;
      } catch (err) {
        if (err.status !== 400) break; // sin red, sesión caducada o fallo del servidor: se intentará luego
        write(read().map((y) => (y.key === x.key ? { ...y, error: err.message } : y)));
      }
    }
  } finally {
    sending = false;
  }
  if (sent) changed();
}
