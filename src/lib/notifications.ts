import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { formatNumber } from './format'
import { GameStatus, statusSegments } from './gameStatus'
import type { AlertConfig } from './storage'
import { autoPauseIndex, isRunning, withLevelAhead, type Game } from './timer'

/**
 * Notificaciones del APK para cuando la app no está delante: al irse a segundo
 * plano se programan las próximas subidas de ciegas (y su aviso previo) y al
 * volver se borran, porque con la app delante ya avisan el sonido, la voz y el
 * cartel. En la web no hacen nada.
 */

const CHANNEL = 'timba-niveles'
/** Subidas que se dejan programadas: de sobra para una partida con el móvil guardado */
const LEVELS_AHEAD = 12
/** Ids fijos: subidas del 1 al 12 y avisos previos del 101 al 112 */
const LEVEL_ID = 1
const WARN_ID = 101
const ALL_IDS = Array.from({ length: LEVELS_AHEAD }, (_, k) => [LEVEL_ID + k, WARN_ID + k]).flat()

const native = () => Capacitor.isNativePlatform()

let ready: Promise<boolean> | null = null

/** Pide permiso y crea el canal (una vez); false si no se pueden enseñar notificaciones */
export function prepareNotifications(): Promise<boolean> {
  if (!native()) return Promise.resolve(false)
  ready ??= (async () => {
    try {
      const status = await LocalNotifications.requestPermissions()
      if (status.display !== 'granted') return false
      await LocalNotifications.createChannel({
        id: CHANNEL,
        name: 'Subida de ciegas',
        description: 'Avisos del reloj de la partida con la app en segundo plano',
        importance: 5,
        visibility: 1,
        vibration: true,
      })
      return true
    } catch {
      return false
    }
  })()
  return ready
}

/** Avisos que tocan con la partida tal como está: una subida por nivel y, si está puesto, el aviso previo */
export function upcomingNotifications(game: Game, warnMinutes: number): LocalNotificationSchema[] {
  if (!isRunning(game) || game.endsAt === null) return []
  const out: LocalNotificationSchema[] = []
  let g = game
  for (let k = 0; k < LEVELS_AHEAD; k++) {
    g = withLevelAhead(g, game.index + k)
    const level = g.levels[game.index + k + 1]
    if (!level) break
    const at = game.endsAt + k * game.levelMs
    // A las 6 horas el reloj se pausa solo: se avisa de eso y no de más subidas
    if (game.index + k + 1 === autoPauseIndex(game)) {
      out.push({
        id: LEVEL_ID + k,
        channelId: CHANNEL,
        title: 'Reloj en pausa',
        body: 'Llevabais 6 horas de partida. Toca para seguir.',
        schedule: { at: new Date(at), allowWhileIdle: true },
      })
      break
    }
    const colorUp = level.colorUp.length ? ` · Retirad las de ${level.colorUp.join(' y ')}` : ''
    out.push({
      id: LEVEL_ID + k,
      channelId: CHANNEL,
      title: 'Suben las ciegas',
      body: `Nivel ${level.level}: ${formatNumber(level.smallBlind)} / ${formatNumber(level.bigBlind)}${colorUp}`,
      schedule: { at: new Date(at), allowWhileIdle: true },
    })
    const warnAt = at - warnMinutes * 60_000
    if (warnMinutes > 0 && warnAt > Date.now()) {
      out.push({
        id: WARN_ID + k,
        channelId: CHANNEL,
        title: warnMinutes === 1 ? 'Queda 1 minuto' : `Quedan ${warnMinutes} minutos`,
        body: `Luego suben a ${formatNumber(level.smallBlind)} / ${formatNumber(level.bigBlind)}`,
        schedule: { at: new Date(warnAt), allowWhileIdle: true },
      })
    }
  }
  return out
}

/** Quita las programadas y también las que ya salieron (cancel solo quita las pendientes) */
async function cancelAll() {
  await LocalNotifications.cancel({ notifications: ALL_IDS.map((id) => ({ id })) }).catch(() => {})
  await LocalNotifications.removeDeliveredNotificationsById({ ids: ALL_IDS }).catch(() => {})
}

async function scheduleFor(game: Game | null, alerts: AlertConfig) {
  await cancelAll()
  if (!game || alerts.muted) return
  const notifications = upcomingNotifications(game, alerts.warnMinutes)
  if (notifications.length === 0 || !(await prepareNotifications())) return
  await LocalNotifications.schedule({ notifications }).catch(() => {})
}

/** Notificación fija con el reloj (también en pausa y aunque esté silenciado: no suena) */
async function showStatus(game: Game | null) {
  if (!game || !(await prepareNotifications())) return
  const segments = statusSegments(game)
  if (segments.length) await GameStatus.show({ segments }).catch(() => {})
}

/**
 * Programa los avisos y pone la notificación fija del reloj cada vez que la
 * app se va a segundo plano, y lo quita todo al volver. `current` da la partida y los ajustes de ese momento. Devuelve la
 * función para dejar de escuchar.
 */
export function watchBackground(current: () => { game: Game | null; alerts: AlertConfig }): () => void {
  if (!native()) return () => {}
  const onPause = () => {
    const { game, alerts } = current()
    void scheduleFor(game, alerts)
    void showStatus(game)
  }
  const onResume = () => {
    void cancelAll()
    void GameStatus.hide().catch(() => {})
  }
  const pause = App.addListener('pause', onPause)
  const resume = App.addListener('resume', onResume)
  onResume()
  return () => {
    void pause.then((h) => h.remove())
    void resume.then((h) => h.remove())
  }
}
