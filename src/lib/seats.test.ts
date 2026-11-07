import { describe, expect, it } from 'vitest'
import {
  applyMove,
  balanceMove,
  drawMatches,
  drawNames,
  drawSeats,
  drawSpeech,
  finalTableDue,
  firstHand,
  handRoles,
  MAX_PER_TABLE,
  moveButtonSeat,
  type GameTable,
} from './seats'

const names = ['Ana', 'Dani', 'Iván', 'Laura', 'Marta']
const many = Array.from({ length: 14 }, (_, i) => `J${i + 1}`)

/** Generador con semilla para que el sorteo se pueda repetir */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

describe('drawSeats', () => {
  it('sienta a todos una sola vez en una mesa y elige el botón entre ellos', () => {
    for (let s = 1; s < 20; s++) {
      const draw = drawSeats(names, seeded(s))
      expect(draw.tables).toHaveLength(1)
      expect([...draw.tables[0].seats].sort()).toEqual(names)
      expect(names).toContain(draw.tables[0].dealer)
    }
  })

  it('no siempre sale el mismo orden', () => {
    const orders = new Set(Array.from({ length: 20 }, (_, s) => drawNames(drawSeats(names, seeded(s + 1))).join()))
    expect(orders.size).toBeGreaterThan(5)
  })

  it(`con más de ${MAX_PER_TABLE} reparte dos mesas iguales (o con uno de diferencia), cada una con su botón`, () => {
    for (const n of [10, 11, 14, 18]) {
      const players = many.concat(['K1', 'K2', 'K3', 'K4']).slice(0, n)
      const draw = drawSeats(players, seeded(n))
      expect(draw.tables).toHaveLength(2)
      const [a, b] = draw.tables
      expect(Math.abs(a.seats.length - b.seats.length)).toBeLessThanOrEqual(1)
      expect([...drawNames(draw)].sort()).toEqual([...players].sort())
      expect(a.seats).toContain(a.dealer)
      expect(b.seats).toContain(b.dealer)
    }
    expect(drawSeats(many.slice(0, 9), seeded(3)).tables).toHaveLength(1)
  })
})

describe('firstHand', () => {
  it('las ciegas van a la izquierda del botón, dando la vuelta a la mesa', () => {
    expect(firstHand({ seats: names, dealer: 'Iván' })).toEqual({ button: 'Iván', small: 'Laura', big: 'Marta' })
    expect(firstHand({ seats: names, dealer: 'Marta' })).toEqual({ button: 'Marta', small: 'Ana', big: 'Dani' })
  })

  it('mano a mano el botón pone la pequeña', () => {
    expect(firstHand({ seats: ['Ana', 'Dani'], dealer: 'Dani' })).toEqual({ button: 'Dani', small: 'Dani', big: 'Ana' })
  })
})

describe('drawMatches', () => {
  it('vale solo con los mismos jugadores', () => {
    const draw = { tables: [{ seats: ['Dani', 'Ana', 'Iván'], dealer: 'Ana' }] }
    expect(drawMatches(draw, ['Ana', 'Dani', 'Iván'])).toBe(true)
    expect(drawMatches(draw, ['Ana', 'Dani'])).toBe(false)
    expect(drawMatches(draw, ['Ana', 'Dani', 'Laura'])).toBe(false)
    expect(drawMatches(undefined, ['Ana'])).toBe(false)
  })

  it('un sorteo guardado por una versión antigua (sin mesas) no vale', () => {
    const old = { seats: ['Ana', 'Dani'], dealer: 'Ana' } as never
    expect(drawMatches(old, ['Ana', 'Dani'])).toBe(false)
  })
})

describe('drawSpeech', () => {
  it('dice quién reparte y quién pone las ciegas', () => {
    expect(drawSpeech({ tables: [{ seats: names, dealer: 'Iván' }] })).toBe(
      'Reparte Iván. Ciega pequeña, Laura. Ciega grande, Marta.',
    )
    expect(drawSpeech({ tables: [{ seats: ['Ana', 'Dani'], dealer: 'Ana' }] })).toBe(
      'Reparte Ana, que pone la ciega pequeña. Ciega grande, Dani.',
    )
  })

  it('con dos mesas, quién reparte en cada una', () => {
    const draw = {
      tables: [
        { seats: ['Ana', 'Dani'], dealer: 'Dani' },
        { seats: ['Iván', 'Laura'], dealer: 'Iván' },
      ],
    }
    expect(drawSpeech(draw)).toBe('Mesa 1: reparte Dani. Mesa 2: reparte Iván.')
  })
})

describe('handRoles', () => {
  it('salta a los eliminados al poner las ciegas', () => {
    // Laura (3) ha caído: tras el botón de Iván (2) la pequeña es Marta y la grande Ana
    const seats = ['Ana', 'Dani', 'Iván', 'Laura', 'Marta']
    expect(handRoles(seats, ['Laura'], 2)).toEqual({ button: 2, small: 4, big: 0 })
  })

  it('si cae el del botón, el botón se queda en su asiento', () => {
    expect(handRoles(names, ['Iván'], 2)).toEqual({ button: 2, small: 3, big: 4 })
  })

  it('mano a mano el botón pone la pequeña', () => {
    expect(handRoles(names, ['Ana', 'Iván', 'Marta'], 1)).toEqual({ button: 1, small: 1, big: 3 })
  })
})

describe('moveButtonSeat', () => {
  it('pasa al siguiente vivo y da la vuelta a la mesa', () => {
    expect(moveButtonSeat(names, [], 1, 1)).toBe(2)
    expect(moveButtonSeat(names, ['Iván', 'Laura'], 1, 1)).toBe(4)
    expect(moveButtonSeat(names, ['Ana'], 4, 1)).toBe(1)
  })

  it('hacia atrás deshace un toque de más', () => {
    expect(moveButtonSeat(names, [], 2, -1)).toBe(1)
    expect(moveButtonSeat(names, [], 0, -1)).toBe(4)
    expect(moveButtonSeat(names, ['Dani'], 2, -1)).toBe(0)
  })
})

describe('dos mesas', () => {
  // Mesa 1: A1..A6 con el botón en A1 (ciegas A2 y A3); mesa 2: B1..B6
  const tables: GameTable[] = [
    { seats: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], buttonSeat: 0 },
    { seats: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'], buttonSeat: 2 },
  ]

  it('con uno de diferencia no se mueve a nadie', () => {
    expect(balanceMove(tables, [])).toBeNull()
    expect(balanceMove(tables, ['B2'])).toBeNull()
  })

  it('con dos de diferencia pasa el que iba a poner la grande en la mano siguiente', () => {
    const out = ['B2', 'B5']
    // En la mesa 1 la grande es A3: en la mano siguiente la pone A4
    expect(balanceMove(tables, out)).toEqual({ name: 'A4', from: 0, to: 1 })
  })

  it('se sienta en el asiento del último que cayó en la otra mesa', () => {
    const out = ['B2', 'B5']
    const move = balanceMove(tables, out)!
    const next = applyMove(tables, out, move)
    expect(next[0].seats).toEqual(['A1', 'A2', 'A3', 'A5', 'A6'])
    expect(next[0].buttonSeat).toBe(0)
    expect(next[1].seats).toEqual(['B1', 'B2', 'B3', 'B4', 'A4', 'B6'])
    expect(balanceMove(next, out)).toBeNull()
  })

  it('si se va alguien de antes del botón, el botón sigue en el mismo jugador', () => {
    const t: GameTable[] = [{ ...tables[0], buttonSeat: 4 }, tables[1]]
    const next = applyMove(t, [], { name: 'A2', from: 0, to: 1 })
    expect(next[0].seats[next[0].buttonSeat]).toBe('A5')
    // Sin nadie caído en la otra mesa, se sienta al final
    expect(next[1].seats.at(-1)).toBe('A2')
  })

  it('toca mesa final cuando ya caben todos en una', () => {
    const out = ['A1', 'B1']
    expect(finalTableDue(tables, out)).toBe(false)
    expect(finalTableDue(tables, [...out, 'B2'])).toBe(true)
    expect(finalTableDue([tables[0]], ['A1'])).toBe(false)
    expect(finalTableDue(undefined, [])).toBe(false)
  })
})

describe('cambio de mesa al asiento del botón', () => {
  it('no se sienta en el asiento vacío del botón', () => {
    const tables: GameTable[] = [
      { seats: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], buttonSeat: 0 },
      { seats: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'], buttonSeat: 1 },
    ]
    // Cae B2, que tenía el botón, y después B5
    const next = applyMove(tables, ['B5', 'B2'], { name: 'A4', from: 0, to: 1 })
    expect(next[1].seats).toEqual(['B1', 'B2', 'B3', 'B4', 'A4', 'B6'])
    const onlyButton = applyMove(tables, ['B2'], { name: 'A4', from: 0, to: 1 })
    expect(onlyButton[1].seats).toEqual(['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A4'])
  })
})
