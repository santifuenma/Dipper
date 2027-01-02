# Flujos y reglas

Lo que pasa en cada recorrido y las reglas que lo gobiernan. Casi todas viven en el **servidor**
(`src/`), así que la app en Swift las hereda sin reescribirlas; donde una regla vive hoy en la
pantalla, se indica con 📱 (ver [`auditoria.md`](auditoria.md)).

## Índice

- [Sesión y acceso](#sesión-y-acceso)
- [Llegada de pagos de Apple Pay](#llegada-de-pagos-de-apple-pay)
- [Comercios: nombre, clave y sugerencia](#comercios-nombre-clave-y-sugerencia)
- [Reconocer la tarjeta](#reconocer-la-tarjeta)
- [Por revisar](#por-revisar)
- [Bienvenida de cuentas nuevas](#bienvenida-de-cuentas-nuevas)
- [Novedades](#novedades)
- [Rendimiento y caché](#rendimiento-y-caché)
- [Avisos push](#avisos-push)
- [Editar un pago](#editar-un-pago)
- [Gasto a mano](#gasto-a-mano)
- [Gastos fijos](#gastos-fijos)
- [Todavía no cobrado](#todavía-no-cobrado)
- [Buscar, comparar y descargar](#buscar-comparar-y-descargar)
- [Tarjetas y categorías](#tarjetas-y-categorías)
- [Mes y presupuesto](#mes-y-presupuesto)

---

## Sesión y acceso

| Regla | Detalle | Dónde |
|---|---|---|
| Registro | Con `REGISTRO_ABIERTO = "si"` (app real y pruebas hoy), cualquiera; con `"no"`, solo si no hay ninguna cuenta, sin repetir correo. Al crear una cuenta se añaden las 6 categorías de partida (Súper, Comida fuera, Transporte, Ocio, Ropa, Suscripciones) con su presupuesto. | `auth.js`, `categories.js` |
| Contraseña | Mínimo 8 caracteres. PBKDF2-SHA256, 100.000 iteraciones, sal de 16 bytes. | `auth.js` |
| Entrar | Correo en minúsculas. Error único "Correo o contraseña incorrectos." exista o no la cuenta. 5 fallos en 15 minutos bloquean ese correo 15 minutos. | `auth.js` |
| Sesión | Token aleatorio de 32 bytes, 30 días desde el último uso (se renueva como mucho una vez al día al abrir la app); en la base solo su SHA-256 y si se entró con contraseña o Face ID. La web lo lleva en una cookie `HttpOnly`; la app nativa lo pide con `X-Dipper-Client: app`, lo guarda en el llavero y lo manda como `Authorization: Bearer`. | `auth.js` |
| Borrar la cuenta | Pide la contraseña salvo si se entró con Face ID. Borra pagos, gastos fijos, reglas y nombres de comercio, avisos, registro de envíos, tarjetas, categorías, Face ID, sesiones y la cuenta; el correo queda libre. | `auth.js` |
| Face ID | Passkey (WebAuthn) con verificación obligatoria; retos de un solo uso de 5 minutos. El iPhone recuerda que la tiene activada. | `auth.js`, `passkey.js` |
| Ofrecer Face ID | Tras entrar con contraseña, una sola vez, si el iPhone lo admite y no está activado. 📱 | `inicio.js` |
| Cambiar contraseña | Pide la actual salvo si se entró con Face ID. Cierra las demás sesiones. | `auth.js` |
| Código de recuperación | Se crea en Ajustes (pide la contraseña salvo con Face ID) y se enseña una sola vez; en la base solo queda su huella. Crear otro anula el anterior. En Entrar › Olvidé mi contraseña, correo + código + contraseña nueva: cambia la contraseña, cierra las demás sesiones, gasta el código y entra. 5 fallos en 15 minutos lo bloquean. | `auth.js` |
| Olvido sin código | Entrar con Face ID y cambiarla en Ajustes, o `npm run reset-password` desde el ordenador. No se envían correos. | `scripts/reset-password.mjs` |

## Llegada de pagos de Apple Pay

**Hoy (PWA):**

```mermaid
flowchart LR
    T["Pago con Apple Pay"] --> A["Automatización Transacción<br/>añade JSON a dipper-cola.txt"]
    A --> S["Atajo DIPPER SEND<br/>POST {cola} al enlace personal"]
    S --> W["/api/ingest/dpr_…"]
    W --> D{"¿Repetido?"}
    D -->|sí| X[Se ignora]
    D -->|no| C{"¿Varias tarjetas<br/>con ese nombre?"}
    C -->|sí| PR[Por revisar con elección de tarjeta]
    C -->|no| R{"¿Comercio recordado?"}
    R -->|sí| OK[Entra colocado]
    R -->|no| PR2[Por revisar]
```

| Regla | Detalle |
|---|---|
| Formato | Acepta un objeto, una lista, varios objetos seguidos o `{"cola": "…"}`. Campos sin distinguir mayúsculas ni espacios alrededor: `importe`/`amount`/`cantidad`, `comercio`/`merchant`, `tarjeta`/`card`, `fecha`/`date`. Máximo 200 pagos por envío. |
| Importe | Admite "12,50 €", "€12.50", "1.234,56" o "1,234.56". "1.234" son miles, no decimales. La regla está en `public/js/importe.js` y la usan el servidor y Pago. Positivo = gasto, negativo = devolución (también "20,00-" o "(20,00)"); 0 se descarta. Se guarda en céntimos. |
| Importe ilegible | Si trae comercio, el pago se guarda en Por revisar con 0 € y el texto original en `amount_raw`; no se puede confirmar hasta escribir el importe en Pago. |
| Otra moneda | "$50.00" o "50 USD" se guarda con esa cifra, siempre en Por revisar (aunque el comercio esté recordado), para escribirla en euros. Dipper no convierte divisas. |
| Fecha | ISO 8601. Sin fecha o con una más de un día en el futuro: ahora. |
| Repetidos | Con fecha, se calcula una huella `sha256(fecha\|importe\|comercio\|tarjeta)` y el mismo pago no entra dos veces. |
| Respuesta | `201 {recibidos, nuevos}`; cola vacía: `200` (sirve para un envío nocturno programado); sin ningún importe legible: `400` (si traía comercio, el pago queda en Por revisar); `sinImporte` cuenta los ilegibles de un envío con otros buenos. |
| Registro de intentos | Cada envío (también los rechazados: enlace desconocido, sin importe…) deja un renglón en `ingest_log` con resultado, motivo y nombres de campo, sin importes ni comercios; se borra a los 60 días. Para diagnosticar un atajo que no llega. |
| Enlace | `dpr_` + 18 bytes aleatorios, creado la primera vez que se pide. Identifica la cuenta sin sesión. Se puede cambiar en Conectar Apple Pay: el anterior deja de valer al momento y hay que ponerlo en el atajo. |
| Estado | `GET /api/applepay/status` mira el último pago recibido y el último intento de `ingest_log`: `ok` (el último envío entró), `error` (falló, con el motivo en `problem`), `empty` (llegó vacío) o `none` (nada todavía). |

**En la app nativa (propuesta):** el servidor ya tiene `POST /api/pagos`, que recibe pagos con la
sesión del usuario en los mismos formatos y con las mismas reglas que el enlace. La app ofrece un **App Intent** "Registrar pago en Dipper" con
parámetros importe, comercio, tarjeta y fecha. La automatización *Transacción* lo llama
directamente, sin cola en iCloud ni atajo aparte, y la propia acción guarda el pago si no hay
conexión y lo envía después. iOS no deja crear la automatización desde la app: la pantalla Conectar
Apple Pay pasa a ser una guía de unos 6 toques con un botón que abre Atajos. Queda por comprobar si
iOS pasa los datos de la transacción a la acción solo o hay que asignarlos con un toque cada uno.

## Comercios: nombre, clave y sugerencia

| Regla | Detalle | Dónde |
|---|---|---|
| Original | Se guarda tal cual llega (`merchant_raw`), hasta 120 caracteres, y siempre se puede ver ("Apple Pay: …"). | `payments.js` |
| Clave | Se normaliza: sin acentos, mayúsculas, `&` → `AND`, todo lo que no es letra o número → espacio, y se quitan las palabras con cifras. Si coincide con una cadena conocida, la clave es la cadena: `MERCADONA VALENCIA` → `MERCADONA`. | `merchants.js` |
| Nombre | El propio que haya puesto el usuario para esa clave; si no, el de la cadena conocida ("Mercadona"); si no, la clave en formato título. | `merchants.js`, `payments.js` |
| Cadenas conocidas | Lista fija de supermercados, suscripciones, gasolineras y transporte, comida, ropa y cines, cada una con su categoría de partida. | `merchants.js` |
| Sugerencia de categoría | La recordada para el comercio; si no hay, la de partida de su cadena conocida. | `payments.js` |
| Nombre propio | Al confirmar con "Recordar" o al cambiarlo en Pago, se guarda para esa clave y se aplica a **todos** sus pagos, también a los que lleguen. Sin "Recordar", solo a ese pago. Hasta 60 caracteres. | `payments.js`, `charges.js` |
| Comercios recordados | Ajustes › Comercios recordados lista las reglas: cambiar la categoría vale para los próximos pagos; olvidar uno hace que vuelva a pasar por Por revisar. Los pagos ya hechos no cambian. | `remembered.js` |
| Tus comercios | Los nombres de los pagos ya clasificados, del más usado al menos, con la categoría de su último pago (hasta 60). Tocar uno une el pago a ese nombre. | `payments.js` |

## Reconocer la tarjeta

| Regla | Detalle | Dónde |
|---|---|---|
| Por nombre de Wallet | Atajos solo manda el nombre de la tarjeta en Wallet, no los dígitos. Se busca una tarjeta guardada con ese mismo "Nombre en Wallet" (sin distinguir mayúsculas). | `payments.js` |
| Por dígitos | Si ninguna coincide por nombre, una tarjeta cuyos 4 dígitos aparezcan en el nombre recibido. | `payments.js` |
| Tarjetas iguales | Si coinciden **varias**, el pago se marca para elegir tarjeta (`card_check`), nunca entra colocado y se propone la tarjeta usada la última vez en ese comercio. | `payments.js` |
| Tarjeta guardada después | Al crear o editar una tarjeta, los pagos que llegaron sin tarjeta y encajan con ella se le asignan. Si con ella ya hay dos con el mismo nombre de Wallet, los pendientes de ese nombre pasan a pedir tarjeta. | `cards.js` |

## Por revisar

| Regla | Detalle |
|---|---|
| Qué entra | Pagos de Apple Pay de comercios sin categoría recordada, y todos los que piden tarjeta. |
| Guardar | Tocar una categoría guarda el pago. Exige importe (y tarjeta si la pide): si falta, se pide antes. Con **Recordar**: se guarda la categoría para el comercio y los demás pendientes del mismo comercio se colocan solos (salvo los que piden tarjeta o importe). |
| Deshacer | Devuelve a pendientes el pago y los que se colocaron con él; si se había recordado, se olvida la regla. El nombre propio no se deshace. |
| Tarjeta nueva | Si llega un nombre de Wallet que no tiene ninguna tarjeta, se ofrece guardarla con ese nombre y, si aparecen al final, los 4 dígitos. |
| Descartar | La papelera (dos toques) borra el pago: uno que no es tuyo o que no quieres contar. |
| Categoría nueva | "Nueva" la crea sin salir y guarda el pago en ella. |
| Saltar | Deja el pago para el final. Solo cambia el orden en pantalla; sigue pendiente. |
| Contador | El número de pendientes se ve en el Inicio; en la pantalla, un tramo por pago. |

## Bienvenida de cuentas nuevas

| Regla | Detalle |
|---|---|
| Quién la ve | Las cuentas que se registran (paso 0). Las que ya existían quedan como terminadas (paso 8, migración 0011). Mientras el paso sea < 8, el Inicio manda a la Bienvenida. |
| Progreso | `users.onboarding_step` (0-7; 8 = terminada) se guarda en el servidor en cada paso: se retoma al reabrir la app o en otro dispositivo. `user.onboarding` viaja en /auth/me, login y registro. |
| Qué se define | Dinero para el mes, día de cobro si se quiere, ahorro, gastos fijos, categorías y reparto, y si se quiere Apple Pay, avisos y Face ID. Cada paso se guarda al tocar **Continuar**. Todo se puede saltar: el presupuesto conserva sus valores de partida (1.500 €). |
| Reparto de partida | Cuando cambian el dinero, el ahorro o los gastos fijos, `POST /api/budget/fit` con `start: true` lo vuelve a cuadrar: en decenas, en proporción a lo que tenía cada categoría y sin bajar a ninguna de lo que suman sus gastos fijos. |
| Gastos fijos | `POST /api/fixed` { name, amountCents, categoryId, day, clientKey }. Cuentan desde este mes: si su día ya ha pasado, se apuntan. Quitar uno creado en la misma visita (`/delete` con `undo: true`) se lleva también ese pago; los de antes conservan lo cobrado. |
| Pasos que se saltan solos | "Dos cosas más", si no hay avisos ni Face ID que ofrecer ni falta añadir la app a la pantalla de inicio. |
| Guía del Inicio | La primera vez (`tour_seen = 0`), 3 globos; al acabar o saltar se marca vista. |
| Recordatorio | Con la bienvenida terminada y `reminder_off = 0`, el Inicio enseña lo primero que falte según `checklist` del servidor: tarjeta (hay alguna), Apple Pay (ha llegado algún pago de Apple Pay), avisos (hay una suscripción), Face ID (hay una passkey). Con ✕ se quita (`reminder_off = 1`); si todo está hecho se quita solo. |
| Repetir | `restart`: vuelve al paso 0 y reactiva guía y recordatorio. Enseña los datos que ya hay; seguir sin tocar nada no guarda nada. |
| A Swift | Toda la lógica está en el servidor; la app nativa solo pinta los pasos. |

## Novedades

| Regla | Detalle |
|---|---|
| Textos | En el servidor (`NEWS` en `src/news.js`): la app solo los pinta, también la de Swift. |
| Anunciar una actualización | Subir `NEWS.id` y cambiar los textos. Sin subirlo no le sale a nadie (arreglos pequeños). |
| Quién las ve | Todas las cuentas con `users.news_seen` menor que `NEWS.id` (viaja como `user.news` en /auth/me y al entrar). Una sola vez por persona, no por dispositivo. Quien se salta varias ve solo las últimas. |
| Quién no | Las cuentas nuevas: se crean ya al día. Con la bienvenida o la guía de globos a medias, esperan a que terminen. |
| Vistas | Al tocar **Continuar**. Si se cierra la app antes o no hay conexión, vuelven a salir. |
| Al publicar | La migración 0019 va **antes** que el código: sin la columna no se puede entrar. |

## Rendimiento y caché

| Regla | Detalle |
|---|---|
| Archivos de la app | El service worker (`public/sw.js`, generado por `npm run build` desde `scripts/sw.template.js`) guarda HTML, JS, CSS e iconos y los sirve desde el dispositivo. Cada versión (hash de todos los archivos) se descarga entera antes de usarse y borra la anterior: nunca se mezclan. `npm run dev`, `deploy` y `deploy:pruebas` lo generan solos. La API nunca se guarda. |
| Actualizaciones | Dipper se pone al día sola (`actualizar.js`): no hay que borrarla ni volver a instalarla, salvo para ver un icono o un nombre nuevos. Al abrirla y al volver a ella se busca versión nueva. Si la hay, "Actualizando Dipper…" tapa la pantalla mientras el service worker la descarga, y la app se recarga en el mismo sitio, con la misma sesión. Si se está escribiendo (un formulario, una hoja abierta, el presupuesto sin guardar o "Deshacer" a la vista) no se tapa: una franja ofrece **Actualizar** y, si no se toca, se hace al terminar. Al abrirla y al volver a ella se mira además que la página sea de la versión descargada, por si llegó en segundo plano; si no lo es, se vuelve a abrir (dos intentos como mucho). Cada versión usa direcciones propias (`/v/<versión>/…`, que solo entiende el service worker) para que el iPhone no reutilice archivos viejos. Cada archivo se comprueba con su huella: mientras se publica, el servidor mezcla unos segundos archivos nuevos y viejos, y así nunca se instala una mezcla. Si falla, se reintenta sola cada 5 s; si pasa de 30 s o se pierde la conexión: **Volver a intentar** o **Seguir sin actualizar**, hasta la próxima vez que se abra. Sin conexión no sale nada. Tras actualizar no se repite en 1 minuto, por si un servidor aún da la versión vieja. |
| Fuentes | La fuente de Google no bloquea el pintado (se cambia al llegar) y queda guardada en el dispositivo. |
| Arranque | Si ya entraste en este dispositivo, la app abre el Inicio al momento con lo último que se vio (`dipper_user`, `dipper_cold` y, para Nuevo gasto, `dipper_cold_nuevo` en el almacenamiento local) y confirma la sesión por detrás; solo un 401 te lleva a Entrar. Salir de la cuenta lo borra todo, menos los gastos sin enviar. |
| Sin conexión | Lo dice la última petición (`net` en `api.js`), no el móvil. Inicio enseña de cuándo son los datos. Un gasto nuevo se guarda en `dipper_cola` (`cola.js`) con su dueño y su clave (`clientKey`) y se envía al abrir la app, al volver a ella, al recuperar la red y cada 15 s mientras quede algo. El servidor guarda la clave como `mano:clave` (en los de "cada mes", en `fixed_expenses.client_key`): reenviarlo devuelve el mismo pago y nunca lo duplica. Si lo rechaza, queda con su motivo hasta que se corrige. |
| Datos de pantalla | `swr()` enseña lo último que se sabe y lo actualiza al llegar (sin repintar si no cambió). Las consultas iguales que van en camino se comparten. Tocar una tarjeta, categoría o pago precarga su pantalla. |
| Al volver a la app | Inicio, Ver tarjeta, Ver categoría, Historial y Por revisar piden sus datos otra vez al volver a primer plano (`onReturn()`), sin perder lo que haya a medias. |
| Tras un cambio | Cualquier cambio (POST) vacía lo guardado y vuelve a pedir el Inicio: nunca se enseña algo anterior a tu propio cambio. |
| Servidor | Cada pantalla hace **una sola ida a la base** (`DB.batch`), no una por consulta; hay índices por categoría y tarjeta (migración 0010) y Smart Placement acerca el Worker a la base. |
| Aspecto | Claro de partida; Oscuro o Automático (el del iPhone) se eligen en Ajustes. Se guarda en el dispositivo (`dipper_aspecto`), no en la cuenta, y se conserva al borrarla. |
| Para Swift | La idea se traslada: caché local de la última respuesta, mostrar al abrir y actualizar por detrás. |

## Avisos push

| Regla | Detalle |
|---|---|
| Activar | Ajustes → Avisos de pagos. Pide el permiso del sistema (solo tras un toque), crea la suscripción del dispositivo y la guarda en el servidor. Solo funciona con la PWA instalada en la pantalla de inicio (iOS 16.4+). Máximo 10 dispositivos por cuenta. |
| Cuándo avisa | Al llegar cualquier pago nuevo, se coloque solo o quede por revisar. Un lote de pagos de la cola sin conexión manda un solo aviso. |
| Pagos parados | Cada día a las 10 (Madrid) se mira cuántos días hace que no llega un pago de Apple Pay. Si son demasiados **para esa persona** (su racha más larga sin pagos en 90 días más 2, entre 4 y 14; con menos de 5 días de pagos no se sabe) → "Hace 6 días que no llega ningún pago". Si lo último que mandó el atajo falló y no entró nada → "El atajo de Apple Pay está fallando". Una sola vez por parón; tocarlo abre Conectar Apple Pay. `quietDays()` en `payments.js`, `connectionNotice()` en `notices.js`. |
| Resumen semanal | Los lunes a las 10: "Tu semana: 180 €" y "40 € menos que la anterior. Te quedan 310 € en diciembre." De lunes a domingo, sin contar los gastos fijos (lo dice si los hubo). No sale si esa semana no hubo gastos o si ese mismo día sale el de pagos parados. Se quita en Ajustes → Resumen semanal (`POST /api/push/weekly`, `users.weekly_off`). |
| Tarea programada | `scheduled()` en `worker.js` → `runNotices()`. Se lanza a las 8 y a las 9 en hora universal y solo actúa la que cae a las 10 en Madrid. Solo para quien tiene avisos activados. Cada aviso se guarda en `notices` antes de enviarse, y así no se repite. |
| Contenido | El aviso va vacío; el service worker pide `GET /api/push/ultimo`: si trae `notice` (uno de los que salen solos, de las últimas 12 h y posterior al último pago), enseña ese texto. Si no, el service worker pide `GET /api/pending` y enseña "Comercio · importe — ¿En qué categoría lo ponemos?" o "N pagos por revisar". Tocarlo abre Por revisar. Los avisos se agrupan (misma `tag`). |
| Presupuesto | Si el último pago se colocó solo y su categoría está cerca del tope (≥ 85 %) o pasada, el aviso lo dice: "Quedan 20 € en Ocio." o "Te has pasado 20 € en Ocio. Gasta 20 € menos en lo demás." (o "Ya no queda margen este mes.") (`note` en `GET /api/push/ultimo`). |
| Número en el icono | El service worker y el Inicio ponen el número de pendientes (`setAppBadge`) si el sistema lo permite. |
| Claves | VAPID (par ES256), una por entorno, como secretos `VAPID_PUBLIC` y `VAPID_PRIVATE` (`npm run vapid`). Sin ellas la función queda apagada. |
| Limpieza | Las suscripciones que el servicio de push da por caducadas (404/410) se borran. Solo se envía a servicios de push de navegadores. |
| A Swift | La tabla y el momento del aviso se conservan; la entrega pasa a APNs. |

## Editar un pago

- Se puede cambiar categoría, tarjeta (o Efectivo), nombre del comercio (afecta a todos sus pagos)
  o borrarlo (con confirmación). Elegir una categoría deja el pago como resuelto.
- Si el comercio estaba recordado en la categoría que se corrige, se recuerda la nueva y los próximos pagos entran bien.
- Un gasto a mano sin comercio no comparte nombre con los demás (`merchant_key` vacía): ponerle nombre solo lo cambia a él.

## Gasto a mano

| Regla | Detalle |
|---|---|
| Datos | Importe distinto de 0 (hasta 1.000.000 €; con "Devolución" se guarda en negativo y resta), concepto y categoría obligatorios (el concepto lo pide la web; la API lo admite vacío, para la app de iPhone), tarjeta opcional (Efectivo), lugar opcional (si falta, el nombre de la categoría), fecha Hoy / Ayer / Otra. |
| Fecha | Entre 400 días atrás y un año por delante; si no, error (nunca se guarda con otra fecha). "Otra fecha" se guarda a las 12:00. |
| Estado | Entra ya resuelto. |
| De partida | La tarjeta del último gasto a mano (`GET /api/charges/new`). |
| Cuentas | Se escribe "27×25÷30" y se guarda el resultado redondeado al céntimo. Primero × y ÷, luego + y −. Tiene que dar más de 0. |
| Deshacer | Nada más guardar: borra el pago y, si era de cada mes, el gasto fijo (`undo: true` en `POST /api/charges/:id/delete`). Sin conexión, lo saca de la cola. |
| Categoría sugerida | Al escribir el comercio (3 letras o más) se marca la recordada o la de su cadena conocida (`GET /api/suggest`), solo mientras no se haya elegido una a mano. |

## Gastos fijos

| Regla | Detalle |
|---|---|
| Crear | Nuevo gasto con **Cada mes**: se guarda el gasto y además se repite desde el mes siguiente, el mismo día, sin límite o hasta un último mes. Si la fecha es de un mes anterior, también se apunta el actual cuando toque. |
| Cuándo se apuntan | Al pedir un mes (`GET /api/month`) se apuntan los que ya tocaban. No hay tarea programada. Si no se abre la app en más de un año, solo los últimos 12 meses. |
| Día | El 29, 30 o 31 cae en el último día de los meses más cortos. |
| Sin duplicados | Cada uno lleva la clave `fijo:id:mes`: dos dispositivos a la vez no lo apuntan dos veces y, si se borra el de un mes, no vuelve a aparecer. |
| Límite | `end_month` es el último mes en que se cobra (`endMonth` en la API; `null` = sin límite), contando el primero: 3 meses son 3 cobros. Tras el último, deja de apuntarse y sale de la lista; sus pagos se quedan. Si no se manda al cambiarlo (app de iPhone), no se toca. |
| Cambiar o borrar | Vale para los próximos cobros; lo ya cobrado se queda. Si el de este mes ya se cobró (`charged`) y cambia algo más que el día o el límite, la app pregunta si cambia también (`thisMonth: true`; conserva su fecha). Si el primero está apuntado con fecha futura, se cambia o se borra con él. |
| Categoría borrada | El gasto fijo sigue, sin categoría: los siguientes entran en Por revisar. Si se borra la tarjeta, sigue sin tarjeta. |

## Todavía no cobrado

| Regla | Detalle |
|---|---|
| Qué es | Un pago (fijo o no) con fecha posterior a hoy en hora de Madrid, y los gastos fijos que tocan en un mes que no ha llegado o en un día de este que falta. |
| No suma | Ni en el total, ni en tarjetas, categorías, comparación, buscador ni avisos. Al llegar su día cuenta solo, sin hacer nada. |
| Dónde sale | `GET /api/month` los da aparte: `upcoming` (los de `id: null` aún no están apuntados y llevan `fixedId`) y `upcomingTotalCents`. Se ven en Historial. |
| Avanzar de mes | Siempre se puede pasar al mes que viene, aunque esté vacío, y hasta el último con pagos si es más tarde (`latest`). |

## Buscar, comparar y descargar

| Regla | Detalle | Dónde |
|---|---|---|
| Secciones | Inicio, Historial, Comparar y Presupuesto se cambian desde la barra de abajo, sin apilarse. El mes elegido vale en Inicio, Historial y Presupuesto. | `nav.js` (`tab`), `view` en `inicio.js` |
| Volver | La lista sigue por donde iba y el Historial conserva el filtro. | `restoreScroll()` en `nav.js`, `kept` en `historial.js` |
| Presupuesto sin guardar | La barra se cambia por **Guardar** y **Descartar** hasta decidir. | `presupuesto.js` |
| Buscar | Por comercio, nombre de Apple Pay, concepto, categoría, tarjeta o importe, en todos los meses; sin distinguir acentos ni mayúsculas. | `/api/search` |
| Comparar | `previous` trae el mes anterior: en el mes actual, solo lo gastado hasta el mismo día (`sameDay`, y cuál es en `day`); en uno pasado, el mes entero. Historial y Comparar no comparan el mes en marcha hasta el día 7. | `/api/month` |
| Cuadrar | Las tarjetas más "Sin tarjeta" (`noCardCents`) suman el total; las categorías más lo que está por revisar (`pendingCents`), también. | `/api/month` |
| Descargar | Todos los pagos en un CSV para Excel o Numbers. En el iPhone se ofrece compartirlo. | `/api/export` |

## Tarjetas y categorías

| Regla | Detalle |
|---|---|
| Tarjeta | Nombre (máx. 22), 4 dígitos obligatorios, nombre en Wallet opcional, uno de los 6 colores. Solo se guardan los 4 últimos dígitos. |
| Borrar tarjeta | Sus pagos se conservan sin tarjeta. |
| Categoría | Nombre (máx. 24), uno de los 26 iconos (`ICONS` en `src/categories.js`, que deben coincidir con `public/js/icons.js`) y un color `#RRGGBB` (se guarda en mayúsculas; los clientes ofrecen una gama de pasteles, pero el servidor no la impone); nuevas al final. |
| Orden de las categorías | Se cambia arrastrando en el Inicio y se guarda entero (`POST /api/categories/order` con todos los ids; incompleto, repetido o con ids ajenos se rechaza). Es el orden del Inicio, Ajustes › Categorías, Por revisar, Pago y Presupuesto. Nuevo gasto pone primero las más usadas en los últimos 90 días. |
| Borrar categoría | Sus pagos vuelven a Por revisar y se olvidan las reglas de comercio que apuntaban a ella. |

## Mes y presupuesto

| Regla | Detalle | Dónde |
|---|---|---|
| Mes | Se calcula en hora de Madrid. El servidor devuelve los pagos del mes, tarjetas, categorías, presupuesto y pendientes. Con `?tarjeta=` o `?categoria=` la lista de pagos viene filtrada (y su total en `chargesTotalCents`), pero los totales siguen siendo del mes entero. | `charges.js` |
| Totales | `totalCents` del mes; por tarjeta `spentCents`, `percentOfTotal` (redondeado, sobre la suma de lo que tiene gasto: con más devuelto que gastado es 0) y su reparto por categoría; por categoría `spentCents`, `leftCents` y su reparto por tarjeta. | `monthSummary()` en `charges.js` |
| "Tocan X al día" | `perDayCents` = lo que queda del tope de la categoría (`limitCents`, con el recorte) ÷ `daysLeft` (días que quedan del mes sin contar hoy), redondeado hacia abajo. Solo en el mes actual, con presupuesto, sin pasarse y si quedan días; si no, `null`. | `monthSummary()` en `charges.js` |
| Estado de la categoría | `state`: `over` (pasada), `near` (85 % o más), `ok`, o `null` sin presupuesto. Se calcula con su propio presupuesto: que otra se pase no la vacía. El Inicio enseña "20 € restantes" o "160 € de más". | `budgetState()` en `charges.js` |
| Presupuesto | Total mensual y uno por categoría. Cada mes tiene el suyo (tabla `budgets`); uno sin tocar copia el último anterior. La app manda el mes y `only: true`, que cambia solo ese; sin `only` (interruptor encendido, bienvenida y app de iPhone) vale también para los siguientes. Los anteriores nunca cambian. Sin mes, el actual. Las categorías y el ahorro se ajustan de 10 en 10 € o escribiéndolos; el total, escribiéndolo (en la bienvenida, también de 50 en 50 €); nunca por debajo de 0 ni por encima de 1.000.000 €. | `budget.js`, `presupuesto.js` |
| Recorte | En el mes en marcha, lo que se pasa en unas categorías (`plan.overCents`) y lo gastado sin categoría o en categorías sin presupuesto (`outsideCents`) lo cubre primero lo que no estaba asignado (`spareCents`) y después las demás, en proporción a lo que les queda y en euros enteros (`cuts`). Lo devuelto cuenta: en una categoría deja más sitio, y sin categoría o sin presupuesto se suma a lo no asignado. Lo que ya no se puede cubrir es `uncoveredCents`: 0 mientras al mes le quede algo. Cada categoría trae `cutCents` y `limitCents` (su tope real), con el que se calcula `perDayCents`; el nivel del recuadro no cambia. No se guarda: una devolución o un cambio de presupuesto lo deshace. | `cutPlan()` en `budget.js` |
| Categorías que terminan | `POST /api/categories/:id/end` { from } (este mes o el que viene) abre un descanso en `category_breaks`; `/restore` lo cierra (vuelve este mes) o, si aún no había empezado, lo quita. En los meses de descanso no sale, su presupuesto es 0 y no se elige (cuenta el mes de la fecha del gasto, no el de hoy), ni se sugiere ni recoge pagos solos (van a Por revisar, también los gastos fijos). Si tiene pagos de ese mes, sí sale. Los meses anteriores no cambian. | `activeIn()` en `categories.js` |
| Dinero para el mes y ahorro | Una sola cifra para todos: sueldo, paga o lo que se quiera gastar. El dinero (`incomeCents`) y el ahorro (`savingsCents`) van por meses en `budgets` (`category_id` −1 y −2). El de un mes es el que se vive en él: lo que se cobra del día 16 en adelante cuenta para el siguiente. `monthlyBudgetCents` = dinero − ahorro (más lo que sobró, si se sumó) y `unassignedCents` es lo que queda sin repartir (negativo si se ha repartido de más). Quien solo tenía un total guardado conserva esa cifra como dinero para el mes, con ahorro 0; la app de iPhone, que no manda `incomeCents` ni `savingsCents`, sigue igual. `users.payday` no es obligatorio: 1–31 (31 = último día) o 32, último día hábil (de lunes a viernes, sin Viernes Santo; no cuenta festivos autonómicos). | `applyBudgets()` en `budget.js`, `payday.js` |
| Empieza el mes | Los 7 primeros días, `/api/month` trae `monthStart: true` hasta que se contesta. No sale en el mes en que se creó la cuenta ni sin dinero puesto. Hoja "Empieza enero": **Sí, es el mismo** (`POST /api/month/same` { month }) o **No, cambiarlo**, que lleva a Presupuesto con la cifra nueva sin guardar. Guardar el presupuesto de ese mes también vale (`users.month_checked`). Si se cierra, queda una franja y sigue valiendo lo del mes anterior. El día 1 a las 10, un aviso. | `monthStarts()` en `budget.js`, `monthNotice()` en `notices.js` |
| Hojas que salen solas en Inicio | Una vez cada una y nunca dos a la vez, por orden: mes nuevo, ahorro, lo que sobró y activar los avisos. | `announce()` en `inicio.js` |
| Activar los avisos | Hoja "¿Te avisamos de tus pagos?" con **Activar avisos** y **Ahora no**, una vez por dispositivo. Solo si el dispositivo los admite, el servidor los tiene y no se han rechazado. El permiso se pide al tocar el botón: iOS no deja hacerlo de otra forma. La franja "Falta activar los avisos" abre la misma hoja. | `pushSheet()`, `push.js` |
| Apartar el ahorro | Desde el día de cobro (o el día 1, si no se ha puesto) y durante una semana, `/api/month` trae `savingsTurn` { month, cents, leftCents, today }: la hoja sale sola una vez y queda una franja en Inicio; quien tiene avisos recibe uno a las 10. `POST /api/savings` { month, cents } lo apunta en `savings`; otra cantidad vale solo para ese mes. `/api/savings/undo` lo deshace. `savedTotalCents` suma solo lo confirmado; cambiar después el ahorro de ese mes en Presupuesto cambia lo apartado. Dipper no mueve dinero. **Hasta que se confirma, el ahorro sigue contando como disponible**: `availableCents` = `monthlyBudgetCents` + ahorro sin apartar, y de ahí salen `leftCents`, la cifra grande de Inicio, el presupuesto de Comparar, lo que queda en el resumen semanal y lo que sobró del mes. El recorte lo sigue protegiendo: "recorta 20 €" sale igual, pero "mes agotado" solo cuando tampoco queda ese ahorro. | `availableOf()` en `savings.js` |
| Lo que sobra de un mes | Los 7 primeros días del mes, `/api/month` trae `leftover` { month, cents, pendingCount }: lo disponible del mes anterior (con el ahorro que no se apartó) menos lo gastado en él, en euros enteros. No sale si no sobró, si no tenía presupuesto ni pagos, o si la cuenta se creó con ese mes ya empezado. `POST /api/leftover` { month, choice } lo apunta en `leftovers`: `ahorro` (suma a `savedTotalCents`), `sumar` (aumenta el presupuesto de este mes, solo de este; `extraCents`, en `budgets` con `category_id` −3) o `nada`. La cifra la calcula el servidor y no cambia aunque después llegue un pago atrasado. `/api/leftover/undo` lo deshace. Al guardar el presupuesto, el total que se manda es el que se ve, con lo sumado dentro. | `leftover.js` |
| Repartir / Ajustar | `POST /api/budget/fit` devuelve el reparto que suma justo el objetivo, en euros enteros y en proporción a lo que tiene cada una (las de 0 siguen a 0; si todas lo están, a partes iguales). No guarda nada. Con `start: true`, el reparto de la bienvenida. | `fitBudget()` en `budget.js` |
| Pago repetido | Mismo comercio, importe y tarjeta en 10 minutos: el segundo lleva `repeatedOf`. No cuentan los gastos fijos. "No, son distintos" (`notRepeated`) lo recuerda en `charges.not_repeated`. | `markRepeated()` en `charges.js` |
| Deshacer un borrado | El pago pasa a `deleted_charges` y vuelve igual con `/restore`. A los 30 días se borra del todo (también con la cuenta). Si su categoría ya no existe, vuelve a Por revisar. | `remove()` y `restore()` en `charges.js` |
| Comparar meses | Hasta 12 meses, desde el primero con pagos o ahorro, con total, presupuesto de cada uno, el anterior y su reparto por categoría. El mes en marcha se compara hasta el mismo día. | `compare()` en `charges.js` |
| Comparar el ahorro | `saved` de cada mes = lo apartado (`savings`) + lo que sobró y se guardó (`leftovers`), o null si no se apuntó nada. Nunca se calcula restando los gastos al dinero del mes: un pago sin apuntar parecería ahorro. | `compare()` en `charges.js` |
| Ahorro de un mes pasado | `POST /api/savings/past` { month, cents }, hasta 12 meses atrás y solo si ese mes no tiene ahorro apuntado; 0 lo quita. Se guarda con `savings.planned_cents = -1`: suma en lo ahorrado, no cambia el presupuesto de aquel mes y se descuenta de lo que sobró de él, para no contarlo dos veces. | `savings.js` |
| Lo que queda | `leftCents` = presupuesto del mes − total. Es la cifra grande del Inicio: "te quedan" o "te has pasado". | `monthSummary()` en `charges.js` |

## Pago compartido

| Regla | Detalle | Dónde |
|---|---|---|
| Qué se guarda | `amount_cents` es lo que pagas al final y `shared_cents`, lo que te devuelven; lo que se pagó es la suma. Así todas las cifras (mes, presupuesto, avisos) cuentan solo tu parte sin tocar sus consultas. | `0023_pago_compartido.sql` |
| Cuándo cuenta | Desde que se marca, aunque aún no te lo hayan devuelto. | |
| Dónde se marca | Nuevo gasto, Pago y Por revisar, con la misma hoja (`sharedSheet`). Una devolución no se puede compartir. | `components.js` |
| Cada mes | El gasto fijo guarda también lo que te devuelven y lo repite en cada cobro. | `fixed.js` |
| Repetidos | Se comparan por lo que se pagó, no por lo que queda tras la resta. | `markRepeated()` |
| CSV | "Importe" es lo que pagas al final; "Pagado" y "Te devuelven" van en dos columnas al final. | `exportCsv()` |
| Por revisar | Elegir la categoría la marca; se guarda con el botón de abajo. Lo habitual viene ya marcado. | `por-revisar.js` |
