# Componentes

Piezas reutilizables de Dipper. Medidas en puntos (px CSS = pt de iOS). Colores y líneas por su
token de [`DISENO.md`](../DISENO.md). La columna **Código** dice dónde vive hoy en la PWA.

## Índice

- [Estructura de pantalla](#estructura-de-pantalla)
- [Botones](#botones)
- [Campos de texto](#campos-de-texto)
- [Fichas](#fichas)
- [Pastillas](#pastillas)
- [Tarjeta de pago](#tarjeta-de-pago)
- [Recuadro con líquido](#recuadro-con-líquido)
- [Cajas y filas](#cajas-y-filas)
- [Listas](#listas)
- [Editor de nombre de comercio](#editor-de-nombre-de-comercio)
- [Indicadores](#indicadores)
- [Hojas y avisos](#hojas-y-avisos)
- [Entrada de datos](#entrada-de-datos)
- [Decoración](#decoración)
- [Animaciones](#animaciones)

---

Etiquetas de sección (13/700 `--muted`): clase `.label`.

## Estructura de pantalla

| Pieza | Especificación | Código |
|---|---|---|
| **Pantalla** | Fondo `--bg`. Márgenes laterales 20. Arriba: zona segura. Abajo: `max(16, zona segura)`. Columna flexible. **Sin scroll** salvo Historial, Comparar y la lista de Presupuesto: lo que no cabe se recorta (ver *Lista de movimientos*). Ancho máximo 480. **Solo vertical**: `orientation: portrait` en el manifiesto y, en horizontal en un móvil (alto ≤ 500), un aviso a pantalla completa "Gira el móvil. Dipper se usa en vertical." (`#rotate`). En Swift: bloquear la orientación a vertical en el proyecto. | `.screen` |
| **Barra superior** | Alto 44. Tres huecos: izquierda (volver/cerrar), título **centrado en la pantalla** (20/800, interletra −0,3) y derecha (botón redondo de 44, pastilla o hueco vacío de 44). En las secciones no hay volver: el título o el *selector de mes* va a la izquierda. | `.topbar`, título `.title` |
| **Barra de secciones** | Fija abajo y a 8 de los lados: pastilla blanca de 64 (58 en móviles bajos o estrechos) con borde `--line` y, a 8, el + lima, redondo y del mismo alto. En la pastilla, Inicio, Historial, Comparar y Presupuesto con su icono de 24; la activa va dentro de una burbuja de color con borde `--line` (`.tab-luz`: Inicio lila, Historial amarilla, Comparar azul, Presupuesto menta) con icono y nombre 15/800 en tinta. Las demás no enseñan el nombre, pero lo llevan en `aria-label`. Al cambiar de sección la burbuja se desliza. Va dentro de cada sección, así que los detalles y las hojas la tapan. Tocar la activa sube arriba. En Swift: barra propia sobre un contenedor de secciones, no la del sistema. | `tabBar(active, onAgain)`, `.tabs` |
| **Selector de mes** | ‹ Octubre › siempre arriba a la izquierda. Otro año: "Oct 2025". La flecha siguiente se apaga (25 %) en el último mes. | `monthNav(onStep)` |
| **Botón volver / cerrar** | 44×44 sin fondo, desplazado −12 a la izquierda para alinear el icono. `ICON.back` (22, trazo 2,6) o `ICON.close` (24) en pantallas que suben desde abajo. Vuelve a la pantalla anterior; si no hay, a la indicada. | `.icon-btn` + `data-back` |
| **Navegación** | Avanzar: la nueva entra desde la derecha y la de debajo se desplaza −30 % y se oscurece un 8 % (capa negra `.shade`, no un filtro). Volver: al revés. Pantallas *sheet*: suben desde abajo y la de debajo se encoge al 94 %. Entrar o salir de la cuenta: fundido. 420 ms, curva `cubic-bezier(.32,.72,0,1)`. Gesto de volver desde el borde izquierdo (24 px): se completa al pasar el 35 % o con velocidad, y al soltar dura 160–320 ms según lo rápido del dedo. | `nav.js` |

## Botones

| Pieza | Especificación | Código |
|---|---|---|
| **Botón ancho** | Ancho completo, alto 56, radio 28, borde `--line`, letra 18/800. Variantes: **lima** (acción principal), **blanco** (secundaria), **oscuro** (`--ink`, texto `--on-ink`; "Entrar"). Desactivado: fondo `--line-soft`, texto `--faint`. Ocupado: opacidad 0,6 y no se puede tocar. Nunca se cambian sus medidas. | `.btn`, `.btn-lima/-white/-dark` |
| **Botón redondo** | 44×44, blanco, borde `--line`, icono 20. **Pequeño** 30×30 con icono 14 (junto a un texto). **Punteado** con borde `--line-dash` (Ajustes y papelera). | `.round-btn`, `.sm`, `.dash` |
| **Papelera con confirmación** | Botón redondo punteado con `ICON.trash`. Primer toque: relleno `--danger`, icono blanco y punteado `#E8928C`, y si hay sitio un aviso en `--danger` ("Toca otra vez la papelera para borrar…"). Segundo toque: borra. | `.round-btn.dash.danger` + `.hint-danger` |
| **Enlace subrayado** | Texto 14–16/800 subrayado, sin fondo ("Olvidé mi contraseña", "Saltar", "Deshacer", "Crear cuenta"). | `.link-u` |
| **Al pulsar** | Todo lo tocable se encoge a 0,96 al pulsar y rebota al soltar (`cubic-bezier(.3,1.6,.5,1)`, 400 ms). | `[data-press]`, `.btn`, `.round-btn` |
| **Botón + flotante** | Círculo lima de 64 (o 7,6 % del alto de pantalla si es menor), borde `--line`, `ICON.plus` a 28. Abre Nuevo gasto. | Inicio |

## Campos de texto

| Pieza | Especificación | Código |
|---|---|---|
| **Campo con icono** | Alto 54, radio 16, blanco, borde `--line`. Icono de 20 en `--muted` a la izquierda, texto 17/600, placeholder en `--faint`. Con el foco: contorno de 2 en `--ink`. Variante con botón "Mostrar/Ocultar" a la derecha para contraseñas. | `.field`, `.field.has-btn` |
| **Campo con etiqueta** | Etiqueta 13/700 `--muted` encima (margen 6), campo de 48 de alto, radio 16, y opcionalmente una ayuda debajo (13/500 `--muted`). Usado en los formularios de tarjeta y categoría. | `.label` + `.input` |

## Fichas

| Pieza | Especificación | Código |
|---|---|---|
| **Ficha** | Pastilla de 44 de alto, radio 99, padding 0 14, letra 14/700, blanca con borde `--line`. **Elegida**: borde `--ink` y se rellena del color que toque (categoría o lima). | `.chip`, `.on` |
| **Rejilla de fichas** | Dos columnas iguales con hueco 8. Fichas de 44 con icono de 18 y nombre, alineados a la izquierda. Para elegir categoría en Comercios recordados. | `.chips-fill`, `categoryChip()` |
| **Hoja de categorías** | Dos columnas de recuadros de 58, radio 20 y hueco 9: círculo de 34 del color de la categoría y nombre 15,5/700. La elegida, pintada de su color con anillo de tinta; la última, "Nueva" punteada. | `categorySheet()`, `.tejas` |
| **Recuadros de Por revisar** | Los de la hoja de categorías, en la pantalla: de 54 a 88 de alto según el sitio. La propuesta lleva encima la pastilla de tinta "Lo habitual" 12/800. | `categoryTiles()`, `.tejas` |
| **Tramos** | Barra de 7 de alto partida en tantos tramos como pagos, hueco 6: en tinta los vistos y el actual; el resto, `--track`. | `.tramos` |
| **Hoja del importe** | "¿Cuánto ha sido?", importe grande, teclado con cuentas y "Listo". En Pago y Por revisar. | `amountSheet()` |
| **Ficha de comercio** | Ficha con un punto de 8 del color de la categoría del comercio a la izquierda. Elegida: fondo del color de la categoría y punto en `--ink`. | `merchantEditor` |
| **Recuadro para elegir categoría** | Como los de Inicio, a dos columnas con hueco 10 (92 de alto como poco; si no caben, se deslizan): radio 20, líquido de su color, icono en círculo de su color aclarado (`--circulo`) y nombre 15/700 arriba; abajo, "te quedarán" 13/600 y la cifra 24/800. Si se pasa, "te pasarás" va en pastilla `--ink`. Al tocarla se elige y sale abajo el botón de guardar. Marcada: anillo de 2 en `--bg` + 2,5 en `--ink`. | `.elegir`: Nuevo gasto |
| **Ficha de tarjeta** | De 128 a 190 de ancho según el nombre, 56 de alto, radio 16, borde `--line` (o `#6A6A74` si es negra), fondo del color de la tarjeta. Nombre 15/800 y "···· 1234" 12/600 con interletra 1,2. No elegida: igual, sin atenuar. Elegida: anillo de 2 en `--bg` + 2 en `--ink`. Opcionalmente termina con **Efectivo / Otros** (blanca). Fila con deslizamiento horizontal. En la hoja "¿Con qué has pagado?" (Nuevo gasto y Pago) van de dos en dos, la usada primero. | `cardChips()`, `cardSheet()` |

## Pastillas

Etiquetas redondeadas (radio 99) que informan o cambian de estado. No son fichas para elegir.

| Uso | Especificación |
|---|---|
| Gasto de la tarjeta (abanico del Inicio) | 15/800, padding 4 10, blanca; en el abanico plegado solo la de delante |
| Pasado de presupuesto (recuadro de categoría) | 12/800, fondo `--ink`, texto `#FFC2A1`: "+23 €" |
| "quedan X €" (detalle de categoría) | 14/700, fondo `--ink`, texto blanco |
| Activar / Activado (Face ID en Ajustes) | 13/800, padding 5 11, borde `--line`; blanca o lima |
| Sin repartir / Todo repartido / Te pasas (Presupuesto) | Texto 15/800; "Te pasas", en pastilla `#FFC2A1`. En la bienvenida, *Cuadre del reparto* |
| Apple Pay activo (detalle de tarjeta) | 13/700, blanca, con `ICON.check` 14 |
| Fecha, tarjeta, Cada mes y Devolución (Nuevo gasto) | Ficha de 58 de alto y radio 20, con el icono de 20 sobre el nombre 13/700; las cuatro en una línea, con una raya `--line-soft` entre las dos primeras y las dos últimas (`.datos`). Encendidas: Cada mes `#CDB6FF`, Devolución `#98EBC6` y borde `--ink` |

## Tarjeta de pago

Dibujo común: fondo del color de la tarjeta (uno de los 6 de `CARD_COLORS`), texto en su color de
contraste, borde `--line` (negra: `#6A6A74`). Arriba: nombre + dos círculos solapados (uno hueco y
otro relleno, en el color del texto). Abajo: un chip (rectángulo hueco) y "···· 1234".

| Tamaño | Especificación | Código |
|---|---|---|
| **Abanico (Inicio)** | 204 de ancho, alto `min(120, 14 % de pantalla)`, radio 20, padding 14. Nombre 17/800, círculos 18, chip 26×19, dígitos 14/600. Pastilla de gasto abajo a la derecha. | `inicio.js` |
| **Grande (detalle y formulario)** | Ancho completo, alto 164 (`min(164, 16 %)` en el formulario), radio 28, padding 16 18. Dos círculos decorativos de luz (blanco al 22–28 %) y sombra (tinta al 7–8 %). Nombre 24–26/800, círculos 24, chip 36×26, dígitos 24/700 con interletra 3. Al abrir el detalle entra con rebote y un giro de −3°. | `ver-tarjeta.js`, `tarjeta-form.js` |

**Comportamiento del abanico:** plegadas, la de más gasto del mes va a la izquierda y delante y las
demás asoman por la derecha repartidas hasta el borde (mínimo 26 cada una), con sombra
`6px 0 12px rgba(27,27,31,.14)`. Con dos tarjetas, los textos de la de detrás se corren a la parte que
asoma; con más no caben y se ocultan hasta desplegarlas, para que nunca se lean a medias. El primer toque las despliega en una fila deslizable (hueco 12, se
encajan de una en una); desplegadas, tocar una abre su detalle; tocar fuera las pliega. La animación
es escalonada (35 ms por tarjeta, 600 ms, curva con rebote). Sin tarjetas: hueco punteado "Añadir tu
primera tarjeta".

## Recuadro con líquido

Recuadro blanco que se **llena desde abajo con el color de la categoría** según lo gastado frente al
presupuesto (tope 100 %), con una ola en el borde superior del líquido que se mueve en horizontal.
El líquido sube al aparecer (900 ms).

| Uso | Especificación | Código |
|---|---|---|
| **Categoría del Inicio** | Rejilla de 2 columnas, hueco 8, padding 13 10 8 (el icono respira arriba), filas de mínimo 84 que reparten el alto libre. Radio 20, borde `--line-soft`. Arriba a la izquierda el icono de categoría (18, tinta) dentro de un círculo de 32 de su color aclarado (`--circulo`: siempre más claro que el líquido, y así tiene color aunque esté vacía) y a la derecha la pastilla "+X €" si se pasa; abajo, nombre 15/700, importe 25/800 y "de 380" 13/600 en `--muted`. Si se pasa: pastilla "+X €" y el recuadro tiembla cada 7 s. El líquido marca exactamente lo gastado. Sin gasto, la ola queda en la franja de debajo del importe. | `inicio.js` |
| **Categorías apiladas (más de 6)** | Con 7 o más categorías los recuadros **no se encogen**: mantienen el alto que tienen con 6. Se solapan (cada fila asoma por debajo de la anterior, dejando ver al menos 52 de alto: el nombre y el importe, con lo pasado ("+75 €") al lado; la de arriba queda por encima y con sombra) y caben en el mismo hueco. Cerradas, cada fila está colocada donde se ve (filas de rejilla más juntas), nunca desplazada con `translate`: el iPhone deja sin pintar el texto de lo que cree fuera del hueco. **Tocarlos** los abre (el primer toque solo abre, 600 ms con rebote y 35 ms de retraso por fila) en la rejilla normal con scroll; con la rejilla abierta se pueden reordenar mantenido pulsado, y tocar un recuadro abre su categoría. **Tocar fuera** los vuelve a apilar. Abrir las tarjetas pliega las categorías y al revés. Apiladas y cerradas, mantener pulsado no reordena. Si hay tantas filas que no caben ni con 66, las últimas quedan fuera hasta abrir. | `inicio.js` (`layoutTiles`, `setTilesOpen`) |
| **Cabecera de categoría** | Ancho completo, alto 164, radio 28. Icono 34, importe 64/800 + "€" 30/700, "de 380 € este mes" 16/700, pastilla "quedan X €". | `ver-categoria.js` |
| **Vista previa de categoría** | Como la cabecera, alto `min(164, 16 %)`, líquido al 62 % fijo; nombre 30/800 (o "Nombre" al 45 % si está vacío). | `categoria-form.js` |
| **Su parte de cada categoría** | 112×96, radio 20, en fila deslizable. Nombre 13/700 e importe 22/800. Líquido = gasto con esa tarjeta frente al presupuesto. | `ver-tarjeta.js` |

## Cajas y filas

| Pieza | Especificación | Código |
|---|---|---|
| **Caja** | Blanca, borde `--line`, radio 24. Base de filas, tarjetas de contenido y paneles. | `.card-box` |
| **Filas agrupadas** | Una caja `.card-box` con filas de 56 (padding 8 14) y separador `--line-soft`. En Ajustes: círculo de 40 con icono de 20, título 16/700, subtítulo 13/500 `--muted` y al final `ICON.chevron` o una pastilla. En Pago: círculo de 38, etiqueta 13/600 `--muted` sobre el dato 17/700 (`.dato`). | `.grupo`, `.dato` |
| **Caja de cuenta** | Caja con radio 28: tres bolitas de color + nombre 22/800 y correo 14/500. | `ajustes.js` |
| **Fila de categoría (Ajustes)** | Caja: círculo de 40 con el icono de la categoría, nombre 16/700, `ICON.chevron`. | `categorias.js` |
| **Fila de categoría (Presupuesto)** | En filas agrupadas: círculo de 38 con icono, nombre 16/700 con una barrita de 6 debajo (gastado ÷ tope, de su color; `--danger` si se pasa) e importe 18/800, con "te pasas 25 €" 13/700 debajo. Abre la *Hoja de pasos*. | `presupuesto.js` |
| **Barra de reparto** | Alto 34, hueco 3, tramos de radio 9 con borde `--line-soft`, del mismo color que el círculo de su fila (también en oscuro, sin apagarlo), 7 de ancho como poco. Al cambiar, los tramos se estiran o encogen hasta su sitio. | `.reparto [data-bar]` |
| **Hoja "¿Hasta cuándo?"** | Como la hoja de pasos, de mes en mes: "3 meses" 42/800, "Último cobro" y su fecha, botón lima con lo elegido, **Sin límite** y, si ya estaba puesto, **No repetir**. | `limitSheet()` |
| **Caja punteada** | Lo que aún no cuenta: "Todavía no cobrado" y "Pendiente de enviar". Fila agrupada con borde punteado, importe en `--muted`. "Todavía no cobrado" lleva su total junto al título. | `dashedList()`, `upcomingList()` |
| **Pastilla de comparación** | 15/800 sobre menta si es menos o igual y melocotón si es más; al lado, con qué se compara 15/600 `--muted`. En Historial; sola (14), en cada categoría de Comparar. | `compareParts()`, `drawCompare()`, `.diferencia` |
| **Dos cifras** | Dos botones iguales de radio 20 con su nombre 14/700 y la cifra 32/800, que baja de tamaño si es larga. El elegido, en su color (lila gasto, menta ahorro). "Sin apuntar" en 20. En Comparar. | `.dos` en `comparar.js` |
| **Barra por categorías** | En la gráfica de Comparar, la barra del mes elegido se divide en un tramo por categoría, con su color y de lo que pesa, el mayor arriba; separados 1,5 px y de 3 como poco. Las demás, lisas. Viendo el ahorro, lisa en menta. Todas con radio 18, así que ninguna baja de 36: desde 50 de alto son proporcionales y por debajo se aprietan entre 36 y 50, sin perder el orden. | `split()` en `comparar.js`, `.barra-cats` |
| **Caja de conclusión** | Caja de radio 20 con el círculo de la categoría que más pesa, la conclusión 17/800 y el porqué 14/500 `--muted`. En Comparar. | `conclusion()`, `[data-why]` en `comparar.js` |
| **Barra de mes** | La cifra, una barra de hasta 148 con radio 18, el mes y, en el actual, "hasta hoy". Lila si es la elegida, apagada si no, punteada si es la media o está vacía, con borde lila de 2 si es con la que se compara. Ancho: el mismo para todas, 84 como mucho. | `.mes` en `comparar.js` |
| **Hoja de pasos** | Icono de 40 y nombre 28/800; − y + de 58 con la cifra 62/800 en medio (tocarla abre el teclado), dos líneas 15/600 y "Listo". | `stepSheet()` en `presupuesto.js` |
| **Hoja de importe** | Hoja con título (y círculo de la categoría), *Importe grande* "al mes" con lo que hay ahora en gris, *Teclado numérico* sin decimales (máx. 6 cifras) y **Listo**. Lo escrito sustituye al importe; sin escribir no cambia nada. | `askAmount()` |
| **Cuadre del reparto (bienvenida)** | "Para gastar 912 €" 15/700 y pastilla de 36: "Todo repartido", "Quedan 40 € · Repartir" (menta) o "Te pasas 40 € · Ajustar" (melocotón). | `.cuadre` |
| **Día de cobro** | Ficha punteada con calendario y el selector del sistema encima: "¿Qué día cobras?", "Cobro el día 28", "Cobro a fin de mes" o "Cobro el último día hábil". | `paydayChip()` |
| **Día de un gasto fijo** | La misma ficha: "Se paga el día 5" o "Se paga a fin de mes". | `dayChip()` |
| **Hoja del ahorro** | "¡Hoy cobras!" (o "Tu ahorro de enero"): cuánto apartar y cuánto queda; **Ya los he apartado** (lima), **Esta vez, otra cantidad** (blanco, abre la *Hoja de importe*) y "Luego". Después, franja "300 € apartados para ahorro · Deshacer". | `savingsSheet()` |
| **Hoja de lo que sobra** | "Te sobraron 120 € en diciembre", "¿Qué quieres hacer con ellos?" (y cuántos pagos faltan por revisar, si los hay): **Guardarlos como ahorro** (lima), **Sumarlos a enero** (blanco) y **Dejarlo así** (enlace). Después, franja con **Deshacer**. | `leftoverSheet()` |
| **Hoja de mes nuevo** | "Empieza enero", "¿Tienes el mismo dinero para este mes?", la cifra 62/800 y, si hay ahorro, "300 € para ahorro y 1.700 € para gastar": **Sí, es el mismo** (lima) y **No, cambiarlo** (blanco, abre la *Hoja de importe*). | `monthSheet()` |
| **Actualizando** | Tapa toda la app: bolitas de 40, "Actualizando Dipper…" 28/800 y una frase, en el centro. Si falla, abajo **Volver a intentar** (lima) y **Seguir sin actualizar** (blanco). Si se está escribiendo, la franja oscura de *Deshacer* arriba: "Hay una versión nueva · Actualizar". | `actualizar.js` |
| **Hoja de avisos** | "¿Te avisamos de tus pagos?": **Activar avisos** (lima, pide el permiso) y **Ahora no** (blanco). | `pushSheet()` |
| **Franja de deshacer** | Pastilla `--ink` de 52 de alto, a 20 de los lados y 12 por encima de la barra: texto 15/700 y **Deshacer** subrayado. 6 s; sigue al cambiar de pantalla. Deslizándola hacia abajo se quita antes (20 px o un tirón rápido); si no llega, vuelve a su sitio. | `undoBar()`, `deleteCharge()` |
| **Estado de Apple Pay** | Recuadro punteado con un círculo de color, título y detalle: "Conectado · Último pago recibido: hoy · 17:03" (lima, check), "Fallo del atajo" con el motivo (melocotón, `!`), "El atajo llega, falta un pago" (mostaza, reloj), "Hace 6 días que no llega nada" (mostaza, `!`) o "Esperando tu primer pago" (celeste, reloj). Se comprueba solo cada 5 s mientras está a la vista. | `connectionBox()` en `applepay.js` |
| **Fila de presupuesto** | Caja de 58 y radio 20: círculo de 36 con icono, nombre 16/700, − importe + con botones de 44. El importe, con subrayado punteado (`.toca`), como toda cifra que se escribe al tocarla. En la bienvenida; los gastos fijos usan la misma fila (`.fila-dinero`) con el día debajo y un círculo de 26 para marcarlos. | `budgetRow()` |
| **Recuadro de categoría (bienvenida)** | Como los del Inicio, sin "de X €"; elegido, con doble anillo. | `tile()` en `onboarding.js` |
| **Caja con icono** | Círculo, título 17/800 y texto 14/500; a la derecha, un importe o un interruptor. Punteada si es una ayuda. | `infoBox()` en `onboarding.js` |
| **Guía de globos** | Capa que oscurece la pantalla salvo el elemento señalado (anillo blanco) y un globo (caja de radio 20) con título 19/800, texto 14/500, puntos de progreso, **Saltar** y pastilla lima **Siguiente / Entendido**. El globo va debajo del elemento si está en la mitad de arriba, si no encima. | `guidedTour()` |
| **Guía del atajo** | Caja de radio 28 (padding 16 18): arriba pastilla de la parte ("1 · Atajo DIPPER SEND" en `#FFC93C`, "2 · Automatización" en `#98EBC6`) y 8 puntos de progreso; título 24/800, texto 15/500 `--muted`; según el paso, el enlace enmascarado con **Copiar enlace**, el texto JSON con **Copiar texto** o **Abrir Atajos** (pastilla de 38). La navegación (Siguiente, atrás) la ponen quienes la usan. El paso se recuerda en el dispositivo. | `applePayGuide()` |
| **Paso numerado** | Caja: círculo de 34 con el número sobre un pastel (hecho: `--ink` con `ICON.check`), título 17/800, texto 14/500, y debajo un botón-pastilla de 38 (blanco; hecho: lima). Opcionalmente un recuadro punteado con el enlace enmascarado. | `applepay.js` |

## Listas

| Pieza | Especificación | Código |
|---|---|---|
| **Lista de movimientos** | Agrupada por día: título del grupo 13/700 `--muted` ("Hoy", "Ayer", "Lun 12 oct"), con el total del día a la derecha en Historial si hubo más de un pago, y una caja de radio 20 con las filas separadas por una línea de 1 px al 8 %. Fila: padding 10 14. Modo **categoría**: círculo de 40 del color de la categoría con su icono (sin categoría: círculo punteado con `ICON.alert`) y "Categoría · 18:42" (o "Categoría · fijo" si lo apuntó un gasto fijo). Modo **tarjeta**: punto de 10 del color de la tarjeta y "18:42 · ···· 1234". Comercio 16/700 cortado con "…", importe 17/800. Si el pago tiene concepto, ocupa el sitio del comercio y este va debajo (13/600 `--muted`). Tocar → Pago. | `movementGroups()` |
| **Corte con degradado** | Donde una lista con scroll se corta, los últimos 28 px se desvanecen, y solo por el lado en el que queda algo por ver. Nunca un corte liso. Sale solo en toda zona `.noscroll` o `[data-scroll]`; en la gráfica de Comparar, a los lados. | `cortes.js` |
| **Cuerpo que se desplaza** | En Historial, Comparar y Ajustes, entre la barra de arriba y la de abajo se desplaza solo el cuerpo; las barras no se mueven. Al llegar al tope se estira y vuelve con el elástico del iPhone, aunque quepa todo. Las demás listas también se estiran. En Swift: `ScrollView` normal, con las barras fuera. | `.cuerpo`, `scroller()` en `nav.js` |
| **Recorte sin scroll** | En pantallas sin scroll, se quitan filas del final hasta que todo cabe (mínimo una). Si se quita alguna, aparece "Ver todos ›" a la derecha del título Movimientos. | `fitMovements()`, `movementsHead()` |
| **Fila deslizable** | Deslizar a la izquierda aparta la fila 110 y deja ver dos botones redondos de 44: Editar (`ICON.edit`; abre una pantalla o llama a `onEdit`) y Borrar (papelera con confirmación). Se queda abierta si se pasa de la mitad; más allá tira con resistencia (÷3). Abrir una fila cierra las demás; tocar la fila abierta o fuera la cierra. Al borrar, la fila se va a la izquierda y las de debajo suben a su sitio (320 ms). El gesto vertical sigue siendo scroll. | `swipeRow()` |
| **Cuadrícula ordenable** | Mantener pulsada una pieza 350 ms (sin moverla más de 8) la levanta: escala 1,05 y sombra `0 14px 30px rgba(27,27,31,.18)`. Al arrastrarla, la pieza va al hueco más cercano y las demás se deslizan a su sitio nuevo con rebote (420 ms, `cubic-bezier(.3,1.35,.5,1)`), como los iconos del iPhone. Al soltar encaja con el mismo rebote y se guarda el orden. Un toque normal abre la pieza; soltar tras arrastrar no. Sin menú de enlace al mantener pulsado. | `makeReorderable()` |

## Editor de nombre de comercio

| Pieza | Especificación | Código |
|---|---|---|
| **Línea de Apple Pay** | "Apple Pay: CONSUM SDAD COOP 1234" en 12/600 `--faint`, debajo del nombre, siempre que el pago venga de Apple Pay. | `rawLine()` |
| **Editor** | Campo con "Listo" (alto 50), la línea de Apple Pay, una nota opcional ("Se cambia en todos los pagos de este comercio.") y la etiqueta "Tus comercios" con fichas de comercio. Hasta escribir se ven las más usadas; al escribir, las que contienen el texto (sin distinguir acentos ni mayúsculas). Tocar una ficha pone su nombre y propone su categoría. En pantallas sin scroll se quitan fichas hasta que cabe. Al abrir, el texto queda seleccionado. | `merchantEditor()` |

## Indicadores

| Pieza | Especificación | Código |
|---|---|---|
| **Barra de 20 segmentos** | 20 segmentos iguales de alto 14, hueco 3, radio 4. Encendidos en `--ink`, apagados al 14 %. Encendidos = gastado ÷ presupuesto × 20. | Inicio |
| **Fuerza de contraseña** | 4 segmentos de alto 8 y un texto 13/600 `--muted`. Puntos: ≥ 8 caracteres, un número, una mayúscula, ≥ 12 caracteres. Colores por nivel: `#FF6B4A`, `#FFC93C`, `#98EBC6`, `#CDF56B`. | `registro.js` |
| **Interruptor** | Pista de 44×26 con borde `--line`, bolita de 18 a 4 de cada lado, que salta con rebote. Apagado: pista vacía y bolita gris (`--line-dash`). Encendido: pista lima y bolita en tinta. Texto 14/700 a la derecha. `switchRow()`. | Por revisar, Presupuesto |
| **Contador ± (Bienvenida)** | Botones redondos con fondo `--bg`: 52 para el dinero del mes (paso 50 €) y 44 para cada categoría (paso 10 €), con − y + de trazo 2,6. Importe en el centro. Nunca baja de 0. **Tocar el importe** abre la *hoja de importe*. | `onboarding.js` |

## Hojas y avisos

| Pieza | Especificación | Código |
|---|---|---|
| **Hoja inferior** | Fondo oscurecido al 35 %. Hoja blanca con margen 8 a los lados y abajo, radio 30 arriba y 48 abajo (concéntrico con la pantalla del iPhone), padding 26 22. Sube con curva (500 ms) y se va hacia abajo al cerrarla (280 ms, `closeSheet()`). Título 28/800, texto 16/500 `--muted`, botones anchos. Tocar fuera o cambiar de pantalla la cierra. | `openSheet(título, texto)` → `{ bg, sheet, close }`; `.sheet-bg`, `.sheet` |
| **Hoja de categoría nueva** | Campo Nombre, fila deslizable con los 26 iconos, los 6 colores de partida y **Crear categoría**. Al crearla queda elegida en la pantalla de debajo. | `newCategorySheet()` |
| **Código de recuperación** | Hoja que pide la contraseña (no con Face ID), enseña el código `XXXX-XXXX-XXXX-XXXX` una sola vez en un recuadro punteado y ofrece **Copiar código** y **Ya lo he guardado**. | `recoverySheet()` en `ajustes.js` |
| **Recuadro de aviso** | Borde punteado `--line-dash`, radio 16–20, padding 12 14, icono de 20–22 a la izquierda y texto 14–16/600. | Apple Pay |
| **Nota vacía** | Recuadro punteado, radio 20, padding 16, texto 15/600 `--muted` centrado ("Todavía no hay pagos…"). | `emptyNote()` |
| **Error** | Texto 14/700 en `--danger`; ocupa sitio solo si hay mensaje. | `.error` |
| **Todo al día** | Caja de 120 con radio 40 y tres bolitas que se mueven, "Todo al día" 28/800, texto y botón "Volver al inicio". | Por revisar |

## Entrada de datos

| Pieza | Especificación | Código |
|---|---|---|
| **Importe grande** | "importe" 14/600 `--muted`, número `min(72, 8,6 %)`/800 con interletra −3 (gris al 28 % si está vacío), cursor parpadeante de 4 de ancho y "€" 34/700. | `bigAmount(etiqueta, extra)`: hoja de Presupuesto. En Nuevo gasto, centrado y hasta 108 (`.cifra`) |
| **Buscador** | Pastilla de 44 en la barra, que abre la lupa, con `ICON.search` y "Buscar en cualquier mes". Espera 250 ms tras escribir. | `historial.js` |
| **Comercios que coinciden** | Debajo del campo del comercio, sin mover lo demás: caja de radio 16 con hasta 3 comercios tuyos (punto del color de su categoría y nombre). Tocar uno lo escribe y elige su categoría. | `nuevo-gasto.js` |
| **Teclado numérico** | Rejilla 3×4 con hueco 8 que ocupa el alto libre (teclas de 44 como poco): 1–9, coma, 0 y borrar. Teclas blancas, radio 16, borde `--line`, 22/700. Máximo 6 cifras y 2 decimales; el importe se escribe con punto de miles; un solo separador. **Sin decimales** (Presupuesto): sin coma, el hueco queda vacío, y máximo 6 cifras. **Con cuentas** (Nuevo gasto): 4 columnas de teclas redondas de hasta 76, con ÷ × − + a la derecha en lila suave; primero se hacen × y ÷. | `keypad({ decimals, maxLength, ops })` y `cuentas.js`: Nuevo gasto y hoja de Presupuesto |
| **Selectores de icono y color** | Círculos de 44, siete por fila y repartidos de borde a borde (`.siete`). Elegido: anillo de 2 en el fondo + 2 en `--ink` (`.pick`). El color se enseña como se verá luego: en oscuro, su tono oscurecido (`.pick.tinte`). El séptimo hueco es un redondo punteado con flecha que abre y cierra el resto. Los colores de tarjeta son los 6 de `CARD_COLORS`; los de categoría, 6 de partida siempre visibles y, tras «Más colores», otros **35 pasteles distintos entre sí** (`PASTEL_COLORS`, cada uno con su nombre), siete por fila: rosas y rojos, naranjas y amarillos, verdes, azules, y lilas y neutros. La tinta se lee en todos (contraste mínimo 6:1). No hay selector libre: solo se elige de la gama. Un color que ya tenga la categoría y no esté en la gama (de una versión anterior) se sigue viendo y marcado. Los iconos de categoría son 26 (`CATEGORY_ICONS`). De serie se ven los 6 iconos y los 6 colores de siempre; el resto (y el selector libre) está tras los botones «Más iconos» y «Más colores» (de línea punteada, «Menos» para cerrar); un icono o color extra ya elegido se ve igualmente, y al editar una categoría que usa uno, su bloque se abre solo. | Formularios |

## Decoración

| Pieza | Especificación |
|---|---|
| **Bolitas** | Tres círculos solapados (−8) amarillo `#FFC93C`, rosa `#FFA8D2` y menta `#98EBC6` (en el Inicio, lila `#CDB6FF` en el centro), con anillo del color de fondo, que suben y bajan 3 de forma desfasada (1,6 s). Señal de "Dipper" en la cuenta, el registro y las pantallas de éxito. Componente `dots(tamaño)`. |
| **Olas de Entrar** | Cuatro capas de color (lila, rosa, menta, lima) que ocupan la mitad inferior, cada una con borde de semicírculos, que se mecen y se desplazan a distinto ritmo. |
| **Borde ondulado** | Semicírculos de radio 9 cada 22, el mismo patrón en las olas, el líquido de las categorías y el icono de la app. |

## Animaciones

| Nombre | Qué hace | Dónde |
|---|---|---|
| Pulsar | Escala 0,96 y rebote al soltar | Todo lo tocable |
| `stick` | Entra desde 0,9 y −10 con rebote (600 ms) | Tarjeta resuelta, Todo al día |
| `plop` / `pop` | Aparece desde 0,4 con rebote | Check de Nuevo gasto, check de un paso |
| `card-in` | Sube 40 y gira −3° al entrar (700 ms) | Tarjeta grande del detalle |
| `wob` | Tiembla ±1,2° cada 7 s | Categoría pasada de presupuesto |
| `rise` + `drift` | El líquido sube y su ola se desplaza | Recuadros con líquido |
| Olas a pantalla completa | Tres capas del color de la categoría con el borde ondulado suben y lo tapan todo (~0,5 s), asoma su icono y se van por arriba dejando ver la pantalla nueva (~0,6 s). Al volver, bajan | Abrir una categoría desde su recuadro (`data-ola`), gasto guardado. `waves()` en `olas.js` |
| Burbuja de la barra | Su borde de delante corre primero, el de atrás lo alcanza y se asienta con rebote (520 ms). Los iconos se apartan, el nombre asoma y el contenido entra desde ese lado. Si se toca otra a medio camino, sigue desde ahí | Barra de secciones (`slideTabs` en `nav.js`) |
| Entrada de Inicio | La barra se enciende segmento a segmento y los recuadros brotan uno a uno; al pasar de mes, todo entra desde ese lado | `enter()` en `inicio.js` |
| Cifra que cuenta | La cifra grande cuenta desde la última que se vio (650 ms) | Inicio, `countTo()` |
| Cambio suave | Lo que cambia en una pantalla abierta: las piezas se deslizan a su sitio, lo nuevo sube 12 px fundiéndose (420 ms), lo que se va se desvanece antes (130 ms). Las barras de Comparar cambian de alto y color sin volver a empezar. Al pasar de mes en Historial, todo entra desde ese lado, como en Inicio | Comparar, Historial, Ajustes y Presupuesto. `smooth()`, `appear()` y `enterFrom()` en `suave.js` |
| El + gira | El icono gira al pulsar | Botón + de la barra |
| `wig` | Las bolitas suben y bajan | Decoración |
| `blink` | Parpadeo del cursor | Importe de Nuevo gasto |

Con "Reducir movimiento" activado en iOS, no hay animaciones.
