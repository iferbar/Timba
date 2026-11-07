import { formatClock, isRunning, remainingMs, type Game } from '../lib/timer'
import { useNow } from '../lib/useNow'

/** Lo que queda del nivel, refrescándose solo: así quien lo pinta no se redibuja entero cada segundo */
export function LiveClock({ game }: { game: Game }) {
  const now = useNow(isRunning(game))
  return <>{formatClock(remainingMs(game, now))}</>
}
