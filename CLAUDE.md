# Timba

App personal para organizar partidas de poker (torneo) entre amigos. Todo se usa desde el móvil, en la mesa.

## Funciones

1. **Calculadora de fichas**: elegir el set de fichas disponible hoy y el número de jugadores, y obtener cuántas fichas de cada color recibe cada jugador (y cuántas sobran).
2. **Estructura de ciegas**: generar los niveles de ciegas a partir del stack inicial, nº de jugadores, duración del nivel y duración objetivo de la partida. Referencia: https://pokersoup.com/tool/blindStructureCalculator
3. **Cronómetro de niveles**: cuenta atrás por nivel (por defecto 20 min), aviso sonoro/vibración al cambiar, pausa/reanudar, pantalla siempre encendida.

## Reglas de nuestras partidas

- Jugadores: normalmente 5–9. Si somos más, 2 mesas (mismas ciegas y mismo cronómetro), que se equilibran al caer gente y se juntan en la mesa final.
- Buy-in: 5 € por defecto (se cambia en la hoja Premios). Sin recompras (freezeout).
- Premios: cobra la mitad de los jugadores (redondeando hacia abajo). El último premiado recupera lo apostado (reintegro) y el resto se reparte escalonado en múltiplos de 5 €, con más para el 1º: 6 → 15·10·5, 7 → 20·10·5, 8 → 20·10·5·5. Es el reparto por defecto: en la hoja Premios se cambia cuántos cobran y cuánto cada puesto, y se guarda por número de jugadores.
- Duración objetivo: 2–3 horas.
- Niveles de 20 minutos.
- El stack inicial varía cada partida: la app debe **guardar la configuración de la última partida** (y un historial) para no tener que recordarla.
- Las ciegas deben poder pagarse con la ficha más pequeña del set en uso (la ciega pequeña inicial = valor de la ficha más baja).

## Reglas de reparto de fichas

- Escalonado: cuanto más alto el valor, **menos fichas** de ese color por jugador (nunca el mismo número de todas).
- Suficientes fichas pequeñas para pagar las primeras rondas de ciegas sin pedir cambio (~8–10 de la más baja si el set lo permite).
- Lo que sobra del set queda como **banca** para dar cambio y para retirar las fichas pequeñas más adelante (color-up); conviene que sobren fichas grandes.
- Stack inicial orientativo: 30–50 ciegas grandes, para partidas de 2–3 h con niveles de 20 min. Con sets grandes se reparte más (corto/normal/largo = 30/45/60 % de lo que vale el set por jugador, nunca menos de 30/40/60 ciegas grandes) y las ciegas suben al ritmo del stack.

## Sets de fichas

Los sets son editables en la app (cada uno trae uno distinto y los valores pueden cambiar).

- **Set 200 pc**: 4 colores, 50 fichas de cada uno
  - Blanca 5 · Roja 10 · Verde 25 · Azul 50
  - Valor total del set: 4.500
- **Set 500 Héctor**: 5 colores, 500 fichas
  - Roja 10 ×150 · Morada 20 ×100 · Verde 50 ×100 · Gris 100 ×100 · Negra 500 ×50
  - Valor total del set: 43.500

## Stack técnico

- React + TypeScript + Vite, como PWA (funciona en el navegador del móvil y offline).
- Capacitor para generar el APK de Android cuando haga falta.
- Datos guardados en local (localStorage / Capacitor Preferences). Sin backend.
- Idioma de la interfaz: español.

## Comandos

- `npm run dev`: servidor de desarrollo (con `--host`, accesible desde el móvil en la misma wifi)
- `npm test`: tests (Vitest)
- `npm run build`: comprobación de tipos y build de producción
- `npm run android:sync`: build + copiar al proyecto Android (`android/`). Hay que ejecutarlo tras cada cambio antes de recompilar el APK
- `npm run android:open` / `npm run android:apk`: abrir en Android Studio / compilar el APK de debug (necesita `JAVA_HOME` apuntando al JBR de Android Studio, `C:Program FilesAndroidAndroid Studiojbr`). Guía completa en `ANDROID.md`. Hay un emulador (AVD `Medium_Phone_API_37.0`) para probar lo nativo

## Android (Capacitor 8)

- Config en `capacitor.config.json` (no `.ts`: con TypeScript 7 la CLI de Capacitor no puede leer configs `.ts`).
- Permiso de micrófono (`RECORD_AUDIO`) en `AndroidManifest.xml` para grabar sonidos propios. Los sonidos propios solo suenan con la app delante.
- Notificaciones locales con `USE_EXACT_ALARM` en `AndroidManifest.xml` (el plugin ya añade `POST_NOTIFICATIONS` y `SCHEDULE_EXACT_ALARM`), para que la subida de ciegas avise a su hora con la app en segundo plano.
- En nativo, `src/lib/alerts.ts` usa `@capacitor-community/keep-awake` (pantalla encendida) y `@capacitor/haptics` (vibración); en web, Wake Lock API y `navigator.vibrate`.
- Icono y splash generados desde `assets/logo.png` con `npm run android:icons`.

## Estructura

- `src/lib/chips.ts`: algoritmo de reparto de fichas (lógica pura, con tests en `chips.test.ts`)
- `src/lib/blinds.ts`: estructura de ciegas (curva exponencial como Pokersoup: al llegar a la duración objetivo, ciega grande ≈ fichas totales / 12; valores redondeados a cantidades pagables, elegidos con programación dinámica para que las subidas sean parecidas y, si hay valor pagable entre medias, ninguna pase de ×1,6 tras las primeras (es una penalización, no un tope: como tope duro cortaba la estructura en 6 niveles con fichas pequeñas de 1, 10, 20 o 100; y si el stack es tan profundo que la duración pide subir más de ×1,6, se permite ese ritmo más un 8 % (`DEEP_STACK_MARGIN`), hasta ×2: sin ese margen, las cantidades pagables se quedan cortas y con stacks profundos la partida se alargaba casi una hora; con 2 h y stacks muy profundos ni con ×2 se llega a la meta); avisos de color-up, juntando los que caerían en niveles seguidos). `nextOvertimeLevel` añade niveles de prórroga sin fin (hasta `MAX_LEVELS`); `withLevelAhead` en `timer.ts` deja siempre uno por delante. Tests en `blinds.test.ts`
- `src/lib/prizes.ts`: reparto del bote (`prizes(jugadores, buyIn, premiados)`, escalonado) y `prizePlan` (lo cambiado en la hoja Premios, `PrizeSheet.tsx` desde el lápiz de la tarjeta Premios del Reloj antes de empezar, si cuadra con el bote; guardado en `usePrizeConfig`). Al empezar, buy-in y premios se copian a la partida (`gamePrizes`, `gameBuyIn` en `timer.ts`). Tests en `prizes.test.ts`
- `src/lib/stackCount.ts`: contar un stack por colores, ciegas grandes y cambio del color-up. Lo usa la hoja "Mi stack" del Reloj (`StackCounter.tsx`): empieza con el stack inicial por colores (`Game.startCounts`) y lo contado se guarda con la partida (`Game.myStack`), con lo ganado o perdido desde el inicio. Tests en `stackCount.test.ts`
- `src/lib/format.ts`: `formatNumber` (punto de miles siempre, "4.500"); usarlo en vez de `toLocaleString`
- `src/lib/plan.ts`: `useGamePlan()`, la partida configurada (fichas + ciegas) que usan Ciegas y Reloj
- `src/lib/timer.ts`: lógica pura del cronómetro, basada en marcas de reloj (`endsAt`) para sobrevivir a pantalla bloqueada y recargas; a las 6 horas de juego (`AUTO_PAUSE_MS`, `autoPauseIndex`) se pausa solo una vez, por si la partida se queda olvidada en marcha (la notificación fija y los avisos también acaban ahí); guarda también los jugadores que quedan (eliminaciones apuntadas en el Reloj) y, si la partida tiene nombres, quién cayó y en qué orden (`eliminate`, `finishers`), y las mesas con su botón (`Game.tables`, `gameTables`, `rebalance`, `seatFinalTable`). Tests en `timer.test.ts`
- `src/lib/useGameClock.ts`: reloj de la partida a nivel de App (avanza niveles y avisa aunque se esté en otra pestaña). No guarda la hora en estado de React: lo que pinta el tiempo usa `useNow` (`src/lib/useNow.ts`, o `LiveClock.tsx`) para no redibujar toda la app con cada tic
- `src/lib/notifications.ts`: en el APK, al ir a segundo plano programa notificaciones locales de las próximas subidas (y su aviso previo) y pone la notificación fija del reloj; al volver lo quita todo (`@capacitor/local-notifications` y `@capacitor/app`). Tests en `notifications.test.ts`
- `src/lib/gameStatus.ts`: notificación fija con nivel, ciegas y cuenta atrás (`statusSegments`, nivel a nivel). La pinta un plugin nativo propio con vista propia (`res/layout/notification_game_status.xml`: nivel y ciegas a la izquierda, cuenta atrás grande a la derecha; en pausa, el tiempo que queda fijo), `GameStatus.java` + `GameStatusPlugin.java` en `android/app/src/main/java/com/timba/poker` (registrado en `MainActivity`): cronómetro de Android en cuenta atrás y una alarma que la cambia al acabar cada nivel, sin que la app esté despierta. Canal `timba-partida` (importancia normal, sin sonido ni vibración, para salir en el bloque principal y no en Silenciadas); icono `ic_stat_timba`. Tests en `gameStatus.test.ts`
- `src/lib/backup.ts`: copia de seguridad en JSON (configuración de localStorage salvo la partida en curso, y sonidos propios como data URL). Sección `BackupSection.tsx` de Ajustes; en el APK se comparte con `@capacitor/filesystem` + `@capacitor/share`. Tests en `backup.test.ts`
- `src/lib/alerts.ts`: contexto de Web Audio, vibración y Wake Lock
- `src/lib/announcer.ts`: momentos que se avisan (subida, color-up, aviso previo, eliminación, burbuja, mano a mano, ganador), textos de la voz (con nombres, `knockout()` despide al eliminado con su puesto y premio; se elige en `KnockoutSheet.tsx`) y el cartel a pantalla completa (`AlertBanner.tsx`). Tests en `announcer.test.ts`
- `src/lib/quips.ts`: remates graciosos que la voz añade al azar tras cada frase (sin repetir el anterior; los que piden un nombre solo salen con nombres). Se apagan en Sonido (`AlertConfig.quips`). Lista también en `FRASES.md`, plantilla para cambiar frases. Tests en `quips.test.ts`
- `src/lib/soundChoice.ts`: qué sonido toca en cada momento (`DEFAULT_SOUND` = los de serie, algunos son archivos nuestros; `SYNTH_SOUND` = el generado de cada momento, por si falta el archivo; elegido en ajustes, propio o "sin sonido"; lo que ya no existe vuelve al de serie). Tests en `soundChoice.test.ts`
- `src/assets/sounds/`: audios que van dentro de la app y se pueden elegir para cualquier momento (ver `LEEME.md` ahí)
- `src/lib/sounds.ts`: biblioteca de sonidos de casino generados con Web Audio (`SYNTH`), archivos de `src/assets/sounds/`, sonidos propios (grabados o elegidos, guardados en IndexedDB con `soundStore.ts`) y voz (`speechSynthesis` en web; `@capacitor-community/text-to-speech` en el APK, porque el WebView de Android no tiene voz). `announce()` aplica los ajustes de `useAlertConfig` (sección `SoundSection.tsx` de Ajustes). Ajustes (`SettingsSheet.tsx`) se abre con la rueda de la cabecera en todas las pestañas salvo Inicio (ahí el logotipo va centrado); en el Reloj, con el sonido quitado, sale el aviso «Sin sonido» (`.muted-chip`), que lleva a Ajustes
- `src/lib/roster.ts`: amigos habituales (nombres en mayúsculas o minúsculas se guardan con la inicial en mayúscula) y quién juega hoy (`useRoster`, hoja `PlayersSheet.tsx` desde Inicio). La partida solo lleva nombres si los marcados cuadran con el número de jugadores. Tests en `roster.test.ts`
- `src/lib/seats.ts`: sorteo de asientos y del botón, y botón y ciegas de cada mano (`handRoles`: ciegas a la izquierda del botón saltando eliminados; mano a mano el botón pone la pequeña; si cae el del botón, queda en su asiento vacío). Se sortea en el Reloj antes de empezar (`SeatsCard.tsx`) y se guarda en el roster; con sorteo, los nombres de la partida van en el orden de la mesa y `Game.tables` lleva los asientos y el botón de cada mesa, que se pasa a mano con "Pasar" en la tarjeta de ciegas. Con más de 9 (`MAX_PER_TABLE`) se sortean dos mesas; al caer alguien, si una tiene dos más que la otra se mueve a la siguiente ciega grande de la grande (`balanceMove`, `applyMove`: al asiento del último caído, nunca al del botón) y, cuando caben todos en una, se avisa de la mesa final y se sortea en el Reloj (`finalTableDue`). `SeatTable.tsx` dibuja la mesa en 2.5D solo con CSS (en lista con más de 10); con sorteo, "¿Quién cae?" (`KnockoutSheet.tsx`) se elige tocando el asiento, y tocando la fila del botón se abre la misma mesa solo para mirarla. Tests en `seats.test.ts`
- `src/lib/storage.ts`: configuración y partida en curso guardadas en localStorage. Una sola copia en memoria por clave (`useSyncExternalStore`): un cambio en una pantalla (p. ej. jugadores en Inicio) se ve al momento en las demás
- `src/components/`: pantallas (inicio, calculadora de fichas, editor de sets, estructura de ciegas, reloj) e `Icons.tsx` (iconos SVG propios: no usar emojis ni glifos Unicode como iconos)
- `src/three/chipScene.ts`: escena 3D de Inicio con Three.js (ficha negra y dorada con pica, pila y fichas voladoras con los colores del set elegido). Se carga con `React.lazy` desde `ChipScene.tsx` para que Three.js solo se descargue en Inicio; se para con la app oculta y queda fija con "reducir movimiento"

## Diseño

- Skill de diseño del proyecto: `impeccable` (`.claude/skills/impeccable`), instalada sin sus hooks. Pantallas de app = modo Operate.
- Fuente de display: Fredoka (`@fontsource-variable/fredoka`, empaquetada para funcionar offline) para logotipo, botón principal y números grandes del reloj. Texto normal: fuente del sistema.
- Tema oscuro (tapete verde y dorado), pensado para jugar de noche en la mesa.

Nota: Wake Lock y vibración solo funcionan en contexto seguro (https o localhost) y la vibración no existe en iOS. Abriendo la app por IP de la wifi (http) la pantalla puede apagarse; en el APK de Capacitor funcionan.

Nota: Pokersoup genera estructuras rotas con stacks pequeños (<1000) o duraciones con decimales; por eso usamos nuestro propio cálculo.
