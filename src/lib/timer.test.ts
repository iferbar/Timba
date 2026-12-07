import { describe, expect, it } from 'vitest'
import type { BlindLevel } from './blinds'
import {
  elapsedMs,
  formatClock,
  goTo,
  isRunning,
  newGame,
  pause,
  play,
  playersLeft,
  remainingMs,
  setPlayersLeft,
  tick,
  autoPauseIndex,
  alivePlayers,
  eliminate,
  moveButton,
  finishers,
  undoElimination,
  gameBuyIn,
  gamePrizes,
  gameTables,
  rebalance,
  seatFinalTable,
  tablesFromDraw,
} from './timer'

const MIN = 60_000
const levels: BlindLevel[] = [5, 10, 15].map((sb, i) => ({
  level: i + 1,
  smallBlind: sb,
  bigBlind: sb * 2,
  startMinute: i * 20,
  colorUp: [],
  overtime: false,
}))

describe('timer', () => {
  it('empieza en pausa con el nivel completo', () => {
    const g = newGame(levels, [], 20)
    expect(isRunning(g)).toBe(false)
    expect(remainingMs(g, 0)).toBe(20 * MIN)
  })

  it('cuenta atrás en marcha y se congela en pausa', () => {
    let g = play(newGame(levels, [], 20), 0)
    expect(remainingMs(g, 5 * MIN)).toBe(15 * MIN)
    g = pause(g, 5 * MIN)
    expect(remainingMs(g, 50 * MIN)).toBe(15 * MIN)
    g = play(g, 50 * MIN)
    expect(remainingMs(g, 55 * MIN)).toBe(10 * MIN)
  })

  it('pasa de nivel al acabar el tiempo', () => {
    const g = tick(play(newGame(levels, [], 20), 0), 21 * MIN)
    expect(g.index).toBe(1)
    expect(remainingMs(g, 21 * MIN)).toBe(19 * MIN)
  })

  it('recupera varios niveles si el móvil estuvo bloqueado', () => {
    const g = tick(play(newGame(levels, [], 20), 0), 45 * MIN)
    expect(g.index).toBe(2)
    expect(remainingMs(g, 45 * MIN)).toBe(15 * MIN)
  })

  it('al acabar el último nivel se queda a 0 y parado', () => {
    const g = tick(play(newGame(levels, [], 20), 0), 90 * MIN)
    expect(g.index).toBe(2)
    expect(isRunning(g)).toBe(false)
    expect(remainingMs(g, 90 * MIN)).toBe(0)
  })

  it('saltar de nivel reinicia el tiempo y respeta la pausa', () => {
    let g = newGame(levels, [], 20)
    g = goTo(g, 1, 0)
    expect(g.index).toBe(1)
    expect(isRunning(g)).toBe(false)
    g = goTo(play(g, 0), 5, 3 * MIN)
    expect(g.index).toBe(2)
    expect(remainingMs(g, 3 * MIN)).toBe(20 * MIN)
  })

  it('calcula el tiempo total de partida', () => {
    const g = tick(play(newGame(levels, [], 20), 0), 25 * MIN)
    expect(elapsedMs(g, 25 * MIN)).toBe(25 * MIN)
  })

  it('formatea el reloj', () => {
    expect(formatClock(20 * MIN)).toBe('20:00')
    expect(formatClock(65_500)).toBe('1:06')
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(85 * MIN)).toBe('1:25:00')
  })
})

describe('jugadores que quedan', () => {
  it('empieza con todos y no baja de 1 ni sube de los que empezaron', () => {
    const game = { ...newGame([], [], 20), players: 8 }
    expect(playersLeft(game)).toBe(8)
    expect(playersLeft(setPlayersLeft(game, 5))).toBe(5)
    expect(playersLeft(setPlayersLeft(game, 0))).toBe(1)
    expect(playersLeft(setPlayersLeft(game, 12))).toBe(8)
  })
})

describe('eliminaciones con nombre', () => {
  const named = { ...newGame(levels, [], 20), players: 4, names: ['Ana', 'Dani', 'Iván', 'Marta'] }

  it('apunta quién cae, cuántos quedan y en qué puesto acaba', () => {
    const g = eliminate(eliminate(named, 'Dani'), 'Marta')
    expect(alivePlayers(g)).toEqual(['Ana', 'Iván'])
    expect(playersLeft(g)).toBe(2)
    expect([...finishers(g)]).toEqual([
      [4, 'Dani'],
      [3, 'Marta'],
    ])
  })

  it('con uno solo vivo, ese es el ganador', () => {
    const g = eliminate(eliminate(eliminate(named, 'Dani'), 'Marta'), 'Ana')
    expect(finishers(g).get(1)).toBe('Iván')
    // Al ganador no se le puede eliminar
    expect(eliminate(g, 'Iván')).toBe(g)
  })

  it('no elimina dos veces ni a quien no juega', () => {
    const g = eliminate(named, 'Dani')
    expect(eliminate(g, 'Dani')).toBe(g)
    expect(eliminate(g, 'Pepe')).toBe(g)
  })

  it('deshacer devuelve al último eliminado', () => {
    const g = undoElimination(eliminate(eliminate(named, 'Dani'), 'Marta'))
    expect(g.out).toEqual(['Dani'])
    expect(playersLeft(g)).toBe(3)
    expect(undoElimination(named)).toBe(named)
  })
})

describe('moveButton', () => {
  it('pasa el botón al siguiente vivo y lo devuelve', () => {
    const g = { ...newGame(levels, [], 20), players: 3, names: ['Ana', 'Dani', 'Iván'], buttonSeat: 0, out: ['Dani'] }
    expect(moveButton(g, 1).tables![0].buttonSeat).toBe(2)
    expect(moveButton(g, -1).tables![0].buttonSeat).toBe(2)
    expect(moveButton(moveButton(g, 1), 1).tables![0].buttonSeat).toBe(0)
  })

  it('una partida empezada sin botón lo saca de quién repartió primero', () => {
    const g = { ...newGame(levels, [], 20), players: 3, names: ['Ana', 'Dani', 'Iván'], dealer: 'Dani' }
    expect(moveButton(g, 1).tables![0].buttonSeat).toBe(2)
  })

  it('sin sorteo no hay botón que mover', () => {
    const g = { ...newGame(levels, [], 20), players: 2, names: ['Ana', 'Dani'] }
    expect(moveButton(g, 1)).toBe(g)
  })
})

describe('premios de la partida', () => {
  it('usa los guardados al empezar; las partidas antiguas, 5 € y el escalonado', () => {
    const game = newGame(levels, [], 20)
    expect(gamePrizes({ ...game, players: 7 })).toEqual([20, 10, 5])
    expect(gameBuyIn(game)).toBe(5)
    expect(gamePrizes({ ...game, players: 7, buyIn: 10, prizes: [50, 20] })).toEqual([50, 20])
    expect(gamePrizes(game)).toEqual([])
  })
})

describe('prórroga sin fin', () => {
  const chips = [5, 10, 25, 50].map((value) => ({ id: String(value), name: '', color: '#fff', value, quantity: 50 }))

  it('al llegar al último nivel añade otro de prórroga y sigue en marcha', () => {
    const g = tick(play(newGame(levels, chips, 20), 0), 45 * MIN)
    expect(g.index).toBe(2)
    expect(g.levels.length).toBeGreaterThan(3)
    const g2 = tick(g, 65 * MIN)
    expect(g2.index).toBe(3)
    expect(isRunning(g2)).toBe(true)
    expect(g2.levels[3].overtime).toBe(true)
    expect(g2.levels[3].bigBlind).toBeGreaterThan(g2.levels[2].bigBlind)
    expect(g2.levels.length).toBeGreaterThan(4)
  })

  it('el botón de siguiente nivel nunca se queda sin nivel', () => {
    let g = newGame(levels, chips, 20)
    for (let i = 0; i < 10; i++) g = goTo(g, g.index + 1, 0)
    expect(g.index).toBe(10)
    expect(g.levels[g.index + 1]).toBeDefined()
  })
})

describe('dos mesas en la partida', () => {
  const a = ['A1', 'A2', 'A3', 'A4', 'A5']
  const b = ['B1', 'B2', 'B3', 'B4', 'B5']
  const twoTables = {
    ...newGame(levels, [], 20),
    players: 10,
    names: [...a, ...b],
    tables: tablesFromDraw([
      { seats: a, dealer: 'A1' },
      { seats: b, dealer: 'B3' },
    ]),
  }

  it('cada mesa pasa su propio botón', () => {
    expect(twoTables.tables.map((t) => t.buttonSeat)).toEqual([0, 2])
    const g = moveButton(twoTables, 1, 1)
    expect(g.tables!.map((t) => t.buttonSeat)).toEqual([0, 3])
  })

  it('equilibra cuando una mesa tiene dos más', () => {
    const g = eliminate(eliminate(twoTables, 'B1'), 'B2')
    const { game, move } = rebalance(g)
    expect(move).toEqual({ name: 'A4', from: 0, to: 1 })
    expect(game.tables![1].seats).toContain('A4')
    expect(game.tables![0].seats).not.toContain('A4')
  })

  it('la mesa final junta a los vivos y deshacer devuelve a quien ya no tenía asiento', () => {
    const g = eliminate(twoTables, 'B1')
    const final = seatFinalTable(g, { seats: alivePlayers(g), dealer: 'A2' })
    expect(final.tables).toHaveLength(1)
    expect(final.tables![0].seats[final.tables![0].buttonSeat]).toBe('A2')
    const back = undoElimination(final)
    expect(back.tables![0].seats).toContain('B1')
  })

  it('las partidas antiguas de una mesa siguen teniendo su botón', () => {
    const old = { ...newGame(levels, [], 20), players: 3, names: ['Ana', 'Dani', 'Iván'], buttonSeat: 1 }
    expect(gameTables(old)).toEqual([{ seats: old.names, buttonSeat: 1 }])
  })
})

describe('pausa automática de partidas olvidadas', () => {
  const chips = [5, 10, 25, 50].map((value) => ({ id: String(value), name: '', color: '#fff', value, quantity: 50 }))
  const HOUR = 60 * MIN

  it('a las 6 horas de juego se pausa al empezar el nivel, con el tiempo entero', () => {
    const g = tick(play(newGame(levels, chips, 20), 0), 17 * HOUR)
    expect(g.index).toBe(autoPauseIndex(g))
    expect(g.index).toBe(18)
    expect(isRunning(g)).toBe(false)
    expect(g.remaining).toBe(20 * MIN)
  })

  it('si se reanuda, sigue sin volver a pararse', () => {
    const paused = tick(play(newGame(levels, chips, 20), 0), 7 * HOUR)
    const resumed = play(paused, 7 * HOUR)
    const later = tick(resumed, 9 * HOUR)
    expect(isRunning(later)).toBe(true)
    expect(later.index).toBe(24)
  })

  it('antes de las 6 horas sigue en marcha', () => {
    const g = tick(play(newGame(levels, chips, 20), 0), 5 * HOUR + 50 * MIN)
    expect(isRunning(g)).toBe(true)
    expect(g.index).toBe(17)
  })
})
