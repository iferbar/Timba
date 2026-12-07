import { describe, expect, it } from 'vitest'
import { blindStructure } from './blinds'
import { statusSegments } from './gameStatus'
import { goTo, newGame, pause, play } from './timer'

const chips = [5, 10, 25, 50].map((value) => ({ id: String(value), name: '', color: '#fff', value, quantity: 50 }))
const levels = blindStructure({ players: 6, startingStack: 385, chipValues: [5, 10, 25, 50], levelMinutes: 20, durationMinutes: 150 })

describe('notificación fija del reloj', () => {
  it('un tramo por nivel con su cuenta atrás hasta que sube', () => {
    const start = 1_000_000
    const segments = statusSegments(play(newGame(levels, chips, 20), start))
    expect(segments).toHaveLength(12)
    expect(segments[0]).toEqual({ title: 'Nivel 1 · 5/10', text: 'Luego 10/20', until: start + 20 * 60_000 })
    expect(segments[1].until).toBe(start + 40 * 60_000)
    // Avisa del color-up en el nivel de antes
    const before = segments.findIndex((_, i) => levels[i + 1]?.colorUp.length)
    expect(segments[before].text).toMatch(/retirad las de 5/)
  })

  it('en pausa, un solo tramo con el tiempo que queda, fijo', () => {
    const segments = statusSegments(pause(play(newGame(levels, chips, 20), 0), 60_000))
    expect(segments).toEqual([{ title: 'Nivel 1 · 5/10', text: 'En pausa · toca para volver', clock: '19:00' }])
  })

  it('cerca de las 6 horas acaba en el tramo de la pausa automática', () => {
    // Nivel 16 (índice 15): sube al 17 y al 18; al 19 (índice 18) se pausa
    const g = goTo(play(newGame(levels, chips, 20), 0), 15, 0)
    const segments = statusSegments(g)
    expect(segments).toHaveLength(4)
    expect(segments.at(-1)).toMatchObject({ text: 'En pausa: llevabais 6 horas', clock: '20:00' })
    expect(segments.at(-1)!.until).toBeUndefined()
  })
})
