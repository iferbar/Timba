import { registerPlugin } from '@capacitor/core'
import { formatNumber } from './format'
import { isRunning, withLevelAhead, type Game } from './timer'

/**
 * Notificación fija del reloj en el APK (plugin nativo GameStatus, en
 * android/app/src/main/java/com/timba/poker): con la app en segundo plano
 * enseña el nivel, las ciegas y la cuenta atrás, que pinta Android solo.
 */
export interface StatusSegment {
  title: string
  text: string
  /** Fin del nivel (ms); sin él, la partida está en pausa y no hay cuenta atrás */
  until?: number
}

interface GameStatusPlugin {
  show(options: { segments: StatusSegment[] }): Promise<void>
  hide(): Promise<void>
}

export const GameStatus = registerPlugin<GameStatusPlugin>('GameStatus')

/** Tramos que se dejan preparados: de sobra para una tarde con el móvil guardado */
const SEGMENTS_AHEAD = 12

const blinds = (sb: number, bb: number) => `${formatNumber(sb)}/${formatNumber(bb)}`

/** Lo que enseña la notificación nivel a nivel, empezando por el actual */
export function statusSegments(game: Game): StatusSegment[] {
  const level = game.levels[game.index]
  if (!level) return []
  if (!isRunning(game) || game.endsAt === null) {
    return [{ title: `En pausa · Nivel ${level.level} · ${blinds(level.smallBlind, level.bigBlind)}`, text: 'Toca para volver a la partida' }]
  }
  const out: StatusSegment[] = []
  let g = game
  for (let k = 0; k < SEGMENTS_AHEAD; k++) {
    g = withLevelAhead(g, game.index + k + 1)
    const now = g.levels[game.index + k]
    const next = g.levels[game.index + k + 1]
    if (!now) break
    const colorUp = next?.colorUp.length ? ` · retirad las de ${next.colorUp.join(' y ')}` : ''
    out.push({
      title: `Nivel ${now.level} · ${blinds(now.smallBlind, now.bigBlind)}`,
      text: next ? `Luego ${blinds(next.smallBlind, next.bigBlind)}${colorUp}` : 'Último nivel',
      until: game.endsAt + k * game.levelMs,
    })
  }
  return out
}
