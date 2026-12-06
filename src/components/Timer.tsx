import { useState, type ReactNode } from 'react'
import { unlockAudio } from '../lib/alerts'
import type { BlindLevel } from '../lib/blinds'
import { formatNumber } from '../lib/format'
import { useGamePlan } from '../lib/plan'
import { drawSeats, drawSpeech, finalTableDue, handRoles, type GameTable, type TableDraw } from '../lib/seats'
import { playDealerSound, speak } from '../lib/sounds'
import { useAlertConfig } from '../lib/storage'
import { useNow } from '../lib/useNow'
import {
  alivePlayers,
  elapsedMs,
  gameTables,
  finishers,
  formatClock,
  gameBuyIn,
  gamePrizes,
  isRunning,
  playersLeft,
  remainingMs,
} from '../lib/timer'
import type { GameClock } from '../lib/useGameClock'
import { formatHours, NoPlan } from './BlindStructure'
import { Chip } from './Chip'
import { KnockoutSheet } from './KnockoutSheet'
import { PrizeSheet } from './PrizeSheet'
import { SeatsCard } from './SeatsCard'
import { StackCounter } from './StackCounter'
import {
  ChipIcon,
  MinusIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PrevIcon,
  RestartIcon,
  StopIcon,
  PassIcon,
  PencilIcon,
  ShuffleIcon,
  UndoIcon,
} from './Icons'

interface Props {
  clock: GameClock
  onGoToChips: () => void
}

const ONE_MINUTE = 60_000

/**
 * Reloj de la partida, pensado para leerse desde la otra punta de la mesa y
 * caber entero en la pantalla: el anillo se vacía a lo largo del nivel y las
 * ciegas van casi tan grandes como el tiempo.
 */
export function Timer({ clock, onGoToChips }: Props) {
  const plan = useGamePlan()
  const { game } = clock
  const now = useNow(game ? isRunning(game) : false)
  const [counting, setCounting] = useState(false)
  // La mesa: 'knockout' para apuntar quién cae, 'view' solo para mirarla
  const [table, setTable] = useState<'knockout' | 'view' | null>(null)
  const [editingPrizes, setEditingPrizes] = useState(false)

  if (!game) {
    if (!plan) return <NoPlan onGoToChips={onGoToChips} />
    const first = plan.levels[0]
    return (
      <div className="screen timer">
        <Ring fraction={1}>
          <span className="timer-clock">{formatClock(plan.levelMinutes * ONE_MINUTE)}</span>
          <span className="ring-label">
            por nivel · {plan.levels.length} niveles · {formatHours(plan.durationMinutes)}
          </span>
        </Ring>
        <Blinds label="Ciegas iniciales" level={first} next={plan.levels[1]} />
        <button className="cta" onClick={() => clock.start(plan)}>
          <PlayIcon />
          <span>Empezar partida</span>
        </button>
        {plan.names && <SeatsCard chipColors={plan.chips.map((c) => c.color)} />}
        <Stats
          items={[
            [plan.players, 'Jugadores'],
            [formatNumber(plan.stack), 'Stack'],
            [`${plan.players * plan.buyIn} €`, 'Bote'],
          ]}
        />
        <Prizes list={plan.prizes} buyIn={plan.buyIn} onEdit={() => setEditingPrizes(true)} />
        <p className="muted center">Los niveles y los premios quedan fijos al empezar.</p>
        {editingPrizes && <PrizeSheet players={plan.players} onClose={() => setEditingPrizes(false)} />}
      </div>
    )
  }

  const level = game.levels[game.index]
  const next = game.levels[game.index + 1]
  const rem = remainingMs(game, now)
  const running = isRunning(game)
  const finished = !running && rem === 0
  const chip = (value: number) => game.chips.find((c) => c.value === value)
  const left = playersLeft(game)
  const winner = left === 1
  const prizeList = gamePrizes(game)
  const averageStack = game.players && game.stack && left ? (game.stack * game.players) / left : null
  // Stack medio en ciegas grandes: dice si la partida va lenta o rápida
  const average = averageStack !== null ? Math.round(averageStack / level.bigBlind) : null
  const retired = game.levels.slice(0, game.index + 1).flatMap((l) => l.colorUp)
  // Con nombres, el − pregunta quién cae y el + devuelve al último eliminado
  const named = Boolean(game.names)
  const alive = alivePlayers(game)
  const places = finishers(game)
  const lastOut = game.out?.at(-1)
  const chipColors = game.chips.map((c) => c.color)
  // Con asientos sorteados: quién reparte y quién pone las ciegas en esta mano, en cada mesa
  const tables = gameTables(game)
  const out = game.out ?? []
  const finalDue = finalTableDue(tables, out)

  return (
    <div className="screen timer">
      {winner ? (
        <Ring fraction={1}>
          <span className="ring-winner">{places.get(1) ?? 'Ganador'}</span>
          {prizeList[0] && <span className="timer-clock">{prizeList[0]} €</span>}
          <span className="ring-label">{places.has(1) ? 'gana la partida' : 'partida terminada'}</span>
        </Ring>
      ) : (
        <Ring fraction={rem / game.levelMs} warning={running && rem <= ONE_MINUTE} paused={!running}>
          <span className="timer-clock">{formatClock(rem)}</span>
          <span className="ring-label">{finished ? 'último nivel' : running ? 'quedan del nivel' : 'en pausa'}</span>
        </Ring>
      )}

      <Blinds
        label={
          <>
            Nivel {level.level}
            {!level.overtime && ` de ${game.levels.filter((l) => !l.overtime).length}`}
            {level.overtime && <span className="badge">Prórroga</span>}
          </>
        }
        level={level}
        next={next}
      >
        {tables &&
          !winner &&
          tables.map((t, i) => (
            <HandRow
              key={i}
              label={tables.length > 1 ? `Mesa ${i + 1}` : undefined}
              table={t}
              out={out}
              onView={() => setTable('view')}
              onPrev={() => clock.prevHand(i)}
              onNext={() => clock.nextHand(i)}
            />
          ))}
      </Blinds>

      {finalDue && !winner && <FinalTableCard alive={alive} onSeat={clock.seatFinalTable} />}

      {level.colorUp.length > 0 && (
        <div className="note">
          {level.colorUp.map((v) => (
            <span key={v} className="set-chip">
              <Chip color={chip(v)?.color ?? '#888'} size={28} value={v} /> Retirad las fichas de {v}
            </span>
          ))}
        </div>
      )}

      {/* Con un solo jugador la partida ha acabado: el botón grande la cierra */}
      {winner ? (
        <button className="cta" onClick={clock.end}>
          <StopIcon />
          <span>Terminar partida</span>
        </button>
      ) : (
        <div className="timer-controls">
          <button className="round-btn" onClick={clock.prev} disabled={game.index === 0} aria-label="Nivel anterior">
            <PrevIcon />
          </button>
          <button className="cta" onClick={clock.toggle} disabled={finished}>
            {running ? <PauseIcon /> : <PlayIcon />}
            <span>{running ? 'Pausar' : 'Reanudar'}</span>
          </button>
          <button className="round-btn" onClick={clock.next} disabled={!next} aria-label="Siguiente nivel">
            <NextIcon />
          </button>
        </div>
      )}

      <Stats
        items={[
          [
            game.players && left ? (
              <span className="mini-stepper">
                <button
                  onClick={() => (named ? setTable('knockout') : clock.setPlayersLeft(left - 1))}
                  disabled={left <= 1}
                  aria-label={named ? 'Apuntar quién cae' : 'Apuntar una eliminación'}
                >
                  <MinusIcon />
                </button>
                <span aria-live="polite">
                  {left}
                  <small>/{game.players}</small>
                </span>
                <button
                  onClick={() => (named ? clock.undoElimination() : clock.setPlayersLeft(left + 1))}
                  disabled={named ? !lastOut : left >= game.players}
                  aria-label={lastOut ? `Deshacer: vuelve ${lastOut}` : 'Deshacer la eliminación'}
                >
                  <PlusIcon />
                </button>
              </span>
            ) : (
              '–'
            ),
            'Quedan',
          ],
          [average !== null ? `${average} BB` : '–', 'Stack medio'],
          [formatClock(elapsedMs(game, now), Math.floor), 'Jugado'],
        ]}
      />

      {game.players && (
        <Prizes
          list={prizeList}
          buyIn={gameBuyIn(game)}
          pot={game.players * gameBuyIn(game)}
          left={left}
          places={places}
        />
      )}

      {!winner && (
        <div className="timer-actions">
          <button className="ghost-btn small" onClick={clock.restartLevel}>
            <RestartIcon />
            Reiniciar
          </button>
          <button className="ghost-btn small accent" onClick={() => setCounting(true)}>
            <ChipIcon />
            Mi stack
          </button>
          <button
            className="ghost-btn small danger"
            onClick={() => {
              if (confirm('¿Terminar la partida?')) clock.end()
            }}
          >
            <StopIcon />
            Terminar
          </button>
        </div>
      )}

      {table && (
        <KnockoutSheet
          viewOnly={table === 'view'}
          alive={alive}
          prize={prizeList[alive.length - 1] ?? 0}
          tables={tables}
          out={game.out}
          chipColors={chipColors}
          onPick={clock.eliminate}
          onClose={() => setTable(null)}
        />
      )}

      {counting && (
        <StackCounter
          chips={game.chips}
          counts={game.myStack ?? game.startCounts ?? {}}
          initial={game.startCounts}
          onChange={clock.setMyStack}
          level={level}
          retired={retired}
          average={averageStack}
          onClose={() => setCounting(false)}
        />
      )}
    </div>
  )
}

/** Quién reparte y quién pone las ciegas en una mesa, con los botones para pasar la mano */
function HandRow({
  label,
  table,
  out,
  onView,
  onPrev,
  onNext,
}: {
  label?: string
  table: GameTable
  out: string[]
  onView: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const { seats } = table
  const roles = handRoles(seats, out, table.buttonSeat)
  const where = label ? ` de la ${label.toLowerCase()}` : ''
  return (
    <div className="blinds-hand">
      <button className="hand-roles" onClick={onView} aria-label={`Ver la mesa${where}`}>
        {label && <span className="hand-table">{label}</span>}
        <span className="table-puck small" aria-label="Botón">
          D
        </span>
        {/* Mano a mano el que reparte pone también la pequeña */}
        {roles.small === roles.button && <small>SB</small>}
        {seats[roles.button]}
        {roles.small !== roles.button && (
          <>
            <small>SB</small>
            {seats[roles.small]}
          </>
        )}
        <small>BB</small>
        {seats[roles.big]}
      </button>
      <button className="hand-btn back" onClick={onPrev} aria-label={`Devolver el botón${where} a la mano anterior`}>
        <UndoIcon />
      </button>
      <button className="hand-btn" onClick={onNext} aria-label={`Pasar el botón${where} a la mano siguiente`}>
        Pasar
        <PassIcon />
      </button>
    </div>
  )
}

/** Ya caben todos en una mesa: se juntan y se sortean los asientos de la mesa final */
function FinalTableCard({ alive, onSeat }: { alive: string[]; onSeat: (draw: TableDraw) => void }) {
  const [alerts] = useAlertConfig()
  const seat = () => {
    unlockAudio()
    const [draw] = drawSeats(alive).tables
    onSeat(draw)
    if (alerts.muted) return
    playDealerSound()
    if (alerts.voice) setTimeout(() => speak(`Mesa final. ${drawSpeech({ tables: [draw] })}`), 700)
  }
  return (
    <section className="card final-table">
      <div>
        <h2>Mesa final</h2>
        <p className="muted">Quedan {alive.length}: juntad las dos mesas en una.</p>
      </div>
      <button className="ghost-btn accent" onClick={seat}>
        <ShuffleIcon />
        Sortear asientos
      </button>
    </section>
  )
}

const RING_R = 46
const RING_C = 2 * Math.PI * RING_R

/** Anillo que se vacía a medida que pasa el nivel; crece hasta llenar el hueco libre */
function Ring({
  fraction,
  warning = false,
  paused = false,
  children,
}: {
  fraction: number
  warning?: boolean
  paused?: boolean
  children: ReactNode
}) {
  const f = Math.min(1, Math.max(0, fraction))
  return (
    <div className="ring-area">
      <div className={`ring ${warning ? 'warning' : ''} ${paused ? 'paused' : ''}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="ring-track" cx="50" cy="50" r={RING_R} />
          <circle
            className="ring-bar"
            cx="50"
            cy="50"
            r={RING_R}
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - f)}
            transform="rotate(-90 50 50)"
          />
        </svg>
        <div className="ring-center">{children}</div>
      </div>
    </div>
  )
}

/** Ciegas del nivel en grande y las siguientes al lado, con el color-up que viene (y debajo, quién las pone) */
function Blinds({
  label,
  level,
  next,
  children,
}: {
  label: ReactNode
  level: BlindLevel
  next?: BlindLevel
  children?: ReactNode
}) {
  return (
    <section className="card blinds-now">
      <div className="blinds-main">
        <span className="setup-label">{label}</span>
        <strong>
          {formatNumber(level.smallBlind)} / {formatNumber(level.bigBlind)}
        </strong>
      </div>
      {next && (
        <div className="blinds-next">
          <span className="setup-label">Siguiente</span>
          <strong>
            {formatNumber(next.smallBlind)} / {formatNumber(next.bigBlind)}
          </strong>
          {next.colorUp.length > 0 && <small>retirar {next.colorUp.join(', ')}</small>}
        </div>
      )}
      {children}
    </section>
  )
}

function Stats({ items }: { items: [ReactNode, string][] }) {
  return (
    <div className="timer-stats">
      {items.map(([value, label]) => (
        <div key={label}>
          <strong>{value}</strong>
          <span className="setup-label">{label}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * Premios del 1º al último premiado; se cambian antes de empezar (onEdit).
 * Con la partida en marcha marca los puestos ya decididos (con su nombre) y el siguiente.
 */
function Prizes({
  list,
  buyIn,
  pot,
  left,
  places,
  onEdit,
}: {
  list: number[]
  buyIn: number
  pot?: number
  left?: number
  places?: Map<number, string>
  onEdit?: () => void
}) {
  const bubble = left === list.length + 1
  const headsUp = left === 2
  return (
    <section className="card prizes">
      <div className="card-head">
        <h2>
          Premios
          {bubble && <span className="badge">Burbuja</span>}
          {headsUp && <span className="badge">Mano a mano</span>}
        </h2>
        {pot !== undefined && (
          <span className="setup-label">
            Bote <strong>{pot} €</strong>
          </span>
        )}
        {onEdit && (
          <button className="icon-btn" onClick={onEdit} aria-label="Cambiar los premios">
            <PencilIcon />
          </button>
        )}
      </div>
      <ol>
        {list.map((amount, i) => {
          const place = i + 1
          const done = left !== undefined && place > left
          const upNext = left !== undefined && left > 1 && place === left
          const name = places?.get(place)
          return (
            // Con nombre el puesto decidido se lee entero: es la clasificación
            <li key={i} className={`${i === 0 ? 'first' : ''} ${done && !name ? 'done' : ''} ${upNext ? 'next' : ''}`}>
              <span className="setup-label">{place}º</span>
              <strong>{amount} €</strong>
              {name ? (
                <small className="prize-name">{name}</small>
              ) : upNext ? (
                <small>siguiente</small>
              ) : (
                list.length > 1 && amount === buyIn && <small>reintegro</small>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
