# Pantallas

Las 21 pantallas de Dipper. Cada una sigue la misma plantilla: para qué sirve, qué muestra, qué se
puede hacer, de dónde saca los datos y qué reglas tiene. Las piezas citadas están en
[`componentes.md`](componentes.md) y las reglas largas en [`flujos.md`](flujos.md).

Regla común: **ninguna pantalla tiene scroll** salvo las listas largas (Historial,
 Comparar, Presupuesto, Ajustes, Gastos fijos y Comercios recordados). Se comprueba a 402×778
(iPhone sin barras) y a 375×667, en modo claro y oscuro, midiendo que nada se solape ni se corte.

## Mapa

Cuatro **secciones** con nombre en la *barra de secciones*, siempre abajo: **Inicio · Historial · (+) · Comparar ·
Presupuesto**. Entre ellas no se desliza ni se apila: la barra se queda quieta y cambia el contenido. El mes elegido se
conserva de una a otra (Comparar tiene el suyo en la gráfica); tocar **Inicio** estando en Inicio vuelve al mes en marcha.
Todo lo demás es detalle: entra desde la derecha, tapa la barra, lleva volver y, al volver, la lista sigue donde estaba.

```mermaid
flowchart LR
    E[Entrar] --> I[Inicio]
    E --> R[Crear cuenta] --> AP[Conectar Apple Pay] --> I
    subgraph Secciones
        I
        HI[Historial]
        CO[Comparar]
        PS[Presupuesto]
    end
    I --> VT[Ver tarjeta] --> HF[Historial filtrado]
    I --> VC[Ver categoría] --> HF
    CO --> HF --> P[Pago]
    HI --> P
    VT <--> VC
    PS --> GF
    PS --> CF
    VT --> P
    VC --> P
    I --> PR[Por revisar] --> TF
    Secciones -->|+| NG[Nuevo gasto]
    I --> AJ[Ajustes]
    AJ --> TS[Tarjetas] --> TF[Nueva / Editar tarjeta]
    AJ --> CS[Categorías] --> CF[Nueva / Editar categoría]
    AJ --> GF[Gastos fijos] --> NG
    AJ --> CR[Comercios recordados]
    AJ --> AP
    AJ --> CC[Cambiar contraseña]
    VT --> TF
    VC --> CF
```

| Pantalla | Ruta PWA | Sesión | Tipo |
|---|---|---|---|
| [Entrar](#entrar) | `#/entrar` | No | Raíz |
| [Crear cuenta](#crear-cuenta) | `#/crear-cuenta` | No | Normal |
| [Inicio](#inicio) | `#/` | Sí | Sección |
| [Ver tarjeta](#ver-tarjeta) | `#/ver-tarjeta?id=` | Sí | Normal |
| [Ver categoría](#ver-categoría) | `#/ver-categoria?id=` | Sí | Normal |
| [Pago](#pago) | `#/pago?id=` | Sí | Normal |
| [Historial](#historial) | `#/historial?tarjeta=&categoria=` | Sí | Sección con scroll; con filtro, normal |
| [Bienvenida](#bienvenida) | `#/bienvenida` | Sí | Raíz (cuentas nuevas) |
| [Por revisar](#por-revisar) | `#/por-revisar` | Sí | Normal, un pago cada vez |
| [Nuevo gasto](#nuevo-gasto) | `#/nuevo-gasto?fijo=&repetir=` | Sí | Sube desde abajo |
| [Presupuesto](#presupuesto) | `#/presupuesto` | Sí | Sección |
| [Comparar](#comparar) | `#/comparar` | Sí | Sección, con scroll |
| [Ajustes](#ajustes) | `#/ajustes` | Sí | Normal |
| [Tarjetas](#tarjetas) | `#/tarjetas` | Sí | Normal |
| [Categorías](#categorías) | `#/categorias` | Sí | Normal |
| [Gastos fijos](#gastos-fijos) | `#/fijos` | Sí | Normal, con scroll |
| [Comercios recordados](#comercios-recordados) | `#/comercios` | Sí | Normal, con scroll |
| [Nueva / Editar tarjeta](#nueva--editar-tarjeta) | `#/tarjeta?id=&wallet=` | Sí | Normal |
| [Nueva / Editar categoría](#nueva--editar-categoría) | `#/categoria?id=` | Sí | Normal |
| [Cambiar contraseña](#cambiar-contraseña) | `#/cambiar-contrasena` | Sí | Normal |
| [Conectar Apple Pay](#conectar-apple-pay) | `#/conectar-apple-pay` | Sí | Normal |

Sin sesión, cualquier ruta lleva a Entrar; con sesión, Entrar y Crear cuenta llevan al Inicio.
El mes que se está viendo en el Inicio se conserva al ir a Ver tarjeta, Ver categoría,
Historial y Presupuesto.

---

## Entrar

- **Para qué**: acceder a la cuenta.
- **Muestra**: "Dipper" 84/800 y "Tus gastos del mes, a la vista." sobre las olas de color; campo
  de correo y campo de contraseña con "Mostrar"; "Olvidé mi contraseña"; botón oscuro **Entrar**, justo debajo;
  si este iPhone tiene Face ID activado, botón blanco **Entrar con Face ID**;
  "¿Primera vez? **Crear cuenta**".
- **Acciones**: Entrar (sin correo o contraseña: "Escribe tu correo y tu contraseña."); Face ID;
  Olvidé mi contraseña abre la hoja "Contraseña nueva": correo, código de recuperación y contraseña
  nueva, con **Cambiar y entrar**. Sin código, recuerda que se puede entrar con Face ID.
- **API**: `POST /api/auth/login`, `POST /api/auth/recover`, `POST /api/auth/passkey/login/options` y `/verify`.
- **Tras entrar con contraseña**: el Inicio ofrece activar Face ID una vez (ver Inicio).

## Crear cuenta

- **Para qué**: crear la cuenta (abierto a cualquiera desde el 10-11-2026; ver [`auditoria.md`](auditoria.md)).
- **Muestra**: volver, bolitas, "Crea tu cuenta" 40/800, "Un minuto y listo."; campos nombre,
  correo y contraseña con **fuerza de contraseña**; casilla "He leído y acepto la **política de privacidad**"
  (sin marcar, con enlace a `/privacidad`); botón **Crear cuenta**; "¿Ya tienes cuenta? **Entrar**".
- **Reglas**: el botón se activa con nombre, correo válido, contraseña de 8 o más y la casilla.
- **API**: `POST /api/auth/register`. Al terminar va a la **Bienvenida**.

## Inicio

- **Para qué**: ver el mes de un vistazo.
- **Barra**: ‹ mes › (el siguiente se desactiva al llegar al actual; "octubre" o "octubre 2025" si
  es de otro año, "oct 2025") y a la derecha Ajustes (engranaje, punteado).
- **Muestra, de arriba abajo**:
  1. "te quedan en octubre" 15/600 `--muted` (o "te has pasado en octubre"; sin presupuesto, "gastado en octubre"); la cifra
     `min(92, 10,8 %)`/800 + "€", que abre Historial; debajo "gastado 1.410 de 1.500 €" 17/700 y a la derecha la comparación
     ("306 € más que en nov ›"; si no cabe, "comparar ›"), que abre Comparar. Si hay ahorro, en su sitio va "300 € apartados ›"
     (abre Presupuesto) o, sin confirmar, "ahorro 300 € ›" (abre la *Hoja del ahorro*). Sin confirmar, esos 300 € cuentan en lo que te queda; al apartarlos se restan.
  2. Barra de 20 segmentos (gastado ÷ presupuesto del mes). Si hay que recortar, justo encima del ahorro (o la comparación) y con su mismo largo, etiqueta
     melocotón "recorta 70 €" (o "mes agotado"): abre la hoja **Gasta menos este mes** (`planSheet`), que además sale sola la
     primera vez que una categoría se pasa en el mes, y lleva a Presupuesto. El recorte solo se cuenta ahí:
     las demás categorías conservan su presupuesto y su nivel.
  3. Abanico de tarjetas (ver *Tarjeta de pago*); si hay pagos sin tarjeta, una última blanca "Sin tarjeta".
  4. Rejilla de categorías con líquido ("de 380 €" 13 arriba; abajo "170 €" 24/800 con "restantes" en texto, o "551 €" con la pastilla "de más"; sin presupuesto, "gastado 40 €"), que ocupa el alto que queda (con más de 6 se apilan y se abren al tocar; ver *Categorías apiladas* en [`componentes.md`](componentes.md)).
  5. Entre las tarjetas y las categorías, **una sola** franja punteada, por este orden: "1 gasto por enviar · 12,50 €" o "Sin
     conexión · datos de hoy · 21:02"; **"3 pagos por revisar · 72 € ›"**; el día de cobro, "¡Hoy cobras! Repasa tu reparto" (→
     Presupuesto; quitarla vale para ese mes); "Te sobraron 120 € en noviembre" (→ *Hoja de lo que sobra*, que además sale sola la primera vez que se
     abre el mes; si también toca apartar el ahorro, primero va eso; quitarla vale para ese mes); "Hace 6 días que no llega ningún pago" (→ Conectar Apple Pay; quitarlo vale para ese parón) o, si no, "Falta …".
  6. *Barra de secciones*.
- **Acciones**: cambiar de mes; tocar tarjeta (despliega / abre Ver tarjeta); tocar categoría →
  Ver categoría; **mantener pulsada una categoría y arrastrarla** la cambia de sitio (cuadrícula
  ordenable) y ese orden se usa en toda la app; Por revisar; Ajustes. Recuadro "Falta …" bajo las tarjetas y guía de globos (cuentas nuevas, ver [Bienvenida](#bienvenida)). El mes se puede avanzar siempre hasta el que viene, o hasta el último que tenga pagos (`latest`).
- **Una sola vez tras entrar con contraseña**: hoja "¿Entrar con Face ID la próxima vez?" con
  **Activar** y **Ahora no** (no se vuelve a preguntar).
- **API**: `GET /api/month?month=AAAA-MM`.

## Ver tarjeta

- **Barra**: volver, "Tarjeta", lápiz → Editar tarjeta.
- **Muestra**: tarjeta grande (con pastilla "Apple Pay activo" si tiene nombre de Wallet);
  "con esta tarjeta en octubre", importe 64/800 y "32 % de lo gastado"; "En qué la has
  usado" (recuadros de 112×96, solo las categorías con gasto); "Movimientos" en modo categoría,
  recortados para no hacer scroll, y "Ver todos" junto al título (si no caben) → Historial de esa tarjeta. Cada recuadro abre su categoría.
- **Vacía**: "Todavía no hay pagos con esta tarjeta este mes."
- **API**: `GET /api/month`.

## Ver categoría

- **Barra**: volver, nombre de la categoría, lápiz → Editar categoría.
- **Muestra**: cabecera con líquido (icono, lo que queda en grande, con "restantes" en texto o la pastilla "de más", como en los
  recuadros de Inicio; "de 380 €" arriba y "gastado 210 € este mes" debajo); en el mes actual, solo si otras se han pasado, aviso melocotón
  (`.tope`): "Te has pasado en otras categorías. Aquí puedes gastar 58 € como mucho." (o "Mejor no gastes más aquí."); "Por tarjeta" (pastillas con punto de color y
  "Visa · 64 €", que abren esa tarjeta); "Movimientos" en modo tarjeta, recortados, y "Ver todos" junto al título si no caben.
- **Vacía**: "Todavía no hay pagos en esta categoría este mes."
- **API**: `GET /api/month`.

## Pago

- **Barra**: volver, "Pago" y la papelera.
- **Recuadro**: con el líquido de la categoría, como en Inicio (sin líquido si no tiene). Dentro, el concepto 27/800, el lugar en pequeño
  (15/600, o "Añadir lugar") y el importe 74/800, con un lápiz pequeño: tocarlos los cambia. Sin concepto (los de Apple Pay), en grande va el comercio. El color no llega al borde de arriba porque en la app instalada
  la franja del reloj la pinta iOS y lo cortaría.
- **Papelera** con confirmación (aviso "Toca otra vez la papelera para borrar este pago."). Al borrar vuelve atrás y queda 6 s la
  franja **"Pago borrado · Deshacer"**.
- **Repetido**: si hay otro igual (mismo comercio, importe y tarjeta en 10 minutos), recuadro punteado "Hay otro igual a las
  21:01. ¿Está repetido?" con **Borrar uno** y **No, son distintos** (no se vuelve a preguntar).
- **Filas**: **Categoría**, **Pagado con**, **Fecha** (con la hora, que se conserva; vale cualquier día, también de meses futuros),
  **Concepto** (solo si no tiene: con él, ya está arriba; hasta 80 caracteres) y el interruptor **Es una devolución**, que pone o quita el menos.
- **Guardado**: no hay botón. Cada cambio se guarda al elegirlo y deja 6 s la franja **"Cambiado · Deshacer"**. Si falla, el dato
  vuelve a lo que había y se dice por qué. Los cambios se mandan en orden, de uno en uno.
- **Hojas**: "¿De qué categoría es?" (recuadros y **Nueva**), "¿Con qué has pagado?", "¿Cuánto ha sido?" (el teclado de Nuevo gasto,
  también para hacer cuentas), "¿Dónde ha sido?" (editor de comercio; "Se cambia en todos los pagos de este comercio.", por eso no
  ofrece Deshacer; elegir un comercio pasa el pago a su categoría) y "Concepto". La fecha usa el calendario del sistema.
- **Sin importe legible** o en otra moneda: se abre ya la hoja del importe, con "Llegó como $50.00."
- **Deshacer una categoría** deja también como estaba el comercio recordado; si el pago estaba sin categoría, vuelve a Por revisar.
- **API**: `GET /api/charges/:id`, `POST /api/charges/:id` (`categoryId`, `cardId`, `merchant`, `date`, `amountCents`, `concept`, `notRepeated`;
  responde `ruleMoved` y admite `keepRule` para no mover el comercio recordado), `POST /api/charges/:id/delete`,
  `POST /api/charges/:id/restore`, `POST /api/pending/:id/undo`.

## Bienvenida

- **Para qué**: preparar el primer mes de las cuentas nuevas con sus números reales y enseñar el gesto de elegir categoría. El
  Inicio manda aquí mientras el paso guardado sea < 8; el servidor recuerda el paso (se retoma al reabrir la app, en otro
  dispositivo o al volver de Conectar Apple Pay).
- **Barra**: atrás (desde el paso 2), 9 segmentos de progreso (el actual y los anteriores en `--ink`) y **Saltar** (no en el
  primero, en Apple Pay ni en el último). Saltar no guarda lo tocado en ese paso.
- **Pasos** (título 32/800, 28 en pantallas bajas; subtítulo 15/500 `--muted`; botón lima abajo; solo se desliza la lista de gastos fijos
  y la de categorías):
  1. **Hola, Nombre** — un pago de muestra cae en Súper, el líquido sube y lo que queda baja. **Empezar**.
  2. **¿Cuánto dinero tienes para el mes?** — cifra 64/800 con − y + (de 50 en 50 €); tocarla la escribe (`askAmount`). Debajo, la ficha
     "¿Qué día cobras?", que no es obligatoria.
  3. **¿Quieres ahorrar algo?** — barra Ahorro / Para gastar y fichas Nada, 5 %, 10 %, 20 % y Otra cantidad; tocar la cifra también la escribe.
  4. **¿Qué pagas todos los meses?** — Alquiler, Luz, Internet y móvil, Netflix (sin importe: lo pone cada uno) y los gastos fijos que ya
     tenga. Tocar uno abre la *hoja de importe* con la ficha "Se paga el día 1"; el círculo de la derecha lo quita. **Otro gasto fijo**
     pide nombre y categoría. Si hace falta, se crea la categoría Casa y va la primera.
  5. **Así queda tu mes** — ya repartido, con los gastos fijos dentro. Pastilla "Todo repartido", "Quedan 40 € · Repartir" o "Te pasas
     40 € · Ajustar" y una *fila de presupuesto* por categoría. Tocarla escribe el importe o la quita (no si tiene pagos o gastos fijos).
     **Añadir categoría** ofrece diez y **Nueva**.
  6. **Prueba tu primer pago** — 12 € en Bar Manolo: hay que tocar una categoría. Es de mentira, no se guarda.
  7. **Que los pagos lleguen solos** — qué hace y **Conectar Apple Pay**, que abre su pantalla, o **Lo haré luego**. Si ya ha llegado algo del
     atajo, el botón pasa a **Continuar**.
  8. **Dos cosas más** — interruptores de Avisos y Face ID. Sin la app en la pantalla de inicio, en lugar de Avisos se explica cómo
     añadirla. Se salta si no hay nada que ofrecer.
  9. **Listo, Nombre** — lo que queda y los recuadros del mes, con las cifras de Inicio. Al llegar aquí la bienvenida ya está terminada.
- **Después**: en el Inicio, la primera vez, una *guía de 3 globos* (categorías, Historial, +). Luego, mientras
  falte algo (tarjeta, Apple Pay, avisos, Face ID), un recuadro punteado "Falta conectar Apple Pay" con ✕ para
  quitarlo; si todo está hecho se quita solo.
- **Repetir**: Ajustes → **Guía de bienvenida** vuelve al paso 1 y a enseñar los globos. Se ve lo que ya hay y solo se guarda lo que cambie.
- **API**: `GET /api/onboarding` (paso, guía, recordatorio y `checklist` de lo configurado),
  `POST /api/onboarding` (`step` | `tourSeen` | `reminderOff` | `restart`), `POST /api/budget`, `POST /api/budget/fit` (`start`), `POST /api/fixed`, `POST /api/categories`; además `user.onboarding` en
  `/api/auth/me`, login y registro.

## Historial

- **Para qué**: todos los pagos en un solo sitio. Es una sección.
- **Barra**: a la izquierda ‹ mes › (el mismo mes que las demás secciones); a la derecha, la lupa.
- **Total**: "Has gastado" 15/700 `--muted` y la cifra 58/800. Debajo, una *pastilla de comparación* ("230 € menos") y "que en diciembre a día 12";
  con el mes en marcha no sale hasta el día 7, porque un recibo que cambia de día daría una diferencia que engaña. Con un filtro, solo lo suyo y sin comparar.
- **Filtros**, que siempre caben enteros:
  - **Todas las tarjetas** abre la hoja "¿Qué tarjeta?" con lo gastado en cada una y **Sin tarjeta**. Al elegir, la ficha lleva su color
    y su nombre. No sale si solo hay una.
  - **Por revisar · 2**: los de ese mes sin categoría (sale si hay alguno). Se usa uno u otro, no los dos.
- **Lista** por días, según la fecha del pago. Junto al día, lo gastado en él si hubo más de un pago.
- **Marcas**: "¿repetido?" punteado bajo el importe si parece apuntado dos veces. Los gastos sin enviar van arriba, en "Pendiente de
  enviar".
- **Todavía no cobrado**: antes de los pagos, en una caja punteada, los que aún no han llegado a su día ("Se cobra el 5 de enero"), y
  junto al título lo que suman. No están en el total. Tocar uno abre el pago o, si aún no está apuntado, su gasto fijo.
- **Buscar**: la lupa cambia el mes por el campo "Buscar en cualquier mes"; la lista pasa a ser la de todos los meses, con su total.
  **Quitar** vuelve a lo de antes.
- **Con filtro** (`?tarjeta=` o `?categoria=`, `0` = sin): se abre desde una tarjeta, una categoría o Comparar como pantalla
  de detalle, con volver y sin barra de secciones, y enseña solo los pagos de ese mes.
- **Al volver de un pago** se sigue con el mismo filtro y en el mismo punto de la lista.
- **Vacía**: "No hay pagos en noviembre.", sin total.
- **API**: `GET /api/month?tarjeta=` o `?categoria=` (`noCategoryCount`: los del mes sin categoría), `GET /api/search?q=`.
  `GET /api/history?antes=` sigue para la app de iPhone.

## Por revisar

Un pago cada vez: se toca la categoría y se pasa al siguiente. No hay botón de confirmar.

- **Barra**: volver, "Por revisar" y la papelera para **descartar el pago** (dos toques; deja "Pago borrado · Deshacer").
- **Tramos**: uno por pago, en tinta los ya vistos y el actual (con más de 12, una sola barra; con uno, nada).
- **Pago**: importe grande centrado, comercio con lápiz (abre la hoja "¿Dónde ha sido?") y "hoy · 12:30 · Tarjeta".
- **Solo si hace falta**, una ficha punteada debajo:
  - Importe sin leer o en otra moneda: **"Falta el importe · Escribirlo"** o **"Llegó como $50.00 · Escribir en euros"** → hoja del importe.
  - Varias tarjetas con ese nombre: **"Elegir la tarjeta"** / **"Cambiar la tarjeta"** → hoja con esas tarjetas (sin Efectivo).
  - Tarjeta de Wallet sin guardar: **"Guardar esta tarjeta en Dipper"** → Nueva tarjeta rellenada.
- **Categorías**: recuadros de dos en dos; la propuesta va pintada de su color con **"Lo habitual"**. La última, **Nueva**,
  crea una y guarda el pago en ella. Si no caben, se desliza solo la rejilla.
- **Al tocar una categoría** se guarda y entra el siguiente desde la derecha, con la franja **"Guardado en Súper · Deshacer"**
  (o "3 pagos guardados en Súper" si se colocan otros del mismo comercio). Si falta el importe o la tarjeta, se pide antes y luego se guarda.
- **Abajo**: interruptor **Recordar para la próxima vez** (encendido) y **Saltar**, que deja el pago para el final (no sale si solo queda uno).
- **Al terminar**: **Todo al día**.
- **Al volver a la app** los pagos nuevos se añaden al final, sin mover el que se está viendo.
- **API**: `GET /api/pending`, `POST /api/pending/:id/confirm`, `POST /api/pending/:id/undo`, `POST /api/charges/:id` (importe),
  `POST /api/charges/:id/delete`, `POST /api/categories`.

## Novedades

- **Muestra**: "Novedades de Dipper" con las bolitas, de 3 a 5 novedades cortas y generales (icono en círculo de color, título y una frase) y
  **Continuar**. Sube desde abajo y tapa todo, también las hojas; las novedades entran una detrás de otra.
- **Cuándo**: una vez por persona, la primera vez que está en Inicio tras publicarse. Reglas en [Novedades](flujos.md#novedades).
- **API**: `GET /api/news`, `POST /api/news` (`seen`).

## Nuevo gasto

- **Sube desde abajo**; se cierra con ✕. Va en **dos pasos**, y cada uno pregunta una sola cosa.
- **1. El importe**: la cifra muy grande y centrada; debajo, una línea con cuatro fichas (icono y nombre): **fecha** (Hoy) y **con qué se
  paga** (la del último gasto a mano), ya rellenas; una raya muy suave; y **Cada mes** y **Devolución**, que se encienden con un toque. **Cada mes** pregunta además
  "¿Hasta cuándo?": − y + de mes en mes con el día del último cobro, **Durante 3 meses** o **Sin límite**; tocarla otra vez permite
  cambiarlo o **No repetir**. La fecha abre la
  hoja "¿Cuándo?" (Hoy, Ayer, Otra fecha) y la tarjeta, "¿Con qué has pagado?". Teclado redondo con **÷ × − +** a la derecha: el
  total sale en grande mientras se escribe y la cuenta, en pequeño encima ("27 × 25 ÷ 30" → 22,50). Se guarda solo el resultado.
  El botón dice lo que falta: "Escribe el importe" o **Elegir categoría**.
- **2. El concepto y la categoría**: arriba el importe y ‹ para volver a él; campo **Concepto**, obligatorio y resaltado con borde de tinta mientras está vacío, y **+ Lugar**, opcional, con los
  *comercios que coinciden*; "¿En qué lo has gastado?" y las categorías del mes de la fecha elegida (una que termina en diciembre no sale para enero) en recuadros con su líquido, las más usadas de los últimos 90 días
  primero, cada una **como quedaría con este gasto**: "te quedarán 147 €", "te pasarás 48 €" o, sin presupuesto, "habrás gastado
  63 €" (del mes de la fecha elegida). Tocar una la elige, con un anillo. Con el
  concepto escrito y la categoría elegida **aparece abajo Guardar gasto**, en lima; da igual cuál se haga antes. Al escribir un comercio conocido se elige la suya sola. Al final, **+ Nueva**. Con más de 7 categorías los recuadros se deslizan.
- **Sin conexión** (o sin respuesta en 10 s): el gasto se guarda en el móvil y la pantalla de éxito dice "Pendiente de enviar". Sale
  solo al volver la red. Mientras, está arriba en Historial; al tocarlo (`?cola=CLAVE`) se corrige o se borra.
- **Tras guardar**: las olas de la categoría llenan la pantalla y se queda de su color: check, "Guardado en Súper", "12,50 € · Visa ·
  hoy" (o "cada mes"), pastilla "quedan 20 €" / "te has pasado 20 €" si tiene presupuesto (con fecha futura, "Contará desde el 5 de enero"), **Añadir otro**, **Deshacer** y **Listo**.
  Deshacer borra lo apuntado (con "Cada mes", también el gasto fijo) y vuelve al paso 2 con todo como estaba.
- **Editar un gasto fijo** (`?fijo=ID`) o uno **pendiente de enviar** (`?cola=CLAVE`): los mismos dos pasos, rellenos, con papelera.
  El botón de abajo está siempre a la vista: **Guardar cambios** / **Guardar gasto** ("Escribe el concepto" si falta). En el fijo, la ficha de la fecha es
  el día del mes, y la de repetir dice "Sin límite" o "Hasta mar" y lo cambia. Si el pago de este mes ya se cobró, al guardar pregunta
  "¿Cambiar también el de diciembre?": **Sí, también el de diciembre** o **Solo los próximos**. Con `?repetir=1` se abre con "Cada mes" puesto.
- **API**: `GET /api/charges/new` (todas las categorías, con sus meses de descanso en `breaks`), `GET /api/suggest?comercio=&mes=`, `POST /api/charges`, `POST /api/charges/:id/delete` (`undo`), `GET /api/month`, `GET` y `POST /api/fixed/:id`.

## Presupuesto

- **Barra**: ‹ mes › a la izquierda, como en todas las secciones, hasta un año por delante. Con cambios sin guardar aparece
  **Descartar** a la derecha.
- **Mes**: cada mes tiene su presupuesto; uno sin tocar parte del último anterior. Lo tocado en varios meses se guarda
  todo junto. Un mes futuro solo se ve aquí; los demás cambian también en Inicio e Historial.
- **Caja del total**: "Dinero para el mes" (con " · cobras el día 28" si se ha puesto), la cifra 46/800 con un lápiz pequeño
  (tocarla la escribe) y, a la derecha, "350 € sin repartir · **Repartir**", "Todo repartido" o "Te pasas 40 € · **Ajustar**".
  Si se ha sumado lo que sobró, arriba lo dice: "Dinero para el mes · con 120 € de noviembre".
- **Barra de reparto**: un tramo por categoría de su color, del ancho de lo que se lleva; el ahorro, primero; punteado, lo que falta por repartir.
- **Lista** (con scroll propio): **Gastos fijos** lo primero (con cambios sin guardar, apagado); **Ahorro**, en su propia caja ("llevas 120 € apartados"; si aún nada, "te quedan 1.700 € para gastar", o "Añadir" si no se aparta) y, en otra, una fila por categoría con su importe y una barrita con lo ya gastado. Si se pasa,
  barrita en `--danger` y "te pasas 25 €". Al final, **Añadir categoría** (no sale con cambios sin guardar).
- **Tocar una fila** abre su hoja: − y + de 10 en 10 €, "Has gastado 210 €" y cómo queda el reparto ("90 € sin repartir", "Has repartido 30 € de más").
  Vale al tocar **Listo**; fuera de la hoja no cambia nada. En la del ahorro: "Llevas 500 € apartados" o "Se aparta al cobrar" (sin día de cobro, "al empezar el mes").
- **Cambiar el dinero**: tocar la cifra abre la hoja de importe, con el día de cobro. Desde "Empieza enero" se llega con la cifra nueva ya puesta, sin guardar.
- **Repartir / Ajustar**: cuadra las categorías de un toque, en proporción; se puede Descartar.
- **Guardar**: al cambiar algo, la barra de secciones deja su sitio al interruptor **Usarlo también en los meses siguientes**
  (apagado: solo cambia ese mes) y a **Guardar presupuesto**, para no salir y perder los cambios sin querer. Al guardar se
  queda en la pantalla y vuelve la barra.
- **Escribir un importe**: tocar el total, o la cifra dentro de la hoja de una fila, abre otra con el título
  (y el icono de la categoría), el importe grande "al mes" vacío, el teclado numérico sin
  decimales ni cuentas (máximo 6 cifras) y **Listo**. Lo escrito sustituye al importe; tocar fuera o Listo sin
  escribir no cambia nada. Se guarda, como siempre, con **Guardar presupuesto**.
- **Reglas**: vale desde el mes que se está viendo; nada baja de 0.
- **API**: `GET /api/month`, `POST /api/budget`, `POST /api/budget/fit`.

## Comparar

- **Barra**: "Comparar", a la izquierda. El mes se elige tocando su barra en la gráfica.
- **Cabecera**: "En diciembre" (o "En enero, hasta hoy") y las *dos cifras*, "Has gastado" y "Has ahorrado". La que se toca se pinta (lila o menta) y
  manda en todo lo de abajo; al entrar, lo gastado. Debajo, la *caja de conclusión*: "356 € más que en noviembre" y el porqué, "Sobre todo
  por Ocio: 220 € más." (si explica entre la mitad y el total; si no, "Lo que más sube es Ocio: 220 € más."). El mes en marcha no se compara hasta el día 7:
  "Desde el día 7 podrás compararlo con diciembre."; si el anterior está vacío, "No hay pagos en diciembre para comparar."
- **Gráfica**: primero la media de los meses cerrados, en una barra punteada que no se mueve, y una barra redonda por mes desde el primero con pagos
  (5 a la vista, hasta 12 deslizando), con su cifra encima. La elegida, dividida por categorías con los colores de la lista; las demás, apagadas, y la del mes con el que se compara, con el borde lila. La del mes en marcha dice "hasta hoy". Un mes
  sin pagos es un hueco punteado. Con un solo mes no sale.
- **Has gastado más en** / **Has gastado menos en**: las categorías que han cambiado, en dos listas; primero la que explica la conclusión y, en cada
  una, lo que más. Cada fila dice los dos meses, "nov 90 € → dic 310 €", y la diferencia en una pastilla. Al final, "Igual que en noviembre: Casa."
  Cuando no se compara hay una sola lista, **En qué has gastado**, de más a menos. Tocar una fila abre sus movimientos de ese mes.
- **Con el ahorro elegido**: la conclusión dice "220 € más que en noviembre" y "Llevas 1.070 € ahorrados en total."; la gráfica, en menta, lo ahorrado cada
  mes (punteado y con "–", sin apuntar; la media sale con dos meses cerrados o más) y, debajo, **De dónde sale**: "Apartado" y "Lo que sobró". El mes en marcha no se compara:
  "Cuando acabe enero podrás compararlo con diciembre."
- **Mes sin ahorro**: "No apuntaste ahorro en noviembre." y **Apuntar lo que ahorré** (blanco), que abre la *Hoja de importe*; tocar después "Ahorro
  apuntado" lo cambia o lo quita. En el mes en marcha: **Apartar mi ahorro** (abre la *Hoja del ahorro*) o, si no se ha elegido, **Elegir mi ahorro** (Presupuesto).
- **Datos**: `GET /api/compare`, `POST /api/savings/past`.

## Ajustes

- **Barra**: volver, "Ajustes".
- **Muestra**: caja de cuenta (bolitas, nombre y correo) y las filas por grupos, cada grupo en una caja; se desliza la pantalla entera con la barra fija:
  - **Tu dinero**: Tarjetas, Categorías, Gastos fijos, Comercios recordados.
  - **Apple Pay**: Conectar Apple Pay, Avisos de pagos y, con ellos activados, Resumen semanal (pastillas Activar / Activado; sin la app instalada en
    la pantalla de inicio explica cómo; en el entorno de pruebas, además **Enviar aviso de prueba**).
  - **La app**: Aspecto (hoja con Claro, Oscuro y Automático; se aplica al tocar), Descargar mis pagos y Guía de bienvenida.
  - **Acceso**: Face ID (si el iPhone lo admite), Cambiar contraseña y Código de recuperación.
  - Al final del todo: botón blanco **Salir**, el enlace **Borrar cuenta** en `--danger` y la versión.
- **Borrar cuenta**: hoja "¿Borrar tu cuenta?" que explica que se borra todo para siempre, pide la
  contraseña (no si se entró con Face ID) y ofrece **Borrar mi cuenta** (botón blanco con texto
  `--danger`) y **Cancelar** (lima). Al terminar, vuelve a Entrar.
- **API**: `POST /api/auth/logout`, `/delete-account` y `/recovery-code`, registro de Face ID, `GET /api/export`,
  `GET /api/push/key`, `POST /api/push/subscribe`, `/unsubscribe` y `/test`.

## Tarjetas

- **Barra**: volver, "Tarjetas".
- **Muestra**: una tarjeta por fila (96 de alto, radio 20, color de la tarjeta, nombre 17/800 y
  "···· 1234 · Nombre en Wallet"); recuadro punteado **+ Añadir tarjeta**.
- **Acciones**: tocar → Editar tarjeta; deslizar → Editar / Borrar.
- **API**: `GET /api/cards`, `POST /api/cards/:id/delete`.

## Categorías

- **Barra**: volver, "Categorías".
- **Muestra**: fila por categoría (icono en su color, nombre, `ICON.chevron`); **+ Añadir categoría**.
- **Acciones**: tocar → Editar categoría; deslizar → Editar / Borrar (sus pagos vuelven a Por revisar).
- **API**: `GET /api/categories`, `POST /api/categories/:id/delete`.

## Gastos fijos

- **Barra**: volver, "Gastos fijos".
- **Total**: lo que suman 58/800 y "cada mes".
- **Calendario** del mes de ahora: los días en que se cobra algo van en un círculo del color de su categoría (punteado si no
  tiene; si coinciden varios, el del primero con categoría) y hoy lleva un borde. Tocar un día señala abajo lo que se cobra ese día.
  El 29, 30 o 31 sale en el último día de los meses más cortos.
- **Lista** por día: icono de su categoría, concepto (o lugar), "El día 28" ("· hasta marzo" si tiene límite) e importe. Es lo único que se desplaza.
- **Botón** **Añadir gasto fijo** → Nuevo gasto con "Cada mes" puesto.
- **Acciones**: tocar una fila → editarlo en Nuevo gasto; deslizar → Editar / Borrar (lo ya apuntado se queda).
- **Vacía**: "Alquiler, recibos, gimnasio… Se apuntan solos cada mes en su día.", sin total ni calendario.
- **API**: `GET /api/fixed` (`calendar`: mes, días que tiene, en qué día de la semana empieza y hoy; `monthDay`, `nextMonth` y `endMonth` de cada uno), `POST /api/fixed/:id`, `POST /api/fixed/:id/delete`.

## Comercios recordados

- **Barra**: volver, "Comercios recordados".
- **Muestra**: "Sus pagos van solos a su categoría. Tócalo para cambiarla; deslízalo para olvidarlo." y una fila por
  comercio (icono de su categoría, nombre, "Súper · 12 pagos").
- **Acciones**: tocar → hoja con las categorías; deslizar → Editar / Olvidar.
- **API**: `GET /api/remembered`, `POST /api/remembered` (`key`, `categoryId` o `null` para olvidar).

## Nueva / Editar tarjeta

- **Barra**: volver, "Nueva tarjeta" o "Editar tarjeta", papelera con confirmación al editar
  ("…Sus pagos se conservan.").
- **Muestra**: vista previa de la tarjeta en vivo; campos **Nombre** (máx. 22), **Últimos 4
  dígitos** ("Solo guardamos los 4 últimos. Nunca el número completo.") y **Nombre en Wallet**
  ("Así reconocemos la tarjeta cuando llega un pago de Apple Pay."); fichas "Llegaron en tus pagos"
  con los nombres de Wallet recibidos; selector de color; **Guardar tarjeta** (activo con nombre y 4 dígitos).
- **Desde Por revisar** llega con el nombre de Wallet y, si lo trae, los 4 dígitos ya puestos.
- **API**: `GET /api/cards`, `POST /api/cards` o `/api/cards/:id`, `POST /api/cards/:id/delete`.

## Nueva / Editar categoría

- **Barra**: volver, "Nueva categoría" o "Editar categoría", papelera con confirmación al editar
  si no tiene pagos. Si los tiene, abre la hoja **"¿Quitar Navidad?"**: **Quitar desde enero** (lima), **Quitar ya, en diciembre**
  (solo sin pagos este mes) y "Borrarla del todo" (dos toques: "Sus 3 pagos volverán a Por revisar…"). Después, franja "Navidad
  termina en diciembre · Deshacer".
- **Terminadas** (en la lista Categorías, bajo "Añadir categoría"): icono, nombre, "hasta diciembre · 243 €" (lo gastado en su último
  mes) y ficha **Recuperar**.
- **Muestra**: vista previa con líquido; campo **Nombre** (máx. 24); selector de **Icono** (6 y la flecha, hasta 26) y de
  **Color** (6 y la flecha: otros 35 pasteles distintos); la vista previa queda fija y el formulario se desplaza; **Guardar categoría**.
- **API**: `GET /api/categories`, `POST /api/categories` o `/api/categories/:id`, `POST /api/categories/:id/delete`, `/end` y `/restore`.

## Cambiar contraseña

- **Barra**: volver, "Contraseña".
- **Muestra**: "Cambia tu contraseña" 34/800 y una explicación; campo de contraseña actual (solo si
  se entró con contraseña); contraseña nueva con fuerza; **Guardar contraseña**; al terminar
  "Contraseña cambiada." y vuelve a Ajustes.
- **Reglas**: con Face ID no pide la actual; cambiarla cierra las demás sesiones.
- **API**: `POST /api/auth/password`.

## Conectar Apple Pay

- **Barra**: volver, "Conectar Apple Pay".
- **Muestra**: el *estado de Apple Pay* (conectado y cuándo llegó el último pago, esperando, o qué falla en el atajo y en
  qué paso se arregla); la *guía del atajo* (`applePayGuide`), un paso por pantalla; botones **Anterior** y **Siguiente**
  (en el último, **Comprobar**) y el enlace "Cambiar mi enlace" (dos toques: el atajo deja de valer hasta pegar el nuevo).
- **Los 8 pasos** (el montaje real de Dipper: cola en iCloud + atajo aparte, ver [`flujos.md`](flujos.md#llegada-de-pagos-de-apple-pay)):
  *Atajo DIPPER SEND* — 1 copiar el enlace personal (botón), 2 crear el atajo (botón **Abrir Atajos**),
  3 acción *Obtener archivo* `dipper-cola.txt`, 4 acción *Obtener contenido de URL* (enlace, POST, JSON con
  `cola`), 5 acción *Guardar archivo* vacío (vaciar la cola); *Automatización* — 6 crear la automatización
  *Transacción* con *Ejecutar inmediatamente*, 7 acción *Añadir al archivo* con el JSON de cada pago (texto
  con botón **Copiar texto**), 8 acción *Ejecutar atajo* DIPPER SEND.
- **Reglas**: el paso en el que vas se recuerda en el iPhone (al abrir Atajos la app sale y puede recargarse).
- **API**: `GET /api/applepay`, `GET /api/applepay/status`, `POST /api/applepay/renew`.
- **En la app nativa** esta pantalla cambia (ver [`flujos.md`](flujos.md#llegada-de-pagos-de-apple-pay)).
