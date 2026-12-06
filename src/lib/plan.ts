import { blindStructure, type BlindLevel } from './blinds'
import { distribute, sortedChips, targetStackFor, type ChipColor, type ChipSet } from './chips'
import { prizePlan } from './prizes'
import { gameNames } from './roster'
import { drawMatches, drawNames, type TableDraw } from './seats'
import { useBlindConfig, useChipConfig, usePrizeConfig, useRoster } from './storage'

export interface GamePlan {
  set: ChipSet
  /** Fichas del set ordenadas de menor a mayor valor */
  chips: ChipColor[]
  players: number
  /** Nombres de los que juegan, si están marcados todos; con sorteo, en el orden de la mesa */
  names?: string[]
  /** Mesas sorteadas (una, o dos si son más de 9), con quién empieza con el botón en cada una */
  tables?: TableDraw[]
  stack: number
  /** Fichas de cada color (id → cuántas) que recibe cada jugador */
  startCounts: Record<string, number>
  /** Buy-in en euros y premios del 1º al último premiado */
  buyIn: number
  prizes: number[]
  levelMinutes: number
  durationMinutes: number
  levels: BlindLevel[]
}

/** Partida tal como está configurada en Fichas y Ciegas, o null si no hay reparto válido */
export function useGamePlan(): GamePlan | null {
  const [chipConfig] = useChipConfig()
  const [blindConfig] = useBlindConfig()
  const [roster] = useRoster()
  const [prizeConfig] = usePrizeConfig()

  const set = chipConfig.sets.find((s) => s.id === chipConfig.selectedSetId) ?? chipConfig.sets[0]
  if (!set) return null
  const result = distribute(set, chipConfig.players, targetStackFor(set, chipConfig.stackMode, chipConfig.customStack, chipConfig.players))
  if (!result.ok) return null

  const namesFor = () => {
    const names = gameNames(roster, chipConfig.players)
    if (!names) return {}
    return drawMatches(roster.draw, names) ? { names: drawNames(roster.draw), tables: roster.draw.tables } : { names }
  }

  const chips = sortedChips(set)
  const { stack, perPlayer } = result.distribution
  return {
    set,
    chips,
    players: chipConfig.players,
    ...namesFor(),
    stack,
    startCounts: Object.fromEntries(perPlayer.map((p) => [p.chip.id, p.count])),
    buyIn: prizeConfig.buyIn,
    prizes: prizePlan(chipConfig.players, prizeConfig),
    levelMinutes: blindConfig.levelMinutes,
    durationMinutes: blindConfig.durationMinutes,
    levels: blindStructure({
      players: chipConfig.players,
      startingStack: stack,
      chipValues: chips.map((c) => c.value),
      levelMinutes: blindConfig.levelMinutes,
      durationMinutes: blindConfig.durationMinutes,
    }),
  }
}
