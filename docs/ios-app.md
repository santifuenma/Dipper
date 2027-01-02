# Dipper para iOS: plan de desarrollo

Plan para **construir** la app nativa de Dipper (no para migrar la PWA). Se parte de lo ya hecho:
el servidor (Cloudflare Worker + D1) y las reglas de negocio se quedan tal cual; la app nativa es
un cliente nuevo de esa API, diseñado con la guía visual y los planos de `docs/`.

La PWA sigue funcionando mientras tanto y es la referencia de comportamiento, no código a portar.

## 1. Punto de partida

| Pieza | Estado | Para la app nativa |
|---|---|---|
| API y reglas de negocio (`src/`) | Hecha, con 33 pruebas | Se usa tal cual |
| Sesión por token (`X-Dipper-Client: app`, `Authorization: Bearer`) | Hecha | Token en el llavero |
| `POST /api/pagos` con sesión | Hecha | Destino del App Intent |
| Registro abierto, borrar cuenta | Hechos (`REGISTRO_ABIERTO`) | Requisitos del App Store cubiertos en servidor |
| Diseño (`DISENO.md`) | Hecho | Pasa a `Theme.swift` |
| Planos de pantallas, componentes y flujos (`docs/`) | Hechos | Especificación de cada fase |
| Avisos push | Web Push (VAPID) | **Falta**: APNs en el servidor |
| Política de privacidad, icono definitivo | No existen | Antes de publicar |
| Xcode | **No instalado** (solo Command Line Tools) | **Bloqueante**: instalar Xcode completo |

## 2. Decisiones ya tomadas

- **SwiftUI**, sin UIKit salvo que algo concreto lo exija.
- **iOS 17+** como mínimo (permite `@Observable`, `NavigationStack` y SwiftData/`Observation`; revisar si
  conviene bajar a 16 para el iPhone propio y su versión de iOS).
- **Sin dependencias de terceros** al principio: `URLSession`, `Keychain`, `LocalAuthentication`, `AppIntents`.
- **Una sola fuente de verdad: el servidor.** La app muestra y envía; no recalcula (`GET /api/month`
  ya devuelve totales, restante y "toca al día").
- **Caché local de la última respuesta**: mostrar al abrir y actualizar por detrás (como `swr()` en la PWA).
- **Textos en español**, preparados para localizar (`String(localized:)`).

## 3. Decisiones pendientes (hacen falta del usuario)

| # | Decisión | Cuándo hace falta |
|---|---|---|
| D1 | ✅ iOS 17 como mínimo (decidido) | Fase 0 |
| D2 | **Sin cuenta de pago de Apple Developer por ahora** (decidido 10-11-2026). Con la cuenta gratuita se puede instalar en el propio iPhone desde Xcode (la app caduca a los 7 días y hay que volver a instalarla); no hay APNs, TestFlight ni App Store. Se retoma al pagar la cuenta | Fase 5 (APNs) y Fase 7 |
| D3 | Bundle ID (por ejemplo `com.santifuenma.dipper`) y nombre en el App Store: **se decide más tarde**; hasta entonces el proyecto usa uno provisional | Fase 0 |
| D4 | Color de "te pasas": ¿token de aviso `#FF6B4A` o `--danger`? (auditoría §3) | Fase 3 |
| D5 | ✅ Icono hecho (10-11-2026): bolitas de la marca sobre bandas onduladas, con variante oscura; se regenera con `swift scripts/make-ios-icon.swift`. Falta decidir si la PWA usa el mismo | Fase 7 |
| D6 | ✅ Registro abierto en el real (10-11-2026, `REGISTRO_ABIERTO = "si"`). Pendiente: recuperación de contraseña por correo, correo de contacto en la política de privacidad | Fase 7 |
| D7 | URL base de la API para producción y pruebas (dos entornos ya existen) | Fase 0 |

## 4. Estructura propuesta del proyecto

Dentro de este mismo repositorio, en `ios/`, para que servidor, docs y app evolucionen juntos:

```
ios/
  Dipper.xcodeproj
  Dipper/
    App/            DipperApp.swift, RootView (sesión → Entrar o Inicio)
    Theme/          Theme.swift (colores, líneas, esquinas), Icon.swift
    Components/     WideButtonStyle, RoundButton, Chip, Pill, InputField, Dots, SwipeRow…
    API/            APIClient.swift, Endpoints, modelos Codable
    Store/          SessionStore (Keychain), caché de respuestas, cola de pagos sin conexión
    Features/       Auth, Inicio, Tarjetas, Categorias, Pagos, PorRevisar, NuevoGasto,
                    Presupuesto, Ajustes, ConectarApplePay
    Intents/        RegistrarPagoIntent.swift
  DipperTests/
```

Un target por ahora (app); el App Intent vive en el mismo target salvo que haga falta una extensión.

## 5. Fases

Cada fase es una **sesión de trabajo propia** y termina con algo que se puede ejecutar en el
simulador y comprobar contra el servidor de pruebas. Documentos de referencia entre corchetes.

### Fase 0: Cimientos
- Instalar Xcode, crear el proyecto en `ios/`, fijar D1, D3 y D7 (configuraciones Debug → pruebas, Release → real).
- `Theme.swift` con todos los tokens de [`DISENO.md`](../DISENO.md) y `Icon` con los 24 iconos (SF Symbols donde encajen, `Shape` donde no).
- Cliente de API: `URLSession`, cabecera `X-Dipper-Client: app`, `Authorization: Bearer`, manejo de 401, importes en céntimos, fechas en ms.
- **Hecho cuando:** `GET /api/auth/me` funciona desde la app con un token metido a mano.
- **Avance:** Xcode 27.2 instalado. El paquete [`ios/DipperKit`](../ios/DipperKit) compila y sus 3 pruebas (XCTest) pasan con `swift test` (✅ 10-11-2026): `Theme.swift` (tokens, líneas, esquinas, tamaños) y `APIClient.swift` (Bearer, `X-Dipper-Client`, errores del servidor, `login` y `me`).
- **Iconos (✅ 10-11-2026):** `scripts/make-ios-icons.mjs` (`npm run ios:icons`) genera `IconData.generated.swift` desde `public/js/dom.js` y `icons.js`; `Icon.swift` dibuja los 25 iconos y los 6 de categoría (`IconView`) con un intérprete de rutas SVG propio. 6 pruebas pasan.
- **Proyecto (✅ 10-11-2026):** `ios/Dipper.xcodeproj` (iOS 17, solo vertical, bundle ID provisional `com.santifuenma.dipper`) importa DipperKit como paquete local; compila para iOS con `xcodebuild -project ios/Dipper.xcodeproj -scheme Dipper -destination generic/platform=iOS CODE_SIGNING_ALLOWED=NO build`. La pantalla provisional enseña los iconos y el servidor configurado (`Config.swift`, Debug = localhost:8787).
- **Falta:** probarlo en el simulador (descarga en marcha) y fijar D3 (bundle ID definitivo) y D7 (URLs de pruebas y producción).

### Fase 1: Acceso
- Pantallas Entrar, Crear cuenta y Cambiar contraseña [`pantallas.md`](pantallas.md).
- Token en Keychain; arranque que abre directo si hay sesión y solo un 401 lleva a Entrar.
- Face ID con `LocalAuthentication` sobre el token guardado (sustituye a las passkeys web).
- Política de bloqueo de la API: 5 fallos / 15 minutos ya los aplica el servidor; mostrar el mensaje.
- **Hecho cuando:** crear cuenta, salir, entrar y desbloquear con Face ID en el simulador.
- **Avance (10-11-2026), sin probar aún en simulador:** `SessionStore` (arranque, 401, sin red, bloqueo con Face ID), `KeychainTokenStore`, cuenta (`register`, `logout`, `changePassword`, `deleteAccount`) y componentes compartidos (`WideButtonStyle`, `RoundButton`, `TopBar`, `DipperField`, `LinkU`, `Dots`, fuerza de contraseña) en DipperKit con 14 pruebas; pantallas Entrar, Crear cuenta, Cambiar contraseña, desbloqueo y un Inicio provisional en `ios/Dipper/Features/Auth`. Compila para iOS.
- **Cambios respecto al plan:** Face ID es un bloqueo local sobre el token (no hay passkeys), así que el botón "Entrar con Face ID" vive en la pantalla de desbloqueo y no en Entrar; tras *Salir* hay que escribir la contraseña. La hoja "Olvidé mi contraseña" lo explica. Pendiente: fuente Bricolage Grotesque, olas de fondo de Entrar y la guía de Conectar Apple Pay tras crear cuenta (Fase 5).

### Fase 2: Inicio y lectura del mes
- Inicio: total del mes, aire del presupuesto en 20 segmentos, abanico de tarjetas, recuadros de categoría, navegación entre meses (`GET /api/month`).
- **Pendiente de llevar a Swift (28-12-2026):** la cifra grande es lo que queda; recuadros con "X € restantes" / "X € de más" según `budgetCents` (no `limitCents`); dinero para el mes y ahorro (`availableCents` en lugar de `monthlyBudgetCents` para lo que queda, `incomeCents`, `savingsCents`, `unassignedCents`, `savingsDone`, `savedTotalCents`, `savingsTurn`, `/api/savings`, lo que sobra de un mes: `leftover`, `extraCents`, `/api/leftover`, `payday`, `/api/budget/fit`); "Pago borrado · Deshacer" (`/restore`); "¿repetido?" (`repeatedOf`, `notRepeated`); terminar y recuperar categorías (`/end`, `/restore`, `ended`, `lastMonth`; al elegir, solo las del mes del gasto según `breaks`); gastos a mano sin conexión con `clientKey`; gastos sin cobrar (`upcoming`) y límite de los gastos fijos (`endMonth`); mes nuevo (`monthStart`, `/api/month/same`); novedades tras actualizar (`user.news`, `/api/news`). Todo se calcula en el servidor; ver [flujos.md](flujos.md).
- Ver tarjeta, Ver categoría, Movimientos, Historial, Pago (solo lectura).
- Caché local y "mostrar al abrir, actualizar por detrás".
- **Hecho cuando:** los números coinciden con los de la PWA para el mismo mes y usuario.
- **Avance (10-11-2026), sin probar aún en simulador:** DipperKit tiene `Models` (respuestas de `/api/month`, `/history`, `/charges/:id`), `Format` (euros, meses y fechas en hora de Madrid, agrupar por día) y `DataStore` (mostrar lo último que se sabe, actualizar por detrás, vaciar tras un cambio, Inicio en frío) con 20 pruebas; piezas `PaymentCard`, `LiquidBox` (ola animada), `SegmentBar`, `ChargeRow`/`ChargeList`, `Pill`. La app tiene Inicio (mes ‹ ›, abanico de tarjetas, categorías con líquido, por revisar y +), Ver tarjeta, Ver categoría, Movimientos, Historial, Pago (solo lectura) y un Ajustes mínimo; Presupuesto, Por revisar y Nuevo gasto son marcadores de posición. Las pruebas encontraron un fallo real: `appendingPathComponent` escapaba el `?` de las consultas (corregido).
- **Pendiente de la Fase 2:** reordenar categorías arrastrando (Fase 3), comprobar visualmente cada pantalla y las cifras contra la PWA cuando haya simulador.

### Fase 3: Escritura
- Editar Pago (categoría, tarjeta, importe, concepto, fecha, nombre del comercio) y borrar.
- Nuevo gasto (teclado de importe, categoría, tarjeta, fecha).
- Tarjetas y Categorías: crear, editar, borrar, reordenar categorías.
- Presupuesto (pasos de 50 € y 10 €). Decisión D4.
- Tras cada cambio: invalidar caché y volver a pedir el Inicio.
- **Hecho cuando:** todo lo que hace la PWA con pagos, tarjetas y categorías se puede hacer en la app.
- **Avance (10-11-2026), sin probar aún en simulador:** DipperKit tiene las escrituras (`updateCharge`, `createCharge`, `deleteCharge`, tarjetas, categorías, orden, presupuesto; cada una vacía la caché) y `AmountInput` (teclado numérico) con 26 pruebas. La app tiene Pago editable (con papelera de dos toques), Nuevo gasto con pantalla de éxito, Presupuesto (contadores y hoja de importe), Tarjetas y Categorías (listas con deslizar, formularios con vista previa) y reordenar categorías arrastrando en el Inicio. Toda pantalla vuelve a pedir sus datos tras un cambio (`DataStore.generation`).
- **Pendiente de la Fase 3:** probar en el simulador, la pastilla de mes de Presupuesto cambia de mes solo en Inicio, y ajustar los gestos (deslizar de las listas usa `List.swipeActions`, no los botones redondos de 44 de la guía).

### Fase 4: Por revisar
- Lista de pendientes con sugerencias y "Tus comercios", confirmar con "Recordar", elegir tarjeta cuando hay tarjetas iguales, ofrecer tarjeta nueva, deshacer.
- Contador en la barra y en el Inicio; número en el icono de la app.
- **Hecho cuando:** un pago de prueba por `/api/pagos` aparece, se confirma y el siguiente del mismo comercio entra colocado.
- **Avance (10-11-2026), sin probar aún en simulador:** DipperKit tiene `PendingItem`/`PendingResponse`, `confirmPending` (sin nombre ni tarjeta si no se tocaron) y `undoPending` con 28 pruebas. La pantalla Por revisar tiene: lápiz del comercio con "Tus comercios", tarjeta nueva (abre Nueva tarjeta con el nombre de Wallet), elección entre tarjetas iguales, categoría sugerida primero, "Recordar este comercio", Confirmar, Deshacer (también los pagos colocados con él) y "Todo al día". El número en el icono de la app queda para la Fase 5 (necesita permiso de avisos).

### Fase 5: Apple Pay y avisos (la parte que justifica la app nativa)
- **App Intent "Registrar pago en Dipper"** con importe, comercio, tarjeta y fecha → `POST /api/pagos`.
- Cola local si no hay conexión; reenvío después (el servidor ya ignora repetidos por huella).
- Comprobar si iOS pasa los datos de la transacción a la acción sola o hay que asignarlos con un toque cada uno (pendiente en [`flujos.md`](flujos.md)).
- Pantalla Conectar Apple Pay como guía de ~6 toques con botón que abre Atajos (se corrige además el texto desfasado de la auditoría §6).
- **Sin cuenta de pago (camino actual):** avisos **locales** en lugar de APNs. Al guardar un pago, la acción de Atajos pregunta cuántos pagos hay por revisar (`GET /api/pending/count`), pone el número en el icono y manda un aviso en el propio iPhone (`Notifier`, mismo texto que la PWA: "N pagos por revisar · ¿En qué categoría lo ponemos?"); al abrir la app el número se actualiza. Límite: no hay aviso de un pago que no pase por la acción. Mientras tanto la PWA sigue avisando por Web Push.
- **Servidor (aplazado hasta tener la cuenta, D2):** tabla de dispositivos APNs, `POST /api/push/apns` y envío al llegar un pago por revisar (mismo momento y mismo contenido que el Web Push de hoy). Requiere D2.
- **Avance (10-11-2026), sin probar en iPhone:** `PaymentQueue` (DipperKit, 32 pruebas): guarda cada pago con su fecha fija y los textos originales (el servidor calcula la huella con ellos, así que reenviar nunca duplica), envía a `POST /api/pagos`, conserva los pagos sin conexión o con sesión caducada y descarta los que el servidor rechaza por inválidos. `RegistrarPagoIntent` (acción de Atajos con Importe, Comercio, Tarjeta y Fecha) la usa; la app vacía la cola al volver a primer plano. Pantalla Conectar Apple Pay (guía de 6 pasos, botón Abrir Atajos) desde Ajustes.
- **Atajo (10-11-2026):** iOS no deja que una app cree la automatización *Transacción* (la crea el usuario una vez). Para dejarlo lo más fácil: `DipperShortcuts` (`AppShortcutsProvider`) hace que "Registrar pago en Dipper" salga sola en Atajos, Siri y Spotlight, y la guía de Ajustes se redujo a 3 pasos. FinanceKit (lectura directa de transacciones) exige cuenta de organización de pago y permiso de Apple, y cubre Apple Card/Cash/Savings (y cuentas del Reino Unido): no viable por ahora.
- **Falta de la Fase 5:** comprobar en un iPhone real si la automatización *Transacción* rellena importe, comercio y tarjeta sola o hay que asignarlos a mano (la guía asume asignarlos); APNs en el servidor (tabla de dispositivos, `POST /api/push/apns`, envío al llegar un pago por revisar), registro del dispositivo y número en el icono; necesitan D2 (cuenta de pago de Apple Developer). El intent solo se puede probar en un iPhone real (los Atajos de *Transacción* no existen en el simulador).
- **Hecho cuando:** un pago real con Apple Pay llega, y el aviso abre Por revisar.

### Fase 6: Ajustes y cuenta
- Ajustes: Face ID, cambiar contraseña, avisos, borrar la cuenta (pide contraseña salvo con Face ID), salir.
- **Avance (10-11-2026), sin probar aún en simulador:** Ajustes tiene cuenta, Tarjetas, Categorías, Conectar Apple Pay, Face ID (activar/desactivar), Contraseña, Salir (texto `--danger`) y Borrar cuenta (hoja que pide la contraseña; con una mala no se borra nada). 34 pruebas. Falta *Avisos de pagos*, que depende de APNs (Fase 5, D2).
- **Política de privacidad (borrador):** `public/privacidad.html`, enlazada desde Crear cuenta (`/privacidad.html` en la URL base). Falta el correo de contacto y su revisión antes de publicar. El service worker de la PWA la deja pasar (antes devolvía el index a toda navegación).
- **Hecho cuando:** se cubren los requisitos de cuenta del App Store.

### Fase 7: Pulido y publicación
- Icono (D5), política de privacidad enlazada desde "Acepto los términos" (hoy no enlaza a nada), capturas, ficha del App Store.
- Accesibilidad (Dynamic Type, VoiceOver), modo oscuro si se decide, animaciones del Inicio (olas, abanico).
- TestFlight → App Store (**bloqueado hasta tener la cuenta de pago**; mientras, instalación directa desde Xcode en el iPhone propio). Decisión D6 sobre abrir el registro.
- Retirar la PWA o dejarla como alternativa (decisión posterior).

### Instalar en tu iPhone (cuenta gratuita de Apple)

1. Abre `ios/Dipper.xcodeproj` en Xcode. En Xcode › Settings › Accounts añade tu Apple ID.
2. Target *Dipper* › Signing & Capabilities: «Automatically manage signing» y tu cuenta como Team. Si el *Bundle Identifier* (`com.santifuenma.dipper`) da error de no disponible, cámbialo por uno único (por ejemplo `com.santifuenma.dipper.app`).
3. iPhone: conéctalo con el cable, desbloquéalo y pulsa «Confiar». Activa Ajustes › Privacidad y seguridad › **Modo desarrollador** (pide reiniciar).
4. En Xcode elige tu iPhone en la barra superior y pulsa Run (⌘R). Si el iPhone dice «Desarrollador no confiable»: Ajustes › General › VPN y gestión de dispositivos › tu Apple ID › Confiar.
5. La app apunta al servidor real (`Config.production`, `https://dipper.dipper-app.workers.dev`); entra con tu cuenta de siempre (en el real no se pueden crear cuentas). En el simulador sigue usando `localhost`.
6. Con cuenta gratuita la app **caduca a los 7 días**: volver a pulsar Run desde Xcode la reinstala (los datos están en el servidor).

### Instalar sin Mac (Windows + cable)

GitHub compila la app en un Mac suyo con Xcode 27.2 (`.github/workflows/ios.yml`) cada vez que se sube un cambio en
`ios/`. También pasa las pruebas de DipperKit y comprueba que la app lleva la acción "Registrar pago". El resultado es
un `Dipper.ipa` sin firmar; [xtool](https://github.com/xtool-org/xtool) lo firma con tu Apple ID y lo instala.
xtool no compila Dipper: en Windows y Linux todavía no admite App Intents.

Tiene tope de tiempo: si en 15 minutos no hay un Mac libre, la ejecución se cancela sola
(`.github/workflows/limite-cola.yml`), y cada trabajo se corta a los 8 minutos de empezar. Si pasa, se vuelve a lanzar.

**Una sola vez**

1. Instalar WSL con Ubuntu y [usbipd-win](https://learn.microsoft.com/es-es/windows/wsl/connect-usb) en Windows.
2. En Ubuntu: `sudo apt-get install usbmuxd curl unzip`.
3. Descargar `xtool.AppImage` como dice [su guía](https://xtool.sh/documentation/xtooldocs/installation-linux). Los
   apartados de Swift y `Xcode.xip` no hacen falta: son para compilar.
4. `xtool auth login` y elegir *Password*. Usa sistemas privados de Apple; xtool recomienda un Apple ID aparte.
5. iPhone: Ajustes › Privacidad y seguridad › **Modo desarrollador** (pide reiniciar). Si no aparece, sale tras el
   primer intento de instalar.

**Cada vez (y cada 7 días con la cuenta gratuita)**

1. GitHub › Actions › *App de iPhone* › última compilación en verde › descargar **Dipper-sin-firmar** y descomprimirlo.
   Se borra a los 14 días; *Run workflow* crea otro (el botón sale cuando el archivo esté en `main`).
2. Conectar el iPhone por cable, desbloquearlo, pasarlo a WSL con `usbipd` y pulsar «Confiar».
3. `xtool devices` tiene que enseñar el iPhone. Después, `xtool install Dipper.ipa`.
4. Si dice «Desarrollador no confiable»: Ajustes › General › VPN y gestión de dispositivos › tu Apple ID › Confiar.

xtool añade un prefijo al identificador (`XTL-….com.santifuenma.dipper`), así que iOS la trata como una app distinta de
la instalada desde Xcode. La app usa el servidor **real**.

**Con Sideloadly, sin WSL (probado el 01-01-2027):** con iTunes de la web de Apple (no el de la Microsoft Store), abrir
Sideloadly, arrastrar el `.ipa`, poner el Apple ID y pulsar *Start*. Para renovarla o actualizarla se repite con el mismo Apple ID,
sin borrar antes la app. En el iPhone funcionan la acción "Registrar pago en Dipper" en Atajos, entrar y Face ID.

**Sin probar en un iPhone:** instalarla con xtool, los avisos y que llegue un pago real. Mientras se prueba, no quitar la automatización
actual; con las dos a la vez, el pago entra dos veces.

### Animaciones (10-11-2026)

`DipperKit/Motion.swift`: entrada escalonada (`staggerIn`), número que cuenta (`CountUp`), rebote al elegir (`bounceOnChange`) y confeti (`ConfettiBurst`). Se aplican en el Inicio (total y categorías que cuentan, barra que se llena, tarjetas y recuadros que entran uno a uno), listas, Entrar, Por revisar, Presupuesto y el teclado (cifras con `numericText`). Las categorías se abren y se cierran con olas de su color (`Olas.swift`), como en la web. Respuesta háptica al pulsar, elegir, guardar y armar la papelera. Con "Reducir movimiento" todo aparece al instante.

### Ponerla al día con la web (desde el 01-01-2027)

La web ha avanzado mucho desde la primera versión de la app. Se iguala en seis fases, cada una en su rama y con una versión para
probar en el iPhone; no se empieza la siguiente sin el visto bueno. Referencia: la web en `e2c7f41`.

| Fase | Qué trae | Estado |
|---|---|---|
| 1. Base | Modo oscuro y Aspecto, iconos, barra de secciones, hojas, teclado de cuentas | ✅ Probada en el iPhone (`feature/ios-base-visual`) |
| 2. Consultar | Inicio, Historial, Ver tarjeta, Ver categoría | ✅ Probada en el iPhone; arreglado que una categoría se abriera al soltarla tras arrastrarla (`feature/ios-consultar-i6fhhf`) |
| 3. Apuntar | Nuevo gasto, Pago, Por revisar, gastos sin conexión | Hecha, pendiente de probar en el iPhone (`feature/ios-apuntar`) |
| 4. Dinero | Presupuesto, ahorro, gastos fijos, lo que sobra | Por hacer |
| 5. Resto | Comparar, Ajustes, Comercios, Tarjetas, Categorías | Por hacer |
| 6. Entrada | Bienvenida, Novedades, Conectar Apple Pay, avisos | Por hacer |

Hasta la fase 4, el presupuesto se guarda en la web: la app todavía no envía el mes ni el dinero disponible. Comparar solo enseña un aviso.

**Piezas de la fase 1**
- **Colores:** `Theme.Tokens`, con el valor claro y el oscuro de cada uno. `.papel()` deja una pieza en claro (pasteles y lima), como la
  clase de la web; `Color.tinte(hex)` oscurece tarjetas y líquido con la misma fórmula `oklch`.
- **Aspecto:** `Aspecto.swift`, guardado en el iPhone con la misma clave que la web (`dipper_aspecto`).
- **Iconos:** `npm run ios:icons` genera también la lista `Icon` y los 26 de categoría.
- **Secciones:** `SeccionesView` (contenido) y `BarraSecciones` (barra). La animación sale de `BarraMotion` (DipperKit), una función
  del tiempo con las curvas de `slideTabs`: si cambia una, cambia la otra. No se deja que SwiftUI anime cada pieza por su lado, porque se descolocan.
- **Hojas:** `dipperSheet`. Dentro de una sección, la hoja se pinta por encima de la barra (`SheetKey`). Con campos de texto, `writes: true`.
- **Cuentas:** `Cuentas.swift` sigue las reglas de `public/js/cuentas.js`, con los mismos casos en las pruebas.

**Piezas de la fase 2**
- **Cifras y frases:** `Resumen.swift` (DipperKit) tiene lo que dicen estas pantallas, con las reglas de `inicio.js`, `ver-categoria.js`,
  `planSheet()` y `compareText()`. Las pruebas usan los resultados de `public/js/format.js`: si cambia uno, cambia el otro.
- **Inicio:** `InicioView` (barra, cifra, avisos y hoja del recorte), `Abanico` (tarjetas) y `Recuadros` (categorías y su orden).
- **Olas:** `Olas.swift`; los tiempos, en `OlasMotion` (DipperKit), son los de `olas.js`.
- **Historial:** `HistorialView` es la sección y también "Ver todos" de una tarjeta o categoría (`only`). El buscador usa `/api/search`.
- **Movimientos de Tarjeta y Categoría:** `ViewThatFits` enseña los pagos que caben sin scroll.
- **Sin conexión:** se ve lo guardado, con aviso en Inicio. Un mes o filtro que no se pudo cargar no se queda elegido.

**Piezas de la fase 3**
- **Reglas de un gasto:** `Apuntar.swift` (DipperKit): importe con cuentas, devolución y reparto (`ExpenseAmount`), cómo quedará la
  categoría y fechas. Son las de `nuevo-gasto.js` y `sharedSheet()`: si cambia una, cambia la otra.
- **Gastos sin conexión:** `ExpenseQueue` hace lo mismo que `cola.js`. Cada gasto lleva su `clientKey`, así que reenviarlo no lo duplica, y
  su dueño: al salir de la cuenta se queda en el iPhone y solo lo ve quien lo apuntó. Sale al entrar, al volver a la app y al volver la red
  (cada 15 s mientras falte). Si el servidor lo rechaza, espera a que se corrija. Lo que necesita Nuevo gasto (`/api/charges/new`) queda guardado.
  No confundir con `PaymentQueue`, la de los pagos que trae Atajos.
- **Hojas:** `Hojas.swift` (importe, compartido, tarjeta, categoría, categoría nueva, lugar, concepto, fecha y meses). Una pantalla con varias usa
  `dipperSheet(item:)` con `Hoja`; se cierra antes de aplicar lo elegido.
- **Deshacer:** `Deshacer.swift`, una sola franja para toda la app que pinta `MainView`.
- **Pago:** cada cambio se ve al momento y se manda de uno en uno; si falla, vuelve como estaba.
- **Abrir Nuevo gasto:** `abrirGasto` en el entorno; con la clave de uno por enviar, para corregirlo.

Lo que estas pantallas aún no tienen y llega en su fase: editar un gasto fijo desde Nuevo gasto (4); hojas de ahorro, de lo que sobra, de día de cobro y
de mes nuevo, y abrir un gasto fijo que aún no está apuntado (4); Comparar (5); primeros pasos y novedades (6).

### Comparar con la web

`.github/workflows/comparar.yml` arranca la web en local con datos inventados (`scripts/comparar/datos.mjs`), captura las mismas pantallas
en WebKit y en un iPhone 17 simulado, en claro y en oscuro, y las junta en el archivo **comparacion** (`comparar.html`). Las pantallas
están en `scripts/comparar/pantallas.mjs`. No usa el servidor real. Está parado: solo se lanza a mano
(el botón sale cuando el archivo esté en `main`) y todavía no ha llegado a terminar ninguna vez. Solo en Debug, la app acepta: `-devRoute`, `-devSeccion`,
`-devImporte 27×2`, `-devHojaAspecto` y `-devBarraEn 200` (la barra parada a los 200 ms).

### Revisión visual contra la PWA (10-11-2026)

Se midió cada pantalla de la PWA a 402×874 con el navegador (posición, tamaño, fuente, radio y color de cada elemento) y se ajustó la app a esas medidas: Inicio (abanico sin tope de paso, recuadros que reparten el alto libre, importe y "de 380" en la misma línea), tarjeta de pago (chip sobre los dígitos, círculos decorativos), Ver tarjeta/categoría (títulos de sección 17/800, pastilla oscura, aviso punteado), Pago (orden, fichas en rejilla, tarjetas de color, fecha a la derecha), Por revisar (interruptor lima a la izquierda), Nuevo gasto (✕ a la izquierda, cursor, teclado que reparte el alto), Presupuesto, Ajustes (63 de alto, colores por fila), Tarjetas/Categorías y formularios, y Entrar con las cuatro bandas onduladas animadas. **Bordes:** todos pasan a `strokeBorder` (dentro de la forma); con `stroke` la mitad exterior se recortaba en los scrolls y los lados se veían más finos.
**Fuente:** Bricolage Grotesque (la misma fuente variable de la PWA, licencia SIL OFL) va dentro de la app en `ios/Dipper/Fonts` con su licencia; se registra al arrancar (`DipperFont.register()`) y todo el texto usa `.dipper(tamaño, peso)`.
**Pendiente:** comparar a pie Movimientos, Historial, Crear cuenta, Cambiar contraseña y Conectar Apple Pay. Para abrir una pantalla sin tocar: `-devRoute pago:4` (solo Debug).

## 6. Cambios de servidor previstos

> Con D2 sin resolver, APNs queda aplazado; el resto de la app no lo necesita.

| Cambio | Fase | Nota |
|---|---|---|
| APNs: tabla de dispositivos, alta/baja y envío | 5 | Reutilizar el punto donde hoy se dispara el Web Push (`src/push.js`) |
| Documento de privacidad servido por el Worker o enlazado | 7 | Obligatorio para publicar |
| Ajustes menores si el App Intent necesita otro formato de fecha o tarjeta | 5 | `POST /api/pagos` ya acepta los formatos de ingest |

Todo cambio de API lleva su prueba en `test/` (hoy `npm test`: 33 pruebas, 12 de ellas para la app nativa).

## 7. Cómo trabajar

- Una fase = una sesión; al cerrar cada fase se actualiza esta página (marcar ✅ con fecha) y `docs/pantallas.md` / `componentes.md` si algo cambia.
- El servidor de **pruebas** es el destino de desarrollo; los pagos reales no se tocan hasta la Fase 5 con TestFlight.
- Una pantalla o pieza nueva de la app se añade a `pantallas.md` / `componentes.md` en el mismo cambio, igual que hasta ahora.
- La rama remota `claude/native-app-without-mac-be1954` no tiene nada que no esté ya en `main` (sus cambios son de la PWA: fecha editable, historial, concepto); no contiene código Swift.
