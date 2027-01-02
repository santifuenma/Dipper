<div align="center">

<img src="public/icon-192.png" alt="Logotipo de Dipper" width="96" />

# Dipper

**Tus gastos del mes, a la vista.**
App personal para iPhone que recoge sola los pagos de Apple Pay y los reparte por tarjetas, categorías y presupuesto.

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare-D1%20(SQLite)-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)
[![Wrangler](https://img.shields.io/badge/Wrangler-4-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/wrangler/)
[![SimpleWebAuthn](https://img.shields.io/badge/SimpleWebAuthn-13-1B1B1F)](https://simplewebauthn.dev)
[![JavaScript](https://img.shields.io/badge/JavaScript-sin%20framework-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)

</div>

> Proyecto personal: una sola cuenta, pensada para el iPhone de su dueño y usada como app de pantalla de inicio (PWA).

## Contenido

- [Qué es](#qué-es)
- [Funcionalidades](#funcionalidades)
- [Cómo llegan los pagos](#cómo-llegan-los-pagos)
- [Stack](#stack)
- [Arquitectura](#arquitectura)
- [Modelo de datos](#modelo-de-datos)
- [API](#api)
- [Seguridad](#seguridad)
- [Puesta en marcha](#puesta-en-marcha)
- [Entornos y despliegue](#entornos-y-despliegue)
- [Scripts](#scripts)
- [Pruebas](#pruebas)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Guía de diseño y especificación](#guía-de-diseño-y-especificación)
- [Decisiones de diseño](#decisiones-de-diseño)

## Qué es

Apuntar cada gasto a mano no dura más de una semana. Dipper parte de que casi todo se paga ya con
Apple Pay: una automatización de **Atajos** de iOS envía cada pago a Dipper en el momento de acercar
el móvil al datáfono, y la app solo pregunta lo que no puede saber sola (la categoría de un comercio
nuevo, o con cuál de dos tarjetas iguales se pagó).

A partir de ahí, el Inicio enseña lo gastado en el mes, lo que queda del presupuesto, el gasto por
tarjeta y por categoría.

> Lo que se repite se aprende una vez: un comercio confirmado con su categoría (y su nombre propio)
> se coloca solo la próxima vez.

## Funcionalidades

| Área | Qué ofrece |
|---|---|
| **Inicio** | Total del mes, aire que queda del presupuesto en 20 segmentos, tarjetas en abanico (la de más gasto delante; al tocarlas se despliegan) y un recuadro por categoría con su gasto. Navegación entre meses. |
| **Pagos de Apple Pay** | Llegan solos por el atajo, incluso los que se hicieron sin conexión (cola en el iPhone). Los repetidos se descartan. |
| **Por revisar** | Pagos de comercios nuevos: se elige categoría (con sugerencia por el nombre), se puede poner un nombre propio al comercio y unir nombres distintos de Apple Pay con las fichas de "Tus comercios". "Recordar este comercio" coloca solos los siguientes. |
| **Tarjetas iguales** | Si el nombre que manda Wallet coincide con varias tarjetas guardadas, el pago siempre pasa por Por revisar para elegir con cuál se pagó (viene marcada la última usada en ese comercio). |
| **Dinero para el mes** | Pones cuánto tienes para el mes (tu sueldo, tu paga o lo que quieras gastar), apartas algo para ahorro si quieres y repartes el resto por categorías. Si no cuadra, se ajusta de un toque. |
| **Mes nuevo** | Al empezar el mes, Dipper pregunta si tienes el mismo dinero y te deja cambiarlo. |
| **Lo que sobra** | Al empezar el mes, Dipper pregunta qué hacer con lo que sobró del anterior: guardarlo como ahorro, sumarlo a este mes o nada. |
| **Sin conexión** | Un gasto a mano se guarda en el móvil y se envía solo al volver la red, sin duplicarse. |
| **Navegación** | Barra fija con nombres: Inicio, Historial, + (nuevo gasto), Comparar y Presupuesto. El mes elegido se conserva entre ellas. |
| **Historial** | Todos los pagos, por mes o todos seguidos según llegaron. Buscador en todos los meses, filtros por tarjeta, sin tarjeta y por revisar que siempre suman el total, y comparación con el mes anterior a estas alturas. Marca los pagos que parecen repetidos y deja deshacer un borrado. |
| **Pago** | Cambiar categoría, tarjeta o nombre del comercio (se aplica a todos sus pagos), o borrar el pago. |
| **Nuevo gasto** | Gastos y devoluciones a mano (efectivo, Bizum, recibos). Reconoce tus comercios al escribir, propone la categoría y recuerda la última tarjeta. |
| **Gastos fijos** | Alquiler, recibos o suscripciones: se apuntan solos cada mes en su día, sin límite o hasta el mes que se elija. Hasta entonces salen como "Todavía no cobrado", sin sumar. |
| **Presupuesto** | Total mensual y reparto por categoría, distinto cada mes si se quiere. Si una categoría se pasa, Dipper recorta el resto del mes y lo avisa en el Inicio y en la notificación. |
| **Comparar** | Una barra por mes, junto a la media; al elegir uno, cuánto más o menos que el anterior, por qué y en qué categorías. También lo ahorrado cada mes, y se puede apuntar el de meses pasados. |
| **Tarjetas y categorías** | Crear, editar y borrar. En las listas de Ajustes, deslizar una fila a la izquierda muestra Editar y Borrar. Seis categorías de partida, todas editables. |
| **Comercios recordados** | Ver qué comercios se colocan solos, cambiarles la categoría u olvidarlos. |
| **Conexión con Apple Pay** | Dice si el atajo funciona, cuándo llegó el último pago y qué paso falla. El enlace personal se puede cambiar. |
| **Avisos** | De cada pago nuevo, si los pagos dejan de llegar más días de lo normal en ti, al empezar el mes, el día que cobras y un resumen de la semana los lunes (se puede quitar). |
| **Tus datos** | Descargar todos los pagos en CSV y borrar la cuenta entera. |
| **Acceso** | Correo y contraseña, Face ID (passkeys), código de recuperación por si se olvida la contraseña y cambio desde Ajustes. |
| **Aspecto** | Claro (de partida), oscuro o automático según el iPhone, a elegir en Ajustes; contraste de texto AA y zoom con los dedos. |

## Cómo llegan los pagos

```mermaid
sequenceDiagram
    participant W as Wallet (datáfono)
    participant A as Automatización "Transacción"
    participant Q as dipper-cola.txt (iCloud)
    participant S as Atajo DIPPER SEND
    participant D as Dipper /api/ingest/dpr_…
    W->>A: pago con Apple Pay
    A->>Q: añade {importe, comercio, tarjeta, fecha}
    A->>S: ejecuta el atajo
    S->>D: POST {"cola": "…"}
    D-->>S: 201 {recibidos, nuevos}
    S->>Q: vacía la cola
```

1. La automatización de Atajos se dispara con cada pago y añade una línea JSON a una cola en iCloud.
2. Un atajo aparte (**DIPPER SEND**) envía la cola entera al enlace personal del usuario y la vacía.
   Va separado porque dentro de la automatización iOS corta las peticiones de red.
3. El servidor acepta un objeto suelto, varios seguidos o `{"cola": "…"}`, y descarta los repetidos
   con una huella de `fecha|importe|comercio|tarjeta`. Una cola vacía devuelve `200`, así que el envío
   se puede programar también cada noche.
4. Cada pago se asocia a una tarjeta por su nombre en Wallet (o por los 4 últimos dígitos si vienen en
   el nombre) y, si el comercio está recordado, entra ya con su categoría y su nombre.

La pantalla **Ajustes › Conectar Apple Pay** muestra el enlace personal y los pasos para montar el atajo.

## Stack

| Capa | Tecnología |
|---|---|
| Servidor | [Cloudflare Workers](https://developers.cloudflare.com/workers/) (`src/worker.js`), sin framework |
| Base de datos | [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite) con migraciones SQL |
| Cliente | PWA en JavaScript sin framework ni paso de compilación (`public/`), servida como *static assets* del Worker |
| Face ID | [SimpleWebAuthn](https://simplewebauthn.dev) 13 en el servidor y WebAuthn del navegador |
| Herramientas | [Wrangler](https://developers.cloudflare.com/workers/wrangler/) 4 para desarrollo, migraciones y despliegue |
| Tipografía | Bricolage Grotesque (Google Fonts) |

## Arquitectura

```mermaid
flowchart TB
    subgraph iPhone
        PWA["PWA (public/)<br/>vistas en js/views"]
        AT["Atajos de iOS"]
    end
    subgraph Worker["Cloudflare Worker (src/worker.js)"]
        ST["Static assets"]
        ING["/api/ingest/:token"]
        AUTH["/api/auth/*"]
        API["/api/* con sesión"]
    end
    DB[("D1 · SQLite")]
    PWA -->|"páginas, JS, CSS"| ST
    PWA -->|"cookie de sesión"| AUTH
    PWA --> API
    AT -->|"enlace personal"| ING
    ING --> DB
    AUTH --> DB
    API --> DB
```

- Todo lo que no empieza por `/api/` lo sirven los *static assets*; el Worker solo atiende la API.
- `/api/ingest/` se identifica con el enlace personal (`dpr_…`), no con la sesión, porque lo llama Atajos.
- El resto de `/api/*` exige la cookie de sesión y, en los `POST`, cuerpo `application/json`.
- El cliente es una SPA con rutas por *hash* (`#/por-revisar`, `#/pago?id=…`) definidas en
  [`public/js/app.js`](public/js/app.js).

## Modelo de datos

| Tabla | Propósito |
|---|---|
| `users` | La cuenta, su contraseña (PBKDF2), el enlace de ingesta el presupuesto mensual y el día de cobro |
| `sessions` | Sesiones abiertas (solo el hash del token) y si se entró con contraseña o Face ID |
| `passkeys` | Claves de Face ID registradas |
| `challenges` | Retos de WebAuthn de un solo uso (5 minutos) |
| `login_failures` | Intentos fallidos para frenar la fuerza bruta |
| `cards` | Tarjetas: nombre, 4 dígitos, nombre en Wallet y color |
| `categories` | Categorías con icono, color, presupuesto y orden |
| `notices` | Avisos que salen solos ya enviados: pagos parados, día de cobro, mes nuevo y resumen semanal |
| `budgets` | Dinero para el mes, ahorro, presupuesto total y por categoría, desde cada mes |
| `leftovers` | Qué se eligió hacer con lo que sobró de cada mes |
| `fixed_expenses` | Gastos fijos: importe, día del mes, categoría, tarjeta, último mes apuntado y último en que se cobra |
| `push_subscriptions` | Dispositivos con los avisos activados |
| `ingest_log` | Resultado de cada envío del atajo, sin importes ni comercios (60 días) |
| `charges` | Pagos: importe en céntimos, comercio original y normalizado, tarjeta, categoría, estado |
| `deleted_charges` | Pagos borrados, 30 días, para poder deshacerlo |
| `merchant_rules` | Categoría recordada por comercio |
| `merchant_names` | Nombre propio recordado por comercio |

```mermaid
erDiagram
    users ||--o{ sessions : abre
    users ||--o{ passkeys : registra
    users ||--o{ cards : tiene
    users ||--o{ categories : tiene
    users ||--o{ charges : registra
    users ||--o{ merchant_rules : recuerda
    users ||--o{ merchant_names : recuerda
    cards |o--o{ charges : paga
    categories |o--o{ charges : clasifica
    categories ||--o{ merchant_rules : asigna
    charges {
        int amount_cents
        text merchant_raw
        text merchant_key
        text merchant_name
        text wallet_card
        text status "pending o done"
        text source "applepay o manual"
        int card_check "1 = elegir tarjeta"
        text ingest_key UK
    }
```

Los importes se guardan en céntimos (positivo = gasto, negativo = devolución) y las fechas en
milisegundos; el mes se calcula en hora de Madrid. Las migraciones están en [`migrations/`](migrations).

## API

Todas las rutas devuelven JSON. Salvo `/api/ingest/` y `/api/auth/` (login, registro y Face ID),
exigen sesión.

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/ingest/:token` | Recibe pagos del atajo (objeto, lista, varios seguidos o `{cola}`) |
| `POST` | `/api/auth/register` · `/login` · `/logout` | Crear la cuenta (abierto a cualquiera en el entorno real; configurable), entrar y salir |
| `POST` | `/api/auth/passkey/login/options` · `/verify` | Entrar con Face ID |
| `POST` | `/api/auth/passkey/register/options` · `/verify` | Activar Face ID |
| `GET` | `/api/auth/me` | Usuario actual y cómo entró |
| `POST` | `/api/auth/password` | Cambiar la contraseña |
| `POST` | `/api/auth/delete-account` | Borrar la cuenta y todos sus datos (pide la contraseña salvo si se entró con Face ID) |
| `POST` | `/api/auth/recovery-code` · `/recover` | Crear el código de recuperación y usarlo para poner una contraseña nueva |
| `GET` | `/api/applepay` · `/api/applepay/status` | Enlace personal para el atajo y estado de la conexión |
| `POST` | `/api/applepay/renew` | Cambiar el enlace (el anterior deja de valer) |
| `POST` | `/api/pagos` | Recibe pagos con la sesión del usuario, en los mismos formatos que `/api/ingest/` (para la acción de Atajos de la app nativa) |
| `GET` | `/api/pending` · `/api/pending/count` | Pagos por revisar (con sugerencias y "Tus comercios") y su número |
| `POST` | `/api/pending/:id/confirm` · `/undo` | Confirmar categoría, nombre y tarjeta, o deshacerlo |
| `GET` | `/api/month?month=AAAA-MM` | Datos de un mes ya calculados: pagos, total, lo que queda, gasto por tarjeta y por categoría, estado de cada presupuesto, comparación con el mes anterior y lo que toca al día. Apunta los gastos fijos que tocaban. `&tarjeta=` o `&categoria=` filtran la lista de pagos (`0` = sin tarjeta o sin categoría) |
| `POST` | `/api/month/same` | "Sí, es el mismo": este mes tiene el mismo dinero que el anterior |
| `GET` · `POST` | `/api/charges/:id` | Ver un pago o cambiar su categoría, tarjeta, importe, concepto (nota propia), fecha (hasta un año por delante) o nombre de comercio |
| `GET` · `POST` | `/api/push/key` · `/subscribe` · `/unsubscribe` · `/weekly` · `/test` | Avisos push: clave pública, alta y baja de un dispositivo, quitar o poner el resumen semanal y aviso de prueba (`/test` solo existe si `AVISO_PRUEBA = "si"`, es decir, en pruebas) |
| `GET` · `POST` | `/api/onboarding` | Bienvenida de las cuentas nuevas: paso, guía y recordatorio, y lo que ya está configurado (`step`, `tourSeen`, `reminderOff`, `restart`) |
| `GET` | `/api/history?antes=` | Pagos por orden de registro, de 100 en 100 (`next` para pedir los siguientes) |
| `GET` | `/api/search?q=` | Buscar en todos los meses |
| `GET` | `/api/compare` | Hasta 12 meses, desde el primero con pagos, con su total, su presupuesto, su reparto por categoría y lo ahorrado |
| `POST` | `/api/savings/past` | Apunta, cambia o quita (0) el ahorro de un mes pasado |
| `GET` | `/api/export` | Todos los pagos en CSV |
| `GET` · `POST` | `/api/remembered` | Comercios recordados: listar, cambiar la categoría u olvidar |
| `GET` | `/api/charges/new` · `/api/suggest?comercio=` | Lo que necesita Nuevo gasto y la categoría que le toca a un comercio |
| `GET` · `POST` | `/api/fixed` · `/api/fixed/:id` · `/delete` | Listar, crear, cambiar y borrar gastos fijos (también se crean con `repeat` en `/api/charges`) |
| `POST` | `/api/charges` · `/api/charges/:id/delete` · `/restore` | Añadir un gasto o devolución a mano (con `repeat`, cada mes) borrar un pago o deshacerlo (30 días) |
| `GET` · `POST` | `/api/cards` · `/api/cards/:id` · `/delete` | Listar, crear, editar y borrar tarjetas |
| `GET` · `POST` | `/api/categories` · `/api/categories/:id` · `/delete` | Listar, crear, editar y borrar categorías |
| `POST` | `/api/categories/order` | Guardar el orden de las categorías (todos sus ids, en orden) |
| `POST` | `/api/budget` | Guardar el presupuesto total y por categoría de un mes (`only`) o desde ese mes |
| `POST` | `/api/leftover`, `/api/leftover/undo` | Elegir qué hacer con lo que sobró del mes anterior y deshacerlo |
| `POST` | `/api/budget/fit` | Reparto que cuadra con un total, en proporción (no guarda nada) |

## Seguridad

- **Contraseñas con PBKDF2-SHA256** (100.000 iteraciones, el máximo de Workers) y sal aleatoria;
  la comparación es de tiempo constante.
- **Sin enumeración de cuentas**: con un correo inexistente se calcula igualmente un hash y el error es el mismo.
- **Freno a la fuerza bruta**: 5 intentos fallidos por correo bloquean 15 minutos.
- **Sesiones**: token aleatorio en cookie `HttpOnly`, `SameSite=Lax` y `Secure` en HTTPS, o en la
  cabecera `Authorization: Bearer` para la app nativa (que lo pide con `X-Dipper-Client: app`; la web no
  lo recibe nunca). En la base de datos solo se guarda su SHA-256. Duran 30 días desde el último uso y cambiar la
  contraseña cierra las demás.
- **Código de recuperación** de un solo uso: se enseña una vez, en la base queda solo su huella y tiene el mismo
  freno de 5 intentos.
- **Registro controlado**: con `REGISTRO_ABIERTO = "no"` solo se puede crear la primera cuenta; con
  `"si"`, cualquiera, sin repetir correo.
- **Borrar la cuenta** elimina, tabla a tabla, todo lo del usuario.
- **Face ID con WebAuthn**: retos de un solo uso que caducan a los 5 minutos y verificación de usuario obligatoria.
- **Aislamiento por usuario**: cada consulta filtra por `user_id`, también al mover pagos entre tarjetas o categorías.
- **Enlace de ingesta secreto** (`dpr_` + 18 bytes aleatorios); sin él no se puede enviar ningún pago.

## Puesta en marcha

Requisitos: Node.js 22 o superior (lo pide Wrangler 4) y una cuenta de Cloudflare (solo para desplegar).

```bash
# 1. Instalar dependencias
npm install

# 2. Crear las tablas en la base de datos local
npm run db:local

# 3. Arrancar en http://localhost:8787
npm run dev
```

💡 La primera vez, crea la cuenta desde la pantalla de inicio; después el registro queda cerrado.
Para probar la ingesta en local, copia el enlace de **Ajustes › Conectar Apple Pay** y envía un pago:

```bash
curl -X POST http://localhost:8787/api/ingest/dpr_TU_ENLACE -H "content-type: application/json" -d '{"importe":"12,50","comercio":"MERCADONA VALENCIA","tarjeta":"Mi Visa","fecha":"2026-10-15T12:00:00Z"}'
```

La configuración está en [`wrangler.toml`](wrangler.toml), sin secretos:

| Variable | Real | Pruebas | Qué hace |
|---|---|---|---|
| `REGISTRO_ABIERTO` | `si` | `si` | `si` deja crear cuentas a cualquiera; `no`, solo la primera (app personal) |

## Entornos y despliegue

| Entorno | Dirección | Base de datos | Publicar |
|---|---|---|---|
| Real | `dipper.dipper-app.workers.dev` | D1 `dipper` | Subir a `main` (a mano: `npm run publicar`) |
| Pruebas | `dipper-pruebas.dipper-app.workers.dev` | D1 `dipper-pruebas` | Subir a `pruebas` (a mano: `npm run publicar:pruebas`) |

Flujo de trabajo:

1. Cada funcionalidad se hace en su propia rama (`feature/…`).
2. Se une a la rama `pruebas` y se sube a GitHub: Cloudflare la publica sola en **pruebas**, que
   tiene su propia base de datos y su propio usuario.
3. Con el visto bueno, se une a `main` y se sube a GitHub: Cloudflare la publica sola en el entorno real.

⚠️ Para publicar a mano con migraciones nuevas, hay que aplicarlas (`npm run db:remote`) **antes** de
`npm run deploy`: el código nuevo cuenta con las columnas nuevas.

### Publicar desde GitHub

Cloudflare (Workers Builds) publica solo al subir cambios a dos ramas. Se configura una vez en cada
Worker, en **Settings › Builds**:

| Campo | Real (`dipper`) | Pruebas (`dipper-pruebas`) |
|---|---|---|
| Rama | `main` | `pruebas` |
| Publicar otras ramas (Preview Builds) | Desactivado | Desactivado |
| Build command | Vacío | Vacío |
| Deploy command | `npm run publicar` | `npm run publicar:pruebas` |

Las dos órdenes aplican primero las migraciones y después publican; si las migraciones fallan, no se
publica. La clave que crea Cloudflare no puede tocar la base de datos: hay que añadirle el permiso
**Account › D1 › Edit**.

⚠️ Subir algo a `main` es publicarlo para todos.

#### Copia de la base de datos

Antes de aplicar migraciones, `scripts/copia.mjs` guarda la base en `dipper-copias`, un almacén privado
de R2, y la vuelve a descargar para comprobar que es igual. Si la copia falla, no se publica. En la app
real solo copia si hay migraciones pendientes; en pruebas, siempre, para saber que sigue funcionando.
Las copias se borran solas a los 30 días. Solo hay que activar R2 una vez en Cloudflare: el almacén y
su regla de borrado los crea el script.

Para recuperar la base (⚠️ se pierde lo apuntado después de esa hora):

- **Últimos 7 días:** `npx wrangler d1 time-travel restore dipper --timestamp=2026-12-30T10:00:00Z`.
- **Más atrás:** descargar la copia con `npx wrangler r2 object get dipper-copias/real/FECHA.sql --remote --file copia.sql`
  y cargarla en una base nueva y vacía. Lleva datos personales: nunca se sube a GitHub.

Para saber si se ha publicado, mira la marca junto al último commit de la rama en GitHub:
✅ publicada, ❌ ha fallado (el enlace lleva al registro de Cloudflare).

Los registros de cada petición (incluido un `ingest` por envío del atajo) se ven en Workers Logs.

## Scripts

| Comando | Acción |
|---|---|
| `npm run dev` | Servidor local con base de datos local |
| `npm run db:local` | Aplica las migraciones a la base de datos local |
| `npm run db:remote` | Aplica las migraciones a la base de datos real |
| `npm run db:pruebas` | Aplica las migraciones a la base de datos de pruebas |
| `npm run deploy` | Publica en el entorno real |
| `npm run deploy:pruebas` | Publica en el entorno de pruebas |
| `npm run publicar` | Copia (si hay migraciones), migraciones y publicación en la app real, seguidas. Es lo que ejecuta Cloudflare |
| `npm run publicar:pruebas` | Copia, migraciones y publicación en pruebas, seguidas. Es lo que ejecuta Cloudflare |
| `npm test` | Ejecuta las pruebas del servidor |
| `npm run reset-password` | Pone una contraseña nueva a la cuenta real desde el ordenador ⚠️ cierra todas las sesiones |
| `npm run icons` | Regenera los iconos PNG de la app |

## Pruebas

```bash
npm test
```

Las pruebas corren el Worker dentro del mismo runtime de Cloudflare (con
[`@cloudflare/vitest-plugin`](https://developers.cloudflare.com/workers/testing/vitest-integration/))
y una base D1 local que se crea con las migraciones y se vacía antes de cada prueba.

| Archivo | Pruebas | Qué comprueba |
|---|---|---|
| [`test/unidad.test.js`](test/unidad.test.js) | 21 | Lectura de importes en sus distintos formatos, colas de Atajos, normalización de comercios y las cifras del resumen del mes |
| [`test/api.test.js`](test/api.test.js) | 33 | La API de punta a punta: una sola cuenta, bloqueo tras 5 fallos, cola sin duplicados, recordar y deshacer, nombre propio, reconocimiento de tarjetas y tarjetas iguales, borrar tarjetas y categorías, gastos a mano, resumen y filtros del mes orden de las categorías y presupuesto |
| [`test/app-store.test.js`](test/app-store.test.js) | 13 | Lo que pide la app nativa y el App Store: sesión por token, registro abierto o cerrado, borrar la cuenta y recibir pagos con la sesión |
| [`test/arreglos.test.js`](test/arreglos.test.js) | 24 | Fallos corregidos, para que no vuelvan: importes ilegibles y en otra moneda, presupuesto por meses, fechas y comercios |
| [`test/avisos.test.js`](test/avisos.test.js) | 9 | Avisos que salen solos: cuándo se consideran parados los pagos, la semana y la tarea de cada mañana |
| [`test/mejoras.test.js`](test/mejoras.test.js) | 21 | Estado de Apple Pay, código de recuperación, búsqueda, comparación, historial, CSV, comercios recordados, gastos fijos, devoluciones avisos de presupuesto, presupuesto de un solo mes, recorte y comparar meses |
| [`test/fijos-pendientes.test.js`](test/fijos-pendientes.test.js) | 7 | Lo que aún no se ha cobrado no suma, avanzar un mes y gastos fijos con límite |
| [`test/lo-que-sobra.test.js`](test/lo-que-sobra.test.js) | 7 | Lo que sobra de un mes: al ahorro, al mes siguiente o nada, sin contarlo dos veces |

Cubren las reglas de [`docs/flujos.md`](docs/flujos.md) que viven en el servidor: si un cambio para la
app nativa rompe alguna, salta una prueba.

## Estructura del repositorio

```text
src/
  worker.js        # Entrada del Worker: assets, rutas de la API y sesión
  auth.js          # Registro, login, sesiones, cambio de contraseña y Face ID
  payments.js      # Ingesta desde Atajos y pantalla Por revisar
  merchants.js     # Normalización de comercios y categoría sugerida por el nombre
  charges.js       # Datos del mes, pago a pago y gastos a mano
  cards.js         # Tarjetas y su reconocimiento por nombre de Wallet
  categories.js    # Categorías y las seis de partida
  budget.js        # Presupuesto total y por categoría
  fixed.js         # Gastos fijos que se apuntan solos cada mes
  remembered.js    # Comercios recordados: listar, cambiar y olvidar
  notices.js       # Avisos que salen solos: pagos parados y resumen semanal (tarea programada)
  push.js          # Avisos push (VAPID): suscripciones y envío al llegar un pago por revisar
  util.js          # JSON, cookies, hashes y tokens
public/
  index.html       # Página única de la PWA
  style.css        # Tokens y clases comunes (ver DISENO.md)
  js/app.js        # Rutas por hash y arranque
  js/components.js # Piezas compartidas: listas de movimientos, fichas, filas deslizables…
  sw.js            # Service worker: recibe los avisos y los enseña como notificación
  js/aspecto.js    # Modo claro, oscuro o automático; se aplica antes de pintar
  js/importe.js    # Lectura de importes, compartida con el servidor
  js/push.js       # Activar y quitar los avisos en este dispositivo
  js/dom.js        # Utilidades de DOM y juego único de iconos (ICON)
  js/views/        # Una vista por pantalla
migrations/        # Esquema de D1, una migración por cambio
scripts/           # Iconos, contraseña, claves de los avisos (npm run vapid) y build.mjs, que genera public/sw.js (npm run build)
wrangler.toml      # Worker, bases D1 y entorno de pruebas
test/              # Pruebas del servidor (npm test)
vitest.config.mjs  # Configuración de las pruebas
DISENO.md          # Guía de diseño
docs/              # Especificación: componentes, pantallas, flujos y auditoría
```

## Guía de diseño y especificación

- [`DISENO.md`](DISENO.md): reglas visuales (colores, líneas, esquinas, botones, iconos y patrones
  como editar o borrar). Toda pantalla o pieza nueva reutiliza lo que ya existe allí.
- [`docs/`](docs/README.md): el plano de la app por piezas (componentes, pantallas y flujos con sus
  reglas) y una auditoría de lo que queda por ordenar. Es la base para llevar Dipper a una app nativa
  en Swift sin tener que leer el JavaScript.

## Decisiones de diseño

- **PWA en lugar de app nativa.** Sin Mac no se puede compilar para iOS; una PWA instalada en la
  pantalla de inicio, sin rebote y con animaciones, se comporta como una app. El zoom con los dedos se
  deja activo para quien necesite ver más grande.
- **Apple Pay a través de Atajos.** Es la única vía para enterarse de un pago al momento sin acceso
  al banco. Como Atajos no da los 4 últimos dígitos, las tarjetas se reconocen por su nombre en Wallet.
- **Cola en iCloud y envío en un atajo aparte.** Dentro de la automatización de pago iOS corta las
  peticiones de red; guardar primero y enviar después hace que no se pierda ningún pago, aunque no
  haya conexión.
- **Huella de cada pago.** Reenviar la cola es seguro: el servidor ignora lo que ya tenía.
- **Preguntar antes que adivinar.** Con dos tarjetas que se llaman igual, Dipper pregunta con cuál
  se pagó en lugar de elegir en silencio.
- **Recordar por comercio.** La categoría y el nombre propio se guardan por comercio normalizado
  (`MERCADONA VALENCIA` → `MERCADONA`): en las cadenas que Dipper reconoce, una tienda nueva ya entra
  colocada.
- **Sin correos.** La contraseña se recupera con el código
  de Ajustes o con `npm run reset-password` desde el ordenador. `REGISTRO_ABIERTO` decide si cualquiera puede
  crear una cuenta o solo la primera persona.
- **Gastos fijos sin tareas programadas.** Se apuntan al abrir el mes, con una clave única por mes: no hay nada que
  pueda fallar de madrugada ni duplicarse.
- **Sin framework ni compilación.** Módulos ES servidos tal cual: se publica con un solo comando y
  no hay dependencias de cliente que mantener.
- **Entorno de pruebas aparte.** Las ramas se prueban con su propia base de datos, sin tocar los pagos reales.

---

<div align="center">Dipper · app personal de gastos</div>
