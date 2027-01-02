# Guía de diseño de Dipper

Reglas para que todas las pantallas se vean como una sola app. Antes de añadir algo nuevo, se busca
aquí la pieza que ya existe y se reutiliza (en `public/style.css` y `public/js/components.js`).
Nada de controles con aspecto de iOS ni colores vivos de sistema.

## Colores

Todos los colores son variables de `public/style.css` con dos valores: el claro y el oscuro. El modo
se elige en Ajustes › Aspecto (Claro de partida, Oscuro o Automático); `js/aspecto.js` pone `data-oscuro` en `<html>`. Ninguna pantalla escribe un color de texto, fondo o línea a mano.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | `#F1EDF9` | `#17161C` | Fondo de todas las pantallas |
| `--surface` | `#FFFFFF` | `#232229` | Cajas, fichas, botones redondos, campos y hojas |
| `--surface-2` | `#FAF8FD` | `#1E1D24` | Fila de una caja al pulsarla |
| `--ink` | `#1B1B1F` | `#F4F1FA` | Texto, iconos y relleno del botón oscuro |
| `--on-ink` | `#FFFFFF` | `#17161C` | Texto e iconos sobre un relleno `--ink` |
| `--muted` | `#4F4966` | `#B9B3CB` | Texto secundario: subtítulos, etiquetas de sección, fechas |
| `--faint` | `#6B6485` | `#9A94AF` | Texto terciario: placeholders, "Apple Pay: …", botón desactivado |
| `--track` | tinta al 14 % | claro al 18 % | Segmentos y puntos apagados |
| `--tile` | `#FFFFFF` | `#232229` | Fondo de los recuadros con líquido |
| `--tinte` | su color | su tono oscurecido (luz 0,49, saturación 0,11 como mucho) | Tarjetas de pago (`paintCard()`), líquido (`.fill`) y selectores de color (`.pick.tinte`) |
| `--danger` | `#B3261E` | `#FF9C94` | Errores y textos de borrar. Nunca otro rojo |
| `--danger-fill` | `#B3261E` | `#B3261E` | Relleno de la papelera que espera el segundo toque |
| `--lima` | `#CDF56B` | `#CDF56B` | Acción principal (Confirmar, Guardar, +) e interruptor encendido |

- **Contraste**: todo texto pequeño llega a 4,5:1 sobre su fondo en los dos modos, y el de 24 px o más, a 3:1.
- **Tarjetas y recuadros con líquido**: en oscuro también son oscuros. Conservan su tono, oscurecido pero vivo, con la letra clara (5:1
  o más). El color se pasa en `--color`; nunca se pinta directamente. Los selectores de color
  enseñan ese mismo tono, para que lo elegido sea lo que luego se ve.
- **`.papel`**: los demás pasteles (iconos, fichas elegidas) y la lima se ven igual en los dos modos, así
  que dentro la tinta y las líneas son siempre las claras. Una pieza con fondo de color lleva la clase `.papel`
  (`.btn-lima`, las fichas y los `.ic-circle` con color ya se comportan así solos).

Los pasteles (`#FFC93C`, `#FFA8D2`, `#98EBC6`, `#CDB6FF`, `#A9D8FF`, `#FFC2A1`) son solo para
categorías, tarjetas y decoración. Las categorías tienen además otros 35 (`PASTEL_COLORS`): tonos distintos entre sí, nunca
escalas de uno mismo, y con la tinta a 6:1 o más. Los colores de tarjeta son los seis de `CARD_COLORS`.

## Líneas

Todas de **1,5 px**. Solo tres intensidades (en modo oscuro, las mismas en claro `rgba(244,241,250,…)`: .2, .1 y .42):

| Token | Valor | Uso |
|---|---|---|
| `--line` | `rgba(27,27,31,.22)` | Borde normal: tarjetas, fichas, campos, botones redondos |
| `--line-soft` | `rgba(27,27,31,.1)` | Separadores dentro de una tarjeta y recuadros de categoría del Inicio |
| `--line-dash` | `1.5px dashed rgba(27,27,31,.4)` | Punteado: añadir algo, Ajustes, papelera, "Por revisar" |

Excepciones: los puntos de color de 8–10 px llevan `1px solid rgba(27,27,31,.3)`, y los dibujos de
dentro de las tarjetas (chip, círculos) usan `currentColor`. Las tarjetas negras llevan borde `#6A6A74`.

## Esquinas

| Radio | Uso |
|---|---|
| `50%` | Botones redondos, puntos, iconos de categoría |
| `99px` | Fichas, pastillas y botones anchos |
| `16px` | Piezas pequeñas: fichas de tarjeta, campos de una línea, teclado |
| `20px` | Tarjetas de pago y recuadros de categoría |
| `24px` | Tarjetas blancas de contenido (`.card-box`) y filas de Ajustes |
| `28px` | Tarjeta grande de cabecera (detalle de tarjeta o de pago) y recuadro de "Todo al día" |
| `30px` / `48px` | Hojas: arriba / abajo, concéntricas con la pantalla del iPhone |

**La misma redondez siempre**, mida lo que mida la pieza:

- El radio va en px, nunca en %. Con % cada esquina usa el ancho en un sentido y el alto en el otro, y sale ovalada. `50%` solo en círculos
  (mismo ancho que alto); para una pastilla, `99px`.
- **Lado mínimo = 2 × radio.** Si dos esquinas no caben en un lado, el navegador las encoge. Una barra de radio 18 no baja de 36; un tramo de radio 9, de 18.
- **Una caja dentro de otra: radio de dentro = radio de fuera − hueco.** Así las dos curvas van paralelas.
- No estirar con `scaleX` o `scaleY` algo con esquinas: se deforman por el camino. Se anima el ancho o el alto de verdad, o una escala igual en los dos sentidos.

## Botones

- **Ancho** (`.btn`): 56 px de alto, radio 28, letra 18/800. Lima = acción principal, blanco = secundaria,
  oscuro = alternativa fuerte. Todos iguales: no se cambian tamaños con estilos en línea.
- **Redondo** (`.round-btn`): blanco, borde `--line`, icono de 20 px. Dos tamaños:
  - **44 px**: barra superior y acciones de una fila deslizada.
  - **30 px** (`.round-btn.sm`, icono 14 px): junto a un texto, p. ej. el lápiz del nombre del comercio.
- **Variantes del redondo**: `.dash` (borde punteado) para Ajustes y papelera; `.danger` (relleno
  `--danger`) cuando la papelera espera el segundo toque, que mantiene el punteado en rojo claro (`#E8928C`).
- **Zona de toque**: lo que se dibuja más pequeño (redondo de 30, `.link-u`, importes y enlaces con `.hit`) se toca
  unos 8–14 px más allá por cada lado. **Nada tocable baja de 44 px de alto real**, tampoco en un iPhone SE.
- **Excepción**: los botones − / + del presupuesto (58 en su hoja; 52 y 44 en la bienvenida; fondo `--bg`) son un contador, no acciones.

## Iconos

Un solo juego, en `ICON` (`public/js/dom.js`): trazo `currentColor`, extremos redondeados.
- 20 px con trazo 2,2 para iconos de acción y de lista.
- 22–24 px con trazo 2,6 para navegación: volver, cerrar, +.
- Un icono = un significado. Nunca dos dibujos para lo mismo ni el mismo dibujo para dos cosas.

Todos los iconos de la app están en `ICON`; ninguna pantalla dibuja los suyos. Para otro tamaño se
usa `iconSize(ICON.x, px)`, y el color lo pone el contenedor (`color:`), nunca el icono. Los iconos de
categoría son aparte, porque son datos que elige el usuario (`categoryIcon` en `public/js/icons.js`),
pero siguen la misma regla: color del contenedor (tinta por defecto, también dentro de su círculo de color).

| Significado | Icono |
|---|---|
| Editar | lápiz con línea interior (`ICON.edit`) |
| Borrar | papelera (`ICON.trash`) |
| Añadir / quitar | + y − (`ICON.plus`, `ICON.minus`) |
| Hecho | check (`ICON.check`) |
| Información / aviso | círculo con i (`ICON.info`) / con ! (`ICON.alert`, pago sin categoría) |
| Volver, mes anterior / mes siguiente | `ICON.back` / `ICON.forward` |
| Ir a otra pantalla (final de fila) | `ICON.chevron` |
| Cerrar | `ICON.close` |
| Secciones: Inicio / Historial / Comparar | casa (`ICON.home`) / lista (`ICON.list`) / barras (`ICON.bars`) |
| Ajustes / Presupuesto | engranaje (`ICON.gear`) / reguladores (`ICON.sliders`) |
| Tarjetas / Categorías | tarjeta con banda (`ICON.card`) / cuatro cuadros (`ICON.categories`) |
| Apple Pay / Face ID | móvil con onda (`ICON.applePay`) / marco de cara (`ICON.faceId`) |
| Contraseña / correo / nombre | `ICON.lock` / `ICON.mail` / `ICON.user` |
| Comercio / fecha / días que quedan | tienda (`ICON.store`) / calendario (`ICON.calendar`) / reloj (`ICON.clock`) |
| Código de recuperación / buscar | llave (`ICON.key`) / lupa (`ICON.search`) |
| Gasto fijo, cada mes / descargar | flechas en bucle (`ICON.repeat`) / flecha a una bandeja (`ICON.download`) |
| Aspecto | círculo medio relleno (`ICON.contrast`) |
| Borrar una cifra (teclado) | `ICON.keyDelete` |
| Multiplicar, dividir (teclado) | `ICON.times`, `ICON.divide` |
| Efectivo | `ICON.cash` |
| Devolución | `ICON.refund` |
| Pago compartido | `ICON.shared` |

## Espacios y posiciones

- **Margen lateral único: 20 px**, también para títulos, etiquetas y rótulos (sin sangrías sueltas de 4).
- El campo en el que se escribe queda siempre 16 px por encima del teclado (`teclado.js`). En una hoja sube la hoja entera, con su botón,
  y la pantalla de detrás no se mueve. Una hoja que se abre para escribir (Concepto, "¿Dónde ha sido?") aparece ya en su
  sitio, por encima del teclado, sin subir desde abajo: se enfoca con `writeIn()` en el mismo toque, con la hoja completa. En una pantalla, si el campo ya se ve, nada se mueve. Para enseñar un elemento de una lista se
  mueve la lista (`scrollBy`), nunca con `scrollIntoView`: en el iPhone sube la pantalla entera y esconde el campo.
- Escala: 8 entre piezas de un grupo · 12 entre cajas seguidas · 16 entre bloques de un formulario · 24 antes de un
  título de sección. En móviles de menos de 720 de alto, 8 en lugar de 12–16.
- **Secciones** (Inicio, Historial, Comparar, Presupuesto): barra con nombres abajo; título o ‹ mes › arriba a la **izquierda**;
  sin volver. **Detalles**: volver a la izquierda y título **centrado**. Nada importante vive solo detrás de un icono sin nombre.
- La acción principal va abajo, al alcance del pulgar. En los formularios de escribir (Entrar, Crear cuenta, Contraseña) va
  justo debajo del último campo, donde el teclado no la tapa.
- La papelera va a la izquierda de Confirmar o en la barra, nunca entre dos botones que se tocan a menudo.
- Lo peligroso (borrar la cuenta) queda al final de la pantalla, no fijo a la vista.
- Varias filas del mismo tema van en una sola caja con separadores (`.grupo`), no en una caja cada una.
- "Ver todos" acompaña al título de su lista, y solo si hay más de lo que se ve.
- En pantallas largas la barra se queda fija arriba (`.topbar.fija`).
- **Capas**: cada `.screen` va aislada (`isolation: isolate`), así que nada de una pantalla puede tapar una hoja, la
  guía o el aviso de Face ID. Las hojas se añaden a `#app`, nunca dentro de la pantalla.

## Patrones

- **Editar**: en la barra superior de un detalle, botón redondo de 44 con `ICON.edit`. Junto a un texto,
  redondo de 30. En una lista, se desliza la fila a la izquierda (Editar + Borrar).
- **Borrar**: siempre la papelera en botón redondo punteado (`.round-btn.dash`). Primer toque → se rellena
  de `--danger` con el punteado en rojo claro (y, si hay sitio, un aviso "Toca otra vez la papelera para
  borrar…"); segundo toque → borra.
- **Listas** (Ajustes › Tarjetas y Categorías): tocar una fila la abre; deslizarla a la izquierda deja ver
  Editar y Borrar (botones redondos de 44). Las filas que llevan a otra pantalla terminan en `ICON.chevron`.
- **Deshacer**: borrar un pago deja 6 s la franja oscura "Pago borrado · Deshacer" (y cambiarlo, "Cambiado · Deshacer"), 12 px por encima de la barra. Deslizándola hacia abajo se quita antes. Ninguna hoja
  sale sola mientras se ve.
- **Importes**: siempre "lo que queda" antes que lo gastado, y lo que sobra con palabras ("551 € de más", nunca "+551 €"). En
  redondo salvo por debajo de 10 € ("0,50 €"); al confirmar, siempre con dos decimales ("12,50 €").
- **Pasarse del reparto** va en melocotón (`#FFC2A1`), nunca en tomate, y con un botón que lo arregla.
- **Añadir**: recuadro con borde punteado y `ICON.plus` + texto ("Añadir tarjeta").
- **Crear sin salir**: donde se elige categoría, la última ficha es **+ Nueva** (punteada) y abre una hoja.
- **Hojas**: 8 px de margen a los lados y abajo. Se cierran tocando fuera y al cambiar de pantalla.
- **Listas largas de Ajustes**: por grupos con etiqueta (`.label`), nunca una tira de filas sin separar.
- **Zoom**: se puede ampliar con dos dedos. No se bloquea.
- **Teclado**: toda fila o cifra que hace de botón lleva `role="button"` y `tabindex="0"`; Intro y espacio la pulsan.
- **Interruptor**: pista blanca con borde, encendido en lima.

- **Nada tapado**: una pantalla con el botón abajo crece y se desliza si no cabe; el botón nunca se monta sobre un campo.
- **Pantalla vacía**: sin contadores a cero ni instrucciones que no aplican. El aviso empieza a la altura de la primera fila.
- **Elegido y sin elegir**: lo elegido lleva anillo o borde de tinta. Lo demás no se atenúa, para que se siga leyendo.
- **Los cortes se desvanecen**: una lista que sigue por debajo de una barra o de un borde nunca se corta en seco; sus últimos 28 px se degradan (`cortes.js`).
- **El tope es elástico**: una lista que llega al final se estira y vuelve, como en las apps de Apple, y las barras se quedan quietas. Nunca `overscroll-behavior: none` en algo que se desplaza.

## Movimiento

- Solo se animan `transform`, `translate`, `scale`, `rotate` y `opacity`: los mueve la GPU a los hercios de la pantalla.
  Nada de animar `left`, `top`, `margin`, `width`, `filter`, `box-shadow` ni `background-position`: obligan a repintar.
  Excepciones puntuales: cambios de color de 0,2–0,35 s, el nivel del líquido al cambiar de valor, el alto de las
  barras de Comparar, el ancho de los tramos de Presupuesto y la guía de globos.
- **Nada salta**: si algo cambia en una pantalla que ya se ve, lo que estaba se desliza a su sitio, lo que aparece sube 12 px
  fundiéndose (420 ms), lo que se va se desvanece antes (130 ms) y una cifra grande cuenta hasta la nueva (`suave.js`).
- Para recolocar una lista se cambia el sitio de una vez y cada fila se anima desde donde estaba.
- Lo que sigue al dedo va sin transición; al soltar, termina a la velocidad del gesto.
- Las animaciones de entrada se lanzan con la pantalla ya puesta: sobre algo aún sin colocar se quedan en el primer fotograma.
- Si algo tapa la pantalla con dos animaciones seguidas, su posición de reposo es tapando: entre una y otra el iPhone puede
  soltar un fotograma.
- Con "Reducir movimiento" del iPhone no hay animaciones.

## Texto

Bricolage Grotesque. Pesos: 800 títulos, importes y botones · 700 etiquetas y fichas · 600 datos
secundarios · 500 párrafos. Tamaños: 12 (notas) · 13 (etiquetas) · 14–15 (secundario) · 16–17 (texto y
nombres) · 18 (botones anchos) · 20 (título de pantalla) · 28 (titular) y los importes grandes de cada
pantalla, que vienen del diseño original.

- **Se entiende a la primera**: frases completas y con palabras de la calle, como se lo dirías a alguien. "Aquí puedes gastar 58 € como
  mucho", no "aquí, hasta 58 €". Nada de "tope", "margen", "aire", "asignar" ni "colocar" un pago.
- Ninguna línea acaba en una palabra suelta (`text-wrap: pretty`; `balance` en los avisos centrados).
- Un mes suelto, como etiqueta, va con mayúscula ("Enero", "Ene"); dentro de una frase, en minúscula ("más que en enero").
- Los importes negativos llevan el signo menos (−), no un guion.
