/** Más de estos jugadores no caben en una mesa: se juega en dos */
export const MAX_PER_TABLE = 9

/** Una mesa sorteada: los nombres en el orden de la mesa y quién empieza con el botón */
export interface TableDraw {
  seats: string[]
  dealer: string
}

/** Sorteo de asientos: una mesa o, si son más de MAX_PER_TABLE, dos */
export interface SeatDraw {
  tables: TableDraw[]
}

/** Una mesa durante la partida: asientos (los eliminados siguen en el suyo, tachados) y botón de esta mano */
export interface GameTable {
  seats: string[]
  buttonSeat: number
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = out[i]
    out[i] = out[j]
    out[j] = swap
  }
  return out
}

/**
 * Sorteo (Fisher-Yates; random se puede cambiar en los tests). Con más de
 * MAX_PER_TABLE se reparten en dos mesas lo más iguales posible, cada una con
 * su botón.
 */
export function drawSeats(names: string[], random: () => number = Math.random): SeatDraw {
  const all = shuffle(names, random)
  const count = Math.max(1, Math.ceil(all.length / MAX_PER_TABLE))
  const tables: TableDraw[] = []
  let from = 0
  for (let t = 0; t < count; t++) {
    const size = Math.ceil((all.length - from) / (count - t))
    const seats = all.slice(from, from + size)
    from += size
    tables.push({ seats, dealer: seats[Math.floor(random() * seats.length)] })
  }
  return { tables }
}

/** Todos los sentados, mesa a mesa */
export const drawNames = (draw: SeatDraw) => draw.tables.flatMap((t) => t.seats)

/** Asientos (índices) del botón y de las ciegas en una mano */
export interface HandRoles {
  button: number
  small: number
  big: number
}

/** Siguiente asiento con alguien vivo, en el sentido del reloj (step -1: hacia atrás) */
function nextAlive(seats: string[], out: string[], from: number, step: 1 | -1 = 1): number {
  for (let k = 1; k <= seats.length; k++) {
    const i = (from + step * k + seats.length * k) % seats.length
    if (!out.includes(seats[i])) return i
  }
  return from
}

const aliveAt = (seats: string[], out: string[]) => seats.filter((n) => !out.includes(n))

/**
 * Botón y ciegas de una mano: las ciegas van a la izquierda del botón (los
 * siguientes vivos). Mano a mano, el botón pone la pequeña. Si el del botón ha
 * caído, el botón se queda en su asiento vacío hasta la mano siguiente.
 */
export function handRoles(seats: string[], out: string[], buttonSeat: number): HandRoles {
  const alive = aliveAt(seats, out).length
  const small = alive === 2 && !out.includes(seats[buttonSeat]) ? buttonSeat : nextAlive(seats, out, buttonSeat)
  return { button: buttonSeat, small, big: nextAlive(seats, out, small) }
}

/** Botón de la mano siguiente (o de la anterior, para deshacer un toque de más) */
export function moveButtonSeat(seats: string[], out: string[], buttonSeat: number, step: 1 | -1): number {
  return nextAlive(seats, out, buttonSeat, step)
}

/** Botón y ciegas de la primera mano de una mesa, por nombre */
export function firstHand({ seats, dealer }: TableDraw): { button: string; small: string; big: string } {
  const roles = handRoles(seats, [], seats.indexOf(dealer))
  return { button: dealer, small: seats[roles.small], big: seats[roles.big] }
}

/** El sorteo solo vale si los sentados son justo los que juegan hoy (los de versiones antiguas, no) */
export function drawMatches(draw: SeatDraw | undefined, playing: string[]): draw is SeatDraw {
  if (!draw || !Array.isArray(draw.tables)) return false
  const seated = drawNames(draw)
  return seated.length === playing.length && playing.every((name) => seated.includes(name))
}

function tableSpeech(table: TableDraw): string {
  const { button, small, big } = firstHand(table)
  if (button === small) return `Reparte ${button}, que pone la ciega pequeña. Ciega grande, ${big}.`
  return `Reparte ${button}. Ciega pequeña, ${small}. Ciega grande, ${big}.`
}

export function drawSpeech(draw: SeatDraw): string {
  if (draw.tables.length === 1) return tableSpeech(draw.tables[0])
  return draw.tables.map((t, i) => `Mesa ${i + 1}: reparte ${t.dealer}.`).join(' ')
}

/** Un jugador que cambia de mesa para equilibrarlas */
export interface TableMove {
  name: string
  from: number
  to: number
}

/**
 * Si una mesa tiene dos o más jugadores que la otra, pasa uno de la grande a
 * la pequeña: el que iba a poner la ciega grande en la mano siguiente (así
 * nadie se libra de pagar ciegas por cambiarse).
 */
export function balanceMove(tables: GameTable[], out: string[]): TableMove | null {
  if (tables.length < 2) return null
  const counts = tables.map((t) => aliveAt(t.seats, out).length)
  const from = counts.indexOf(Math.max(...counts))
  const to = counts.indexOf(Math.min(...counts))
  if (counts[from] - counts[to] < 2) return null
  const { seats, buttonSeat } = tables[from]
  const { big } = handRoles(seats, out, buttonSeat)
  return { name: seats[nextAlive(seats, out, big)], from, to }
}

/**
 * Sienta al que se cambia en la otra mesa: en el asiento del último que cayó
 * allí, salvo que sea el del botón (o al final, si no hay otro). En su mesa
 * deja de estar.
 */
export function applyMove(tables: GameTable[], out: string[], move: TableMove): GameTable[] {
  return tables.map((table, i) => {
    if (i === move.from) {
      const j = table.seats.indexOf(move.name)
      if (j < 0) return table
      const seats = table.seats.filter((_, k) => k !== j)
      // Si se va el del botón, el botón queda en el asiento anterior y en la mano siguiente pasa al de después
      const buttonSeat = j <= table.buttonSeat ? (table.buttonSeat - 1 + seats.length) % seats.length : table.buttonSeat
      return { seats, buttonSeat }
    }
    if (i === move.to) {
      // En el asiento del botón no: el recién llegado se libraría de las ciegas
      const button = table.seats[table.buttonSeat]
      const emptied = [...out].reverse().find((name) => name !== button && table.seats.includes(name))
      const seats = emptied
        ? table.seats.map((name) => (name === emptied ? move.name : name))
        : [...table.seats, move.name]
      return { ...table, seats }
    }
    return table
  })
}

/** Con dos mesas y ya cabiendo todos en una, toca la mesa final */
export function finalTableDue(tables: GameTable[] | undefined, out: string[]): boolean {
  if (!tables || tables.length < 2) return false
  return tables.reduce((n, t) => n + aliveAt(t.seats, out).length, 0) <= MAX_PER_TABLE
}

export function moveSpeech(move: TableMove): string {
  return `Cambio de mesa: ${move.name} pasa a la mesa ${move.to + 1}.`
}
