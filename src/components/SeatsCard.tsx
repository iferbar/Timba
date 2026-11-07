import { useEffect, useState } from 'react'
import { unlockAudio } from '../lib/alerts'
import { withQuip } from '../lib/quips'
import { drawMatches, drawNames, drawSeats, drawSpeech, firstHand, MAX_PER_TABLE, type SeatDraw } from '../lib/seats'
import { playDealerSound, playSeatSound, speak } from '../lib/sounds'
import { useAlertConfig, useRoster, type AlertConfig } from '../lib/storage'
import { SeatTable } from './SeatTable'
import { ShuffleIcon } from './Icons'

const SEAT_MS = 280
const DEALER_MS = 500

/** Campanas y, si está la voz, quién reparte y quién pone las ciegas (en cada mesa) */
function announceDealer(draw: SeatDraw, alerts: AlertConfig) {
  if (alerts.muted) return
  playDealerSound()
  const speech = withQuip(drawSpeech(draw), 'draw', { reparte: draw.tables[0].dealer }, alerts.quips)
  if (alerts.voice) setTimeout(() => speak(speech), 700)
}

/**
 * Sorteo de asientos y del botón antes de empezar: los nombres van saliendo
 * uno a uno con un ruido de ficha y al final se marca quién reparte. Con más
 * de 9 jugadores se sortean dos mesas.
 */
export function SeatsCard({ chipColors }: { chipColors: string[] }) {
  const [roster, setRoster] = useRoster()
  const [alerts] = useAlertConfig()
  const draw = drawMatches(roster.draw, roster.playing) ? roster.draw : undefined
  // Asientos destapados mientras se sortea (contando todas las mesas); null = sin animación en marcha
  const [revealed, setRevealed] = useState<number | null>(null)

  useEffect(() => {
    if (revealed === null || !draw) return
    const last = revealed === drawNames(draw).length
    const id = setTimeout(
      () => {
        if (last) {
          setRevealed(null)
          announceDealer(draw, alerts)
        } else {
          if (!alerts.muted) playSeatSound()
          setRevealed(revealed + 1)
        }
      },
      last ? DEALER_MS : SEAT_MS,
    )
    return () => clearTimeout(id)
  }, [revealed, draw, alerts])

  const shuffle = () => {
    unlockAudio()
    const next = drawSeats(roster.playing)
    setRoster((r) => ({ ...r, draw: next }))
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) announceDealer(next, alerts)
    else setRevealed(0)
  }

  const drawing = revealed !== null
  const several = (draw?.tables.length ?? 0) > 1

  return (
    <section className="card seats-card">
      <div className="card-head">
        <h2>{several ? 'Dos mesas' : 'Asientos'}</h2>
        {draw && !drawing && (
          <button className="link" onClick={shuffle}>
            Sortear otra vez
          </button>
        )}
      </div>
      {draw ? (
        draw.tables.map((table, i) => {
          // Las mesas se destapan una detrás de otra
          const before = draw.tables.slice(0, i).reduce((n, t) => n + t.seats.length, 0)
          const shown = revealed === null ? undefined : Math.max(0, revealed - before)
          const hand = firstHand(table)
          return (
            <div key={i} className="seats-table">
              {several && <h3 className="setup-label">Mesa {i + 1}</h3>}
              <SeatTable
                seats={table.seats}
                buttonSeat={drawing ? undefined : table.seats.indexOf(table.dealer)}
                revealed={shown}
                chipColors={chipColors}
              />
              <p className={`muted center ${drawing ? 'invisible' : ''}`}>
                Reparte <strong>{hand.button}</strong> ·{' '}
                {hand.button === hand.small ? 'pone la pequeña' : `pequeña ${hand.small}`} · grande {hand.big}
              </p>
            </div>
          )
        })
      ) : (
        <>
          <button className="ghost-btn" onClick={shuffle}>
            <ShuffleIcon />
            {roster.playing.length > MAX_PER_TABLE ? 'Sortear las dos mesas' : 'Sortear asientos y botón'}
          </button>
          {roster.playing.length > MAX_PER_TABLE && (
            <p className="muted center">
              Sois {roster.playing.length}: se juega en dos mesas con las mismas ciegas y se juntan en la mesa final.
            </p>
          )}
        </>
      )}
    </section>
  )
}
