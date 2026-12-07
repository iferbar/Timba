import { useEffect, useRef } from 'react'
import { unlockAudio, useWakeLock } from './alerts'
import {
  FINAL_TABLE_SPEECH,
  knockout,
  levelSpeech,
  playersEvent,
  playersSpeech,
  queueBanner,
  showBanner,
  warningSpeech,
} from './announcer'
import { prepareNotifications, watchBackground } from './notifications'
import type { GamePlan } from './plan'
import { withQuip, type QuipMoment } from './quips'
import { finalTableDue, moveSpeech, type TableDraw } from './seats'
import { announce } from './sounds'
import { useAlertConfig, useGameStore } from './storage'
import {
  alivePlayers,
  eliminate,
  gameBuyIn,
  gamePrizes,
  gameTables,
  goTo,
  isRunning,
  moveButton,
  newGame,
  pause,
  play,
  playersLeft,
  rebalance,
  remainingMs,
  seatFinalTable,
  setPlayersLeft,
  tablesFromDraw,
  tick,
  undoElimination,
  withLevelAhead,
  type Game,
} from './timer'

const ONE_MINUTE = 60_000
/** Cada cuánto se mira si ha acabado el nivel (el reloj en pantalla lleva su propio tic) */
const CHECK_MS = 250

/** Avisa de que sube el nivel: sonido, voz y cartel en cualquier pestaña */
function announceLevel(game: Game, config: ReturnType<typeof useAlertConfig>[0]) {
  const level = game.levels[game.index]
  const event = level.colorUp.length > 0 ? 'colorUp' : 'level'
  announce(event, withQuip(levelSpeech(level), event, {}, config.quips), config)
  showBanner({
    event,
    title: 'Suben las ciegas',
    big: `${level.smallBlind} / ${level.bigBlind}`,
    subtitle: level.overtime ? `Nivel ${level.level} · prórroga` : `Nivel ${level.level} de ${game.levels.length}`,
    colorUp: level.colorUp.map((value) => ({
      value,
      color: game.chips.find((c) => c.value === value)?.color ?? '#888',
    })),
  })
}

/**
 * Reloj de la partida para toda la app: avanza niveles y avisa aunque se
 * esté mirando otra pestaña. No guarda la hora en el estado de React (eso
 * redibujaría toda la app 4 veces por segundo): lo que pinta el tiempo usa
 * useNow por su cuenta.
 */
export function useGameClock() {
  const [{ game }, setStore] = useGameStore()
  const [alerts] = useAlertConfig()
  const running = game ? isRunning(game) : false
  const prevRemaining = useRef<number | null>(null)
  // Lo último de la partida y los ajustes, para el intervalo y los avisos en segundo plano
  const latest = useRef({ game, alerts })
  latest.current = { game, alerts }

  useEffect(() => {
    if (!game) prevRemaining.current = null
  }, [game])

  useEffect(() => {
    if (!running) return
    const check = () => {
      const { game, alerts } = latest.current
      if (!game) return
      const now = Date.now()
      const next = tick(game, now)
      if (next !== game) {
        if (!isRunning(next) && next.remaining > 0) {
          // Pausa automática a las 6 horas (partida olvidada): cartel sin sonido
          showBanner({ event: 'level', title: 'Reloj en pausa', subtitle: 'Llevabais 6 horas de partida. Dadle a seguir si aún jugáis.' })
        } else if (next.index !== game.index) announceLevel(next, alerts)
        latest.current = { game: next, alerts }
        setStore({ game: next })
      }
      const rem = remainingMs(next, now)
      const prev = prevRemaining.current
      const warnMs = alerts.warnMinutes * ONE_MINUTE
      if (warnMs > 0 && prev !== null && prev > warnMs && rem <= warnMs && rem > 0) {
        announce('warning', withQuip(warningSpeech(alerts.warnMinutes), 'warning', {}, alerts.quips), alerts)
      }
      prevRemaining.current = rem
    }
    check()
    const id = setInterval(check, CHECK_MS)
    return () => clearInterval(id)
  }, [running, setStore])

  // En el APK: avisos del sistema con la app en segundo plano
  useEffect(() => watchBackground(() => latest.current), [])

  // Pantalla encendida durante toda la partida, también en pausa
  useWakeLock(game !== null)

  const update = (fn: (g: Game, t: number) => Game) => {
    const t = Date.now()
    setStore((s) => (s.game ? { game: fn(s.game, t) } : s))
  }

  return {
    game,
    start(plan: GamePlan) {
      unlockAudio()
      void prepareNotifications()
      const t = Date.now()
      const game = withLevelAhead({
        ...newGame(plan.levels, plan.chips, plan.levelMinutes),
        players: plan.players,
        stack: plan.stack,
        startCounts: plan.startCounts,
        buyIn: plan.buyIn,
        prizes: plan.prizes,
        names: plan.names,
        tables: plan.tables && tablesFromDraw(plan.tables),
      })
      setStore({ game: play(game, t) })
    },
    toggle() {
      unlockAudio()
      update((g, t) => (isRunning(g) ? pause(g, t) : play(g, t)))
    },
    next: () => update((g, t) => goTo(g, g.index + 1, t)),
    prev: () => update((g, t) => goTo(g, g.index - 1, t)),
    restartLevel: () => update((g, t) => goTo(g, g.index, t)),
    // Burbuja, mano a mano y ganador se avisan; con ganador el reloj se para solo
    setPlayersLeft: (left: number) => {
      if (game?.players) {
        const prev = playersLeft(game) ?? game.players
        const list = gamePrizes(game)
        const event = playersEvent(prev, Math.max(1, left), list.length)
        if (event) {
          unlockAudio()
          const speech = withQuip(playersSpeech(event, list[0]), event as QuipMoment, {}, alerts.quips)
          announce(event, speech, alerts)
          if (event === 'bubble') showBanner({ event, title: 'Burbuja', subtitle: 'El siguiente en caer se va sin premio' })
          if (event === 'headsUp') showBanner({ event, title: 'Mano a mano', subtitle: 'Quedan dos' })
        }
      }
      update((g, t) => {
        const next = setPlayersLeft(g, left)
        return playersLeft(next) === 1 ? pause(next, t) : next
      })
    },
    /**
     * Con nombres: adiós con su puesto y premio (y burbuja, mano a mano o
     * ganador si toca). Con dos mesas, además, se equilibran o se avisa de la
     * mesa final.
     */
    eliminate: (name: string) => {
      if (!game?.players) return
      const before = alivePlayers(game)
      const alive = before.filter((n) => n !== name)
      if (alive.length === 0 || alive.length === before.length) return
      unlockAudio()
      const list = gamePrizes(game)
      const { event, speech, banner } = knockout(name, before.length, alive, list, gameBuyIn(game))
      // El remate va del momento (ganador, mano a mano, burbuja) o, si no, de cómo se va el eliminado
      const prize = list[before.length - 1] ?? 0
      const moment: QuipMoment =
        event !== 'out' ? (event as QuipMoment) : prize === 0 ? 'outUnpaid' : prize === gameBuyIn(game) ? 'outRefund' : 'outPaid'
      const vars = { nombre: name, ganador: alive[0], jugador1: alive[0], jugador2: alive[1], euros: String(prize) }

      const afterOut = eliminate(game, name)
      const tablesBefore = gameTables(game)
      const finalDue = finalTableDue(gameTables(afterOut), afterOut.out ?? []) && !finalTableDue(tablesBefore, game.out ?? [])
      const { move } = finalDue ? { move: null } : rebalance(afterOut)
      const extra = finalDue ? FINAL_TABLE_SPEECH : move ? moveSpeech(move) : ''

      announce(event, [withQuip(speech, moment, vars, alerts.quips), extra].filter(Boolean).join(' '), alerts)
      showBanner(banner)
      if (finalDue) queueBanner({ event: 'finalTable', title: 'Mesa final', subtitle: 'Juntad las mesas y sortead los asientos en el Reloj' })
      if (move) {
        queueBanner({
          event: 'tableMove',
          title: 'Cambio de mesa',
          big: move.name,
          subtitle: `De la mesa ${move.from + 1} a la mesa ${move.to + 1}`,
          name: true,
        })
      }
      update((g, t) => {
        let next = eliminate(g, name)
        if (!finalTableDue(gameTables(next), next.out ?? [])) next = rebalance(next).game
        return playersLeft(next) === 1 ? pause(next, t) : next
      })
    },
    /** Guarda lo contado en "Mi stack" (null: vuelve al stack inicial) */
    setMyStack: (counts: Record<string, number> | null) =>
      update((g) => ({ ...g, myStack: counts ?? undefined })),
    undoElimination: () => update((g) => undoElimination(g)),
    nextHand: (table = 0) => update((g) => moveButton(g, 1, table)),
    prevHand: (table = 0) => update((g) => moveButton(g, -1, table)),
    /** Junta las mesas con el sorteo de la mesa final */
    seatFinalTable: (draw: TableDraw) => update((g) => seatFinalTable(g, draw)),
    end: () => setStore({ game: null }),
  }
}

export type GameClock = ReturnType<typeof useGameClock>
