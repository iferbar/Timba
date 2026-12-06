import { useEffect, useRef } from 'react'
import { BackupSection } from './BackupSection'
import { CloseIcon } from './Icons'
import { SoundSection } from './SoundSection'

/** Ajustes de la app (desde la rueda de la cabecera): sonido y copia de seguridad */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="settings-title"
    >
      <div className="sheet-body settings">
        <div className="sheet-head">
          <h2 id="settings-title">Ajustes</h2>
          <button className="icon-btn" onClick={() => ref.current?.close()} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </div>
        <SoundSection />
        <BackupSection />
      </div>
    </dialog>
  )
}
