import { describe, expect, it } from 'vitest'
import { blindStructure } from './blinds'
import { upcomingNotifications } from './notifications'
import { goTo, newGame, pause, play } from './timer'

const chips = [5, 10, 25, 50].map((value) => ({ id: String(value), name: '', color: '#fff', value, quantity: 50 }))
const levels = blindStructure({ players: 6, startingStack: 385, chipValues: [5, 10, 25, 50], levelMinutes: 20, durationMinutes: 150 })

describe('notificaciones en segundo plano', () => {
  it('una por subida a su hora, con el aviso previo antes', () => {
    const start = Date.now()
    const list = upcomingNotifications(play(newGame(levels, chips, 20), start), 1)
    const ups = list.filter((n) => n.id < 100)
    expect(ups).toHaveLength(12)
    expect(ups[0].body).toBe('Nivel 2: 10 / 20')
    expect(ups[0].schedule?.at?.getTime()).toBe(start + 20 * 60_000)
    expect(ups[1].schedule?.at?.getTime()).toBe(start + 40 * 60_000)
    const warn = list.find((n) => n.id === 101)!
    expect(warn.schedule?.at?.getTime()).toBe(start + 19 * 60_000)
    // Más allá de los niveles calculados siguen las de prórroga
    expect(ups.at(-1)!.body).toMatch(/^Nivel 13: /)
  })

  it('en pausa no se programa nada', () => {
    const g = pause(play(newGame(levels, chips, 20), 0), 1000)
    expect(upcomingNotifications(g, 1)).toEqual([])
  })

  it('a las 6 horas avisa de la pausa y no programa más subidas', () => {
    const g = goTo(play(newGame(levels, chips, 20), Date.now()), 15, Date.now())
    const ups = upcomingNotifications(g, 0)
    expect(ups).toHaveLength(3)
    expect(ups.at(-1)!.title).toBe('Reloj en pausa')
  })
})
