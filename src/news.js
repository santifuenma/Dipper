// "Novedades de Dipper": lo que ha cambiado en la app. Sale una vez a cada persona, en su primera entrada tras publicarlo.
// Para anunciar otra actualización: sube el id y cambia los textos (de 3 a 5, para que quepan sin deslizar en un iPhone SE).
// Sin subir el id no le sale a nadie: los arreglos pequeños no se anuncian. Las cuentas nuevas no las ven: para ellas todo es nuevo.
import { json, readJson } from "./util.js";

export const NEWS = {
  id: 1,
  // icon: uno de ICON (dom.js) o de categoría (icons.js).
  items: [
    { icon: "plus", color: "#CDF56B", title: "Apuntar un gasto es más fácil", text: "Escribe el importe y toca la categoría. Verás cuánto te quedará antes de guardarlo." },
    { icon: "divide", color: "#CDB6FF", title: "Haz cuentas mientras escribes", text: "Suma, resta, multiplica o divide en el teclado del importe." },
    { icon: "aho", color: "#98EBC6", title: "Aparta dinero para ahorrar", text: "Elige la cantidad en Presupuesto. Te avisaremos el día que cobres." },
    { icon: "reg", color: "#FFC2A1", title: "Categorías que se acaban", text: "Quita Navidad en enero sin perder lo que gastaste en diciembre." },
    { icon: "contrast", color: "#A9D8FF", title: "Un aspecto nuevo", text: "Otra barra de abajo, olas de color y un modo oscuro más cuidado." },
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
