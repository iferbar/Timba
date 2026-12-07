import { describe, expect, it } from 'vitest'
import { blindStructure, MAX_LEVELS, nextOvertimeLevel, payable, type BlindInput } from './blinds'

const base: BlindInput = {
  players: 6,
  startingStack: 385,
  chipValues: [5, 10, 25, 50],
  levelMinutes: 20,
  durationMinutes: 150,
}

describe('blindStructure', () => {
  it('empieza con la ficha más pequeña como ciega pequeña', () => {
    const [first] = blindStructure(base)
    expect(first.smallBlind).toBe(5)
    expect(first.bigBlind).toBe(10)
  })

  it('las ciegas siempre suben y se pagan con las fichas del set', () => {
    for (const players of [5, 6, 9, 18]) {
      const levels = blindStructure({ ...base, players })
      for (let i = 1; i < levels.length; i++) {
        expect(levels[i].bigBlind).toBeGreaterThan(levels[i - 1].bigBlind)
      }
      for (const l of levels) {
        expect(l.smallBlind % 5).toBe(0)
        expect(l.bigBlind).toBe(l.smallBlind * 2)
      }
    }
  })

  it('al llegar a la duración objetivo la ciega grande ronda fichas totales / 12', () => {
    const levels = blindStructure(base)
    const atEnd = levels.find((l) => l.startMinute >= base.durationMinutes)!
    const total = base.players * base.startingStack
    expect(atEnd.bigBlind).toBeGreaterThan(total / 20)
    expect(atEnd.bigBlind).toBeLessThan(total / 6)
  })

  it('marca los niveles posteriores a la duración como prórroga', () => {
    const levels = blindStructure(base)
    expect(levels.filter((l) => !l.overtime)).toHaveLength(8)
    expect(levels.filter((l) => l.overtime).length).toBeGreaterThan(0)
  })

  it('más duración da ciegas más suaves', () => {
    const short = blindStructure({ ...base, durationMinutes: 120 })
    const long = blindStructure({ ...base, durationMinutes: 180 })
    expect(long[4].bigBlind).toBeLessThanOrEqual(short[4].bigBlind)
  })

  it('avisa de cuándo retirar las fichas pequeñas', () => {
    const levels = blindStructure(base)
    const whites = levels.find((l) => l.colorUp.includes(5))
    expect(whites).toBeDefined()
    expect(whites!.smallBlind).toBeGreaterThanOrEqual(20)
  })

  it('junta los color-ups que caerían en niveles seguidos', () => {
    // Con 2 h salían las de 10 en el nivel 6 y las de 25 en el 7
    const levels = blindStructure({ ...base, durationMinutes: 120 })
    expect(levels.find((l) => l.colorUp.includes(25))?.colorUp).toEqual([10, 25])
    for (const durationMinutes of [120, 150, 180, 240]) {
      for (const levelMinutes of [15, 20, 30]) {
        const at = blindStructure({ ...base, durationMinutes, levelMinutes })
          .map((l, i) => (l.colorUp.length ? i : -1))
          .filter((i) => i >= 0)
        for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('funciona con un set cuya ficha más pequeña es 25', () => {
    const levels = blindStructure({ ...base, chipValues: [25, 100, 500], startingStack: 5000 })
    expect(levels[0].bigBlind).toBe(50)
    for (const l of levels) expect(l.smallBlind % 25).toBe(0)
  })
})

describe('payable', () => {
  it('sabe si una cantidad se forma con ciertas fichas', () => {
    expect(payable(75, [25, 50])).toBe(true)
    expect(payable(15, [10, 25, 50])).toBe(false)
  })
})

describe('curva suave', () => {
  // Solo se pasa de ×1,6 si la duración pedida no da para más (muchos jugadores o poco tiempo)
  // Una mesa (5–9) y 2 h 30 o más; con dos mesas o 2 h la curva sí pide subir más deprisa
  it('en partidas normales, pasadas las primeras ciegas ninguna subida pasa de ×1,6', () => {
    for (const players of [5, 6, 7, 8, 9]) {
      for (const durationMinutes of [150, 180, 240]) {
        for (const levelMinutes of [15, 20]) {
          const levels = blindStructure({ ...base, players, durationMinutes, levelMinutes })
          for (let i = 1; i < levels.length; i++) {
            const prev = levels[i - 1].bigBlind
            if (prev >= 40) expect(levels[i].bigBlind / prev).toBeLessThanOrEqual(1.6)
          }
        }
      }
    }
  })

  it('con el set de 200 y 6 jugadores ya no salta de 150 a 250', () => {
    const bbs = blindStructure(base).map((l) => l.bigBlind)
    expect(bbs).not.toContain(250)
    expect(bbs.slice(-5)).toEqual([150, 200, 300, 400, 600])
  })
})

describe('nextOvertimeLevel', () => {
  it('sigue subiendo con valores que se pagan con las fichas que quedan', () => {
    let levels = blindStructure(base)
    for (let i = 0; i < 10; i++) {
      const next = nextOvertimeLevel(levels, base.chipValues, 20)!
      const last = levels.at(-1)!
      expect(next.overtime).toBe(true)
      expect(next.level).toBe(last.level + 1)
      expect(next.startMinute).toBe(last.startMinute + 20)
      expect(next.bigBlind).toBeGreaterThan(last.bigBlind)
      expect(next.bigBlind / last.bigBlind).toBeLessThanOrEqual(2)
      // Las de 5, 10 y 25 ya se retiraron: todo en múltiplos de 50
      expect(next.smallBlind % 50).toBe(0)
      levels = [...levels, next]
    }
  })

  it('para al llegar al tope de niveles', () => {
    const levels = Array.from({ length: MAX_LEVELS }, (_, i) => ({ ...blindStructure(base)[0], level: i + 1 }))
    expect(nextOvertimeLevel(levels, base.chipValues, 20)).toBeNull()
  })
})

describe('sets cuya ficha pequeña deja pocos valores bonitos', () => {
  // Con fichas de 10 (Set 500 Héctor) la curva se atascaba en 60/120 y salían siempre 6 niveles
  const sets: [string, number[], number][] = [
    ['Set 500 Héctor', [10, 20, 50, 100, 500], 3000],
    ['fichas de 1', [1, 5, 25, 100], 1500],
    ['fichas de 20', [20, 100, 500], 3000],
    ['fichas de 100', [100, 500, 1000, 5000], 20000],
  ]

  for (const [name, chipValues, startingStack] of sets) {
    it(`${name}: los niveles cubren la duración pedida y nunca se dobla de golpe`, () => {
      for (const durationMinutes of [120, 180, 240]) {
        const levels = blindStructure({ players: 8, startingStack, chipValues, levelMinutes: 20, durationMinutes })
        expect(levels.filter((l) => !l.overtime)).toHaveLength(durationMinutes / 20)
        expect(levels.filter((l) => l.overtime).length).toBeGreaterThan(0)
        for (let i = 1; i < levels.length; i++) {
          const step = levels[i].bigBlind / levels[i - 1].bigBlind
          expect(step).toBeGreaterThan(1)
          expect(step).toBeLessThanOrEqual(2)
          expect(levels[i].smallBlind % chipValues[0]).toBe(0)
        }
      }
    })
  }

  it('Set 500 Héctor: más duración da más niveles', () => {
    const count = (durationMinutes: number) =>
      blindStructure({ players: 8, startingStack: 3000, chipValues: [10, 20, 50, 100, 500], levelMinutes: 20, durationMinutes })
        .length
    expect(count(180)).toBeGreaterThan(count(120))
    expect(count(240)).toBeGreaterThan(count(180))
  })
  it('Set 500 Héctor con stack profundo: menos duración sube más deprisa y llega a tiempo', () => {
    const input = { players: 8, startingStack: 2440, chipValues: [10, 20, 50, 100, 500], levelMinutes: 20 }
    const at2h = blindStructure({ ...input, durationMinutes: 120 })
    const at2h30 = blindStructure({ ...input, durationMinutes: 150 })
    expect(at2h[5].bigBlind).toBeGreaterThan(at2h30[5].bigBlind)
    // Al acabar el tiempo pedido la ciega grande anda por fichas totales / 12 (antes, menos de la mitad)
    const target = (8 * 2440) / 12
    for (const [levels, minutes] of [[at2h, 120], [at2h30, 150]] as const) {
      const atTarget = levels.find((l) => l.startMinute >= minutes)!
      expect(atTarget.bigBlind).toBeGreaterThan(target / 2.5)
    }
  })

  it('stacks profundos en 2 h 30 o 3 h: la ciega grande llega a tiempo a la meta', () => {
    for (const startingStack of [2440, 3320, 5000]) {
      for (const players of [6, 8]) {
        for (const durationMinutes of [150, 180]) {
          const levels = blindStructure({ players, startingStack, chipValues: [10, 20, 50, 100, 500], levelMinutes: 20, durationMinutes })
          const target = (players * startingStack) / 12
          const atTarget = levels.find((l) => l.startMinute >= durationMinutes)!
          // Antes se quedaba en 0,45–0,75 de la meta: casi una hora más de partida
          expect(atTarget.bigBlind / target).toBeGreaterThanOrEqual(0.74)
          for (let i = 1; i < levels.length; i++) expect(levels[i].bigBlind / levels[i - 1].bigBlind).toBeLessThanOrEqual(2)
        }
      }
    }
  })
})
