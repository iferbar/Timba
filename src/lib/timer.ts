import { nextOvertimeLevel, type BlindLevel } from './blinds'
import type { ChipColor } from './chips'
import { BUY_IN, prizes } from './prizes'
import { applyMove, balanceMove, MAX_PER_TABLE, moveButtonSeat, type GameTable, type TableDraw, type TableMove } from './seats'

/**
 * Estado de una partida en curso. El tiempo se guarda como marcas de reloj
 * (no como un contador), así sigue siendo correcto aunque el móvil bloquee
 * la pantalla o se recargue la app.
 */
export interface Game {
  /** Copia de los niveles al empezar: cambiar la configuración no afecta a la partida */
  levels: BlindLevel[]
  chips: ChipColor[]
  levelMs: number
  index: number
  /** Momento en que acaba el nivel actual si está en marcha; null si está en pausa */
  endsAt: number | null
  /** Tiempo que queda del nivel cuando está en pausa */
  remaining: number
  /** Jugadores y stack con los que empezó (opcionales: partidas guardadas antes no los tienen) */
  players?: number
  stack?: number
  /** Fichas de cada color (id → cuántas) que recibió cada jugador al empezar */
  startCounts?: Record<string, number>
  /** Lo último contado en "Mi stack" en este móvil; sin contar, el stack inicial */
  myStack?: Record<string, number>
  /** Jugadores que siguen vivos; sin apuntar eliminaciones, todos */
  left?: number
  /** Nombres de los jugadores (opcionales: sin nombres solo se cuentan) */
  names?: string[]
  /** Eliminados con nombre por orden de caída: el primero acabó el último */
  out?: string[]
  /** Mesas con sus asientos y su botón (si se sortearon los asientos); con mesa final, una */
  tables?: GameTable[]
  /** Partidas antiguas de una mesa: quién empezó con el botón (names va en el orden de la mesa) */
  dealer?: string
  /** Partidas antiguas de una mesa: asiento (índice en names) que lleva el botón */
  buttonSeat?: number
  /** Buy-in y premios al empezar (partidas guardadas antes no los tienen: 5 € y el reparto escalonado) */
  buyIn?: number
  prizes?: number[]
}

export const gameBuyIn = (game: Game) => game.buyIn ?? BUY_IN

/** Premios de la partida, del 1º al último premiado */
export function gamePrizes(game: Game): number[] {
  return game.prizes ?? (game.players ? prizes(game.players) : [])
}

export function newGame(levels: BlindLevel[], chips: ChipColor[], levelMinutes: number): Game {
  const levelMs = levelMinutes * 60_000
  return { levels, chips, levelMs, index: 0, endsAt: null, remaining: levelMs }
}

export function isRunning(game: Game): boolean {
  return game.endsAt !== null
}

export function remainingMs(game: Game, now: number): number {
  return game.endsAt === null ? game.remaining : Math.max(0, game.endsAt - now)
}

export function play(game: Game, now: number): Game {
  if (game.endsAt !== null || game.remaining <= 0) return game
  return { ...game, endsAt: now + game.remaining }
}

export function pause(game: Game, now: number): Game {
  if (game.endsAt === null) return game
  return { ...game, endsAt: null, remaining: Math.max(0, game.endsAt - now) }
}

/**
 * Deja siempre un nivel por delante del actual: al llegar al último se añade
 * otro de prórroga, así la partida nunca se queda parada (hasta MAX_LEVELS).
 */
export function withLevelAhead(game: Game, index = game.index): Game {
  let levels = game.levels
  while (index >= levels.length - 1) {
    const extra = nextOvertimeLevel(
      levels,
      game.chips.map((c) => c.value),
      game.levelMs / 60_000,
    )
    if (!extra) break
    levels = [...levels, extra]
  }
  return levels === game.levels ? game : { ...game, levels }
}

/** Horas de juego tras las que el reloj se pausa solo (partida olvidada en marcha) */
export const AUTO_PAUSE_MS = 6 * 60 * 60_000

/** Primer nivel que empieza pasadas AUTO_PAUSE_MS de juego: al llegar a él, el reloj se pausa */
export const autoPauseIndex = (game: Game) => Math.ceil(AUTO_PAUSE_MS / game.levelMs)

/**
 * Avanza los niveles que hayan terminado. Si se acaba el último posible, se
 * queda a 0. Al llegar a las 6 horas de juego se pausa al empezar el nivel
 * (una sola vez: si se reanuda, sigue sin volver a pararse).
 */
export function tick(game: Game, now: number): Game {
  if (game.endsAt === null || now < game.endsAt) return game
  let { index, endsAt } = game
  let next = game
  while (now >= endsAt) {
    next = withLevelAhead(next, index)
    if (index >= next.levels.length - 1) break
    index++
    endsAt += game.levelMs
    if (index === autoPauseIndex(game)) {
      return { ...withLevelAhead(next, index), index, endsAt: null, remaining: game.levelMs }
    }
  }
  next = withLevelAhead(next, index)
  if (now >= endsAt) return { ...next, index, endsAt: null, remaining: 0 }
  return { ...next, index, endsAt }
}

/** Salta a un nivel con el tiempo completo, sin cambiar si estaba en marcha */
export function goTo(game: Game, index: number, now: number): Game {
  const next = withLevelAhead(game, Math.max(index - 1, 0))
  const i = Math.min(Math.max(index, 0), next.levels.length - 1)
  const running = isRunning(game)
  return withLevelAhead({
    ...next,
    index: i,
    endsAt: running ? now + game.levelMs : null,
    remaining: game.levelMs,
  })
}

export function playersLeft(game: Game): number | undefined {
  return game.left ?? game.players
}

/** Apunta una eliminación (o la deshace): entre 1 y los jugadores que empezaron */
export function setPlayersLeft(game: Game, left: number): Game {
  if (!game.players) return game
  return { ...game, left: Math.min(game.players, Math.max(1, left)) }
}

/** Jugadores con nombre que siguen vivos */
export function alivePlayers(game: Game): string[] {
  const out = game.out ?? []
  return (game.names ?? []).filter((n) => !out.includes(n))
}

/** Apunta que ha caído un jugador con nombre; su puesto es el número de vivos que había */
export function eliminate(game: Game, name: string): Game {
  const alive = alivePlayers(game)
  if (!game.players || alive.length <= 1 || !alive.includes(name)) return game
  const out = [...(game.out ?? []), name]
  return { ...game, out, left: game.players - out.length }
}

/**
 * Devuelve a la partida al último eliminado (por si se apuntó mal). Si ya no
 * tiene asiento (se juntaron las mesas tras caer él), se sienta en la mesa con
 * menos gente.
 */
export function undoElimination(game: Game): Game {
  if (!game.players || !game.out?.length) return game
  const back = game.out.at(-1)!
  const out = game.out.slice(0, -1)
  let tables = game.tables
  if (tables && back && !tables.some((t) => t.seats.includes(back))) {
    const alive = tables.map((t) => t.seats.filter((n) => !out.includes(n)).length)
    const to = alive.indexOf(Math.min(...alive))
    tables = tables.map((t, i) => (i === to ? { ...t, seats: [...t.seats, back] } : t))
  }
  return { ...game, out, left: game.players - out.length, ...(tables && { tables }) }
}

/** Quién ha acabado en cada puesto ya decidido (1 = ganador) */
export function finishers(game: Game): Map<number, string> {
  const places = new Map<number, string>()
  const players = game.players
  if (!players) return places
  game.out?.forEach((name, i) => places.set(players - i, name))
  const alive = alivePlayers(game)
  if (game.names && alive.length === 1) places.set(1, alive[0])
  return places
}

/** Mesas de la partida a partir de lo que se sorteó antes de empezar */
export function tablesFromDraw(tables: TableDraw[]): GameTable[] {
  return tables.map((t) => ({ seats: t.seats, buttonSeat: Math.max(0, t.seats.indexOf(t.dealer)) }))
}

/**
 * Mesas con su botón, o undefined si no se sortearon los asientos. Las
 * partidas de una mesa empezadas con versiones antiguas las sacan de names y
 * del botón (o de quién repartió primero).
 */
export function gameTables(game: Game): GameTable[] | undefined {
  if (game.tables) return game.tables
  if (!game.names) return undefined
  const seat = game.buttonSeat ?? (game.dealer ? game.names.indexOf(game.dealer) : -1)
  return seat >= 0 ? [{ seats: game.names, buttonSeat: seat }] : undefined
}

/** Pasa el botón de una mesa a la mano siguiente (step -1: lo devuelve si se tocó de más) */
export function moveButton(game: Game, step: 1 | -1, table = 0): Game {
  const tables = gameTables(game)
  if (!tables?.[table]) return game
  const out = game.out ?? []
  return {
    ...game,
    tables: tables.map((t, i) =>
      i === table ? { ...t, buttonSeat: moveButtonSeat(t.seats, out, t.buttonSeat, step) } : t,
    ),
  }
}

/** Con dos mesas, equilibra si una tiene dos o más jugadores que la otra (y dice quién se ha cambiado) */
export function rebalance(game: Game): { game: Game; move: TableMove | null } {
  const tables = gameTables(game)
  const out = game.out ?? []
  const move = tables && balanceMove(tables, out)
  if (!tables || !move) return { game, move: null }
  return { game: { ...game, tables: applyMove(tables, out, move) }, move }
}

/** Junta las mesas en la mesa final con el sorteo de los que quedan */
export function seatFinalTable(game: Game, draw: TableDraw): Game {
  if (draw.seats.length > MAX_PER_TABLE) return game
  return { ...game, tables: tablesFromDraw([draw]) }
}

export function elapsedMs(game: Game, now: number): number {
  return game.index * game.levelMs + (game.levelMs - remainingMs(game, now))
}

/** Cuenta atrás redondea hacia arriba (no marca 0:00 hasta acabar); el tiempo transcurrido, hacia abajo */
export function formatClock(ms: number, round: (n: number) => number = Math.ceil): string {
  const total = round(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = h > 0 ? m.toString().padStart(2, '0') : m.toString()
  return `${h > 0 ? `${h}:` : ''}${mm}:${s.toString().padStart(2, '0')}`
}
