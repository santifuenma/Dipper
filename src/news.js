// "Novedades de Dipper": lo que ha cambiado en la app. Sale una vez a cada persona, en su primera entrada tras publicarlo.
// Para anunciar otra actualización: sube el id y cambia los textos (de 3 a 5, cortos y generales, para que quepan sin deslizar en un iPhone SE).
// Sin subir el id no le sale a nadie: los arreglos pequeños no se anuncian. Las cuentas nuevas no las ven: para ellas todo es nuevo.
import { json, readJson } from "./util.js";

export const NEWS = {
  id: 3,
  // icon: uno de ICON (dom.js) o de categoría (icons.js).
  items: [
    { icon: "cash", color: "#CDF56B", title: "Tu dinero para el mes", text: "Pon cuánto tienes, aparta tu ahorro y reparte el resto." },
    { icon: "calendar", color: "#CDB6FF", title: "Cada mes, un repaso", text: "Dipper te pregunta si algo cambia y qué hacer con lo que sobró." },
    { icon: "sliders", color: "#FFC2A1", title: "Si te pasas, te ayuda", text: "Te dice en qué gastar menos ese mes." },
    { icon: "repeat", color: "#A9D8FF", title: "Gastos fijos", text: "Se apuntan solos y cuentan el día que se cobran." },
    { icon: "edit", color: "#FFA8D2", title: "Todo con menos toques", text: "Apunta, revisa y cambia tus pagos más rápido." },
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
