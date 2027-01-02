// "Novedades de Dipper": lo que ha cambiado en la app. Sale una vez a cada persona, en su primera entrada tras publicarlo.
// Para anunciar otra actualización: sube el id y cambia los textos (de 3 a 5, cortos y generales, para que quepan sin deslizar en un iPhone SE).
// Sin subir el id no le sale a nadie: los arreglos pequeños no se anuncian. Las cuentas nuevas no las ven: para ellas todo es nuevo.
import { json, readJson } from "./util.js";

export const NEWS = {
  id: 4,
  // icon: uno de ICON (dom.js) o de categoría (icons.js).
  items: [
    { icon: "shared", color: "#CDB6FF", title: "Pagos compartidos", text: "Apunta lo que te devuelven y cuenta solo tu parte." },
    { icon: "bars", color: "#A9D8FF", title: "Comparar, más claro", text: "Mira si gastas más o menos que el mes anterior, y en qué." },
    { icon: "aho", color: "#98EBC6", title: "Aparta tu ahorro", text: "Marca que ya lo has apartado y se resta de lo que te queda." },
    { icon: "calendar", color: "#CDF56B", title: "Tu ahorro, mes a mes", text: "En Comparar verás cuánto has ahorrado cada mes." },
    { icon: "download", color: "#FFC2A1", title: "Se actualiza sola", text: "Abre Dipper y tendrás siempre la última versión." },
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
