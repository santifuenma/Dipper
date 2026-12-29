// "Novedades de Dipper": lo que ha cambiado en la app. Sale una vez a cada persona, en su primera entrada tras publicarlo.
// Para anunciar otra actualización: sube el id y cambia los textos (de 3 a 5, para que quepan sin deslizar en un iPhone SE).
// Sin subir el id no le sale a nadie: los arreglos pequeños no se anuncian. Las cuentas nuevas no las ven: para ellas todo es nuevo.
import { json, readJson } from "./util.js";

export const NEWS = {
  id: 2,
  // icon: uno de ICON (dom.js) o de categoría (icons.js).
  items: [
    { icon: "edit", color: "#FFA8D2", title: "Cambia un pago con un toque", text: "Toca la categoría, la tarjeta o el importe. Se guarda solo." },
    { icon: "check", color: "#CDF56B", title: "Revisa los pagos uno a uno", text: "Toca la categoría y sale el siguiente." },
    { icon: "sliders", color: "#CDB6FF", title: "Mira cómo repartes tu dinero", text: "En Presupuesto, una barra enseña cuánto va a cada categoría." },
    { icon: "list", color: "#FFC2A1", title: "Lo que gastas cada día", text: "Historial suma los pagos de cada día. Con la lupa buscas en todos los meses." },
    { icon: "calendar", color: "#A9D8FF", title: "Tus gastos fijos, en un calendario", text: "Toca un día para ver qué se cobra." },
  ],
};

export async function handleNews(request, env, url, user) {
  if (url.pathname !== "/api/news") return null;
  if (request.method === "GET") return json(NEWS);
  if (request.method !== "POST") return null;
  // Se marca lo que se ha visto, no lo último: entre medias puede haberse publicado otra.
  const { seen } = await readJson(request);
  if (!Number.isInteger(seen) || seen < 1 || seen > NEWS.id) return json({ error: "Esas novedades no existen." }, 400);
  await env.DB.prepare("UPDATE users SET news_seen = MAX(news_seen, ?) WHERE id = ?").bind(seen, user.id).run();
  return json({ ok: true });
}
