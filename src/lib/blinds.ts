export interface BlindInput {
  players: number
  startingStack: number
  /** Valores de las fichas en juego (se ordenan dentro) */
  chipValues: number[]
  levelMinutes: number
  durationMinutes: number
}

export interface BlindLevel {
  level: number
  smallBlind: number
  bigBlind: number
  /** Minutos desde el inicio de la partida */
  startMinute: number
  /** Al empezar este nivel ya se pueden retirar estas fichas (color-up) */
  colorUp: number[]
  /** Nivel posterior a la duración objetivo */
  overtime: boolean
}

/**
 * Como en Pokersoup: al llegar a la duración objetivo la ciega grande ronda
 * las fichas totales entre este número, así la partida tiende a acabar ahí.
 */
const END_BB_DIVISOR = 12
/** Niveles extra por si la partida se alarga */
const OVERTIME_LEVELS = 4
/** Niveles mínimos entre dos color-ups, para no parar la mesa cada dos por tres */
const MIN_COLOR_UP_GAP = 2
const NICE_MANTISSAS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8]
/**
 * Subida a la que se aspira como máximo de un nivel al siguiente (×1,6) una
 * vez pasadas las primeras ciegas (hasta 4 veces la inicial se puede doblar,
 * como 5/10 → 10/20). Es una preferencia, no una barrera: con algunos sets no
 * hay valor que se pague entre medias (con fichas de 10, de 60/120 la
 * siguiente es 100/200) y entonces se sube algo más antes que cortar la
 * estructura.
 */
const MAX_STEP = 1.6
const EARLY_MAX_STEP = 2
/** Lo que cuesta pasarse de MAX_STEP: mucho, para que solo pase cuando no hay otra */
const OVER_STEP_PENALTY = 50
/** Peso de que cada subida se parezca a la anterior frente a seguir la curva ideal */
const SMOOTHNESS = 1
/** Tope de niveles de prórroga que se añaden solos si la partida no acaba */
export const MAX_LEVELS = 60

/**
 * Con stacks profundos la curva pide subir más de ×1,6 por nivel; se deja ese
 * ritmo y un poco más (las cantidades bonitas que se pueden pagar se quedan
 * siempre algo cortas y, sin margen, el retraso se acumulaba: con 2.440 en
 * 2 h 30 la ciega grande llegaba a la mitad de lo previsto y la partida se
 * alargaba casi una hora). Con stacks normales no cambia nada.
 */
const DEEP_STACK_MARGIN = 1.08

/**
 * Subida a la que se aspira como mucho: ×2 al principio y ×1,6 después, salvo
 * que el stack sea tan profundo que la duración elegida pida subir más rápido
 * (hasta ×2): si no, con stacks grandes la partida se alargaba mucho más de lo
 * pensado y daba igual elegir 2 h o 2 h 30.
 */
const maxStep = (from: number, startBB: number, growth: number) => {
  const deep = growth > MAX_STEP ? Math.min(EARLY_MAX_STEP, growth * DEEP_STACK_MARGIN) : MAX_STEP
  return Math.max(from < 4 * startBB ? EARLY_MAX_STEP : MAX_STEP, deep) + 1e-9
}

/** Penalización por subir más de lo que se aspira (0 si no se pasa) */
function overStep(from: number, to: number, startBB: number, growth: number): number {
  const over = Math.log(to / from) - Math.log(maxStep(from, startBB, growth))
  return over > 0 ? OVER_STEP_PENALTY * (1 + over) ** 2 : 0
}

/** Ciegas grandes "bonitas" cuya ciega pequeña se paga con la ficha más baja */
function niceBigBlinds(smallest: number, max: number): number[] {
  const out: number[] = []
  for (let exp = 1; exp <= max * 10; exp *= 10) {
    for (const m of NICE_MANTISSAS) {
      const bb = m * exp
      if (bb % (2 * smallest) === 0 && bb <= max) out.push(bb)
    }
  }
  return out
}

/** ¿Se puede formar esta cantidad con fichas de estos valores? */
export function payable(amount: number, values: number[]): boolean {
  const ok = new Array<boolean>(amount + 1).fill(false)
  ok[0] = true
  for (let a = 1; a <= amount; a++) {
    ok[a] = values.some((v) => v <= a && ok[a - v])
  }
  return ok[amount]
}

/**
 * Ciegas grandes nivel a nivel: valores bonitos lo más cerca posible de la
 * curva ideal, pero buscando la secuencia entera (programación dinámica) para
 * que las subidas se parezcan entre sí y, si se puede, ninguna pase de ×1,6.
 * Así no salen saltos como 150 → 250 → 400 → 500 → 800 al final de la partida.
 */
function smoothBigBlinds(candidates: number[], startBB: number, growth: number, count: number): number[] {
  const c = candidates.includes(startBB) ? candidates : [startBB, ...candidates].sort((a, b) => a - b)
  const logGrowth = Math.log(growth)
  let cost = c.map((v) => (v === startBB ? 0 : Infinity))
  const from: number[][] = []
  for (let i = 1; i < count; i++) {
    const ideal = startBB * Math.pow(growth, i)
    const next = c.map(() => Infinity)
    const prev = c.map(() => -1)
    for (let j = 0; j < c.length; j++) {
      const fit = Math.log(c[j] / ideal) ** 2
      for (let k = 0; k < j; k++) {
        if (cost[k] === Infinity) continue
        const total =
          cost[k] + fit + SMOOTHNESS * (Math.log(c[j] / c[k]) - logGrowth) ** 2 + overStep(c[k], c[j], startBB, growth)
        if (total < next[j]) {
          next[j] = total
          prev[j] = k
        }
      }
    }
    // Sin valores más altos (se acabaron las fichas para pagarlos): se corta aquí
    if (next.every((v) => v === Infinity)) break
    cost = next
    from.push(prev)
  }
  let j = cost.indexOf(Math.min(...cost))
  const out = [c[j]]
  for (let i = from.length - 1; i >= 0; i--) {
    j = from[i][j]
    out.unshift(c[j])
  }
  return out
}

/**
 * Un nivel más de prórroga tras el último, para que la partida nunca se quede
 * parada: sube como los últimos niveles (entre ×1,25 y ×1,6) con un valor
 * bonito que se pague con las fichas que siguen en juego.
 */
export function nextOvertimeLevel(levels: BlindLevel[], chipValues: number[], levelMinutes: number): BlindLevel | null {
  const last = levels.at(-1)
  if (!last || levels.length >= MAX_LEVELS) return null
  const retired = new Set(levels.flatMap((l) => l.colorUp))
  const inPlay = chipValues.filter((v) => v > 0 && !retired.has(v)).sort((a, b) => a - b)
  const smallest = inPlay[0] ?? chipValues[0]
  if (!smallest) return null
  const back = levels.at(-5) ?? levels[0]
  const steps = Math.max(1, levels.length - 1 - levels.indexOf(back))
  const trend = Math.pow(last.bigBlind / back.bigBlind, 1 / steps)
  const ideal = last.bigBlind * Math.min(MAX_STEP, Math.max(1.25, trend))
  // Valores bonitos hasta el doble; si no hay ninguno, el doble (siempre se paga)
  const options = niceBigBlinds(smallest, last.bigBlind * 2).filter((bb) => bb > last.bigBlind)
  const bigBlind = options.length
    ? options.reduce((best, bb) => (Math.abs(Math.log(bb / ideal)) < Math.abs(Math.log(best / ideal)) ? bb : best))
    : last.bigBlind * 2
  return {
    level: last.level + 1,
    smallBlind: bigBlind / 2,
    bigBlind,
    startMinute: last.startMinute + levelMinutes,
    colorUp: [],
    overtime: true,
  }
}

export function blindStructure(input: BlindInput): BlindLevel[] {
  const values = [...new Set(input.chipValues.filter((v) => v > 0))].sort((a, b) => a - b)
  const { players, startingStack, levelMinutes, durationMinutes } = input
  if (values.length === 0 || players < 2 || startingStack <= 0 || levelMinutes <= 0 || durationMinutes <= 0) {
    return []
  }

  const smallest = values[0]
  const totalChips = players * startingStack
  const startBB = 2 * smallest
  const endBB = Math.max(totalChips / END_BB_DIVISOR, startBB * 2)
  const levelsToEnd = durationMinutes / levelMinutes
  const growth = Math.pow(endBB / startBB, 1 / levelsToEnd)

  const candidates = niceBigBlinds(smallest, totalChips * 2)
  const levelCount = Math.ceil(levelsToEnd) + OVERTIME_LEVELS

  const bigBlinds = smoothBigBlinds(candidates, startBB, growth, levelCount)

  const levels: BlindLevel[] = bigBlinds.map((bb, i) => ({
    level: i + 1,
    smallBlind: bb / 2,
    bigBlind: bb,
    startMinute: i * levelMinutes,
    colorUp: [],
    overtime: i * levelMinutes >= durationMinutes,
  }))

  // Una ficha se puede retirar cuando todas las ciegas siguientes se pagan sin
  // ella y además ya es poca cosa (la ciega pequeña vale al menos 4 de ellas).
  let remaining = values
  for (let k = 0; k < values.length - 1; k++) {
    const chip = values[k]
    const without = remaining.filter((v) => v !== chip)
    const from = levels.findIndex(
      (l, i) =>
        l.smallBlind >= 4 * chip &&
        levels.slice(i).every((n) => payable(n.smallBlind, without) && payable(n.bigBlind, without)),
    )
    if (from <= 0) break
    levels[from].colorUp.push(chip)
    remaining = without
  }

  // Si dos color-ups caen casi seguidos se juntan en el segundo: retrasar uno
  // siempre se puede (las ciegas siguen pagándose con las fichas que quedan)
  let next = -1
  for (let i = levels.length - 1; i >= 0; i--) {
    if (levels[i].colorUp.length === 0) continue
    if (next !== -1 && next - i < MIN_COLOR_UP_GAP) {
      levels[next].colorUp.unshift(...levels[i].colorUp)
      levels[i].colorUp = []
    } else {
      next = i
    }
  }

  return levels
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return `${h}:${m.toString().padStart(2, '0')}`
}
