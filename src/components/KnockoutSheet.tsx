import { useEffect, useRef } from 'react'
import type { GameTable } from '../lib/seats'
import { CloseIcon } from './Icons'
import { MAX_AROUND, SeatTable } from './SeatTable'

interface Props {
  /** Los que siguen vivos */
  alive: string[]
  /** Premio del puesto en el que cae (0 si no cobra) */
  prize: number
  /** Con asientos sorteados se elige sobre la mesa (o las dos mesas); si no, en una cuadrícula de nombres */
  tables?: GameTable[]
  out?: string[]
  chipColors?: string[]
  /** Abierta desde la fila del botón: solo para mirar, sin apuntar a nadie */
  viewOnly?: boolean
  onPick: (name: string) => void
  onClose: () => void
}

/**
 * Hoja "¿Quién cae?": se toca al eliminado y queda en el puesto que toca. Con
 * asientos sorteados son las mesas, así que sirve también para mirar quién se
 * sienta dónde (tocando fuera se cierra sin apuntar nada).
 */
export function KnockoutSheet({ alive, prize, tables, out = [], chipColors, viewOnly = false, onPick, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const pick = (name: string) => {
    onPick(name)
    ref.current?.close()
  }
  const place = alive.length
  const reward = prize > 0 ? `se lleva ${prize} €` : 'sin premio'
  const onTable = tables && tables.every((t) => t.seats.length <= MAX_AROUND)
  const several = (tables?.length ?? 0) > 1
  const total = tables?.reduce((n, t) => n + t.seats.length, 0) ?? 0

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="knockout-title"
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id="knockout-title">{viewOnly ? (several ? 'Mesas' : 'Mesa') : '¿Quién cae?'}</h2>
          <button className="icon-btn" onClick={() => ref.current?.close()} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </div>
        {onTable ? (
          <>
            {/* Con dos mesas el puesto va arriba y en el centro de cada una, su número */}
            {several && (
              <p className="setup-label">
                {viewOnly ? `${alive.length} de ${total} en juego` : `Queda en ${place}º puesto · ${reward}`}
              </p>
            )}
            {tables.map((t, i) => (
              <SeatTable
                key={i}
                seats={t.seats}
                out={out}
                buttonSeat={t.buttonSeat}
                chipColors={chipColors}
                onPick={viewOnly ? undefined : pick}
                center={
                  several ? (
                    <>
                      <strong>Mesa {i + 1}</strong>
                      <span>{t.seats.filter((n) => !out.includes(n)).length} jugando</span>
                    </>
                  ) : viewOnly ? (
                    <>
                      <strong>
                        {alive.length} de {t.seats.length}
                      </strong>
                      <span>en juego</span>
                    </>
                  ) : (
                    <>
                      <strong>{place}º puesto</strong>
                      <span>{reward}</span>
                    </>
                  )
                }
              />
            ))}
            <p className="muted center">
              {viewOnly
                ? 'Para apuntar quién cae, usa el − de «Quedan».'
                : 'Toca su nombre. Para solo mirar la mesa, toca fuera.'}
            </p>
          </>
        ) : (
          <>
            <p className="setup-label">
              Queda en {place}º puesto · {reward}
            </p>
            <ul className="knockout-grid">
              {alive.map((name) => (
                <li key={name}>
                  <button onClick={() => pick(name)}>{name}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </dialog>
  )
}
