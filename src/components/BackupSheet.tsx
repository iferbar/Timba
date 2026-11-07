import { useEffect, useRef, useState } from 'react'
import { backupSummary, exportBackup, parseBackup, restoreBackup, type Backup } from '../lib/backup'
import { CloseIcon, OpenIcon, SaveIcon } from './Icons'

/**
 * Hoja "Copia de seguridad": guardar toda la configuración en un archivo y
 * cargarla en este móvil o en el de otro amigo.
 */
export function BackupSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  // Copia leída del archivo, esperando a que se confirme
  const [pending, setPending] = useState<Backup | null>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const save = async () => {
    setBusy(true)
    setMessage(null)
    try {
      await exportBackup()
      setMessage({ text: 'Copia guardada.' })
    } catch {
      setMessage({ text: 'No se ha podido guardar la copia.', error: true })
    } finally {
      setBusy(false)
    }
  }

  const read = async (file: File | undefined) => {
    if (!file) return
    setMessage(null)
    try {
      setPending(parseBackup(await file.text()))
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'No se ha podido leer el archivo.', error: true })
    }
  }

  const restore = async () => {
    if (!pending) return
    setBusy(true)
    await restoreBackup(pending)
    // Se recarga para que todas las pantallas lean lo nuevo
    location.reload()
  }

  const savedAt = pending?.savedAt ? new Date(pending.savedAt) : null

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="backup-title"
    >
      <div className="sheet-body backup">
        <div className="sheet-head">
          <h2 id="backup-title">Copia de seguridad</h2>
          <button className="icon-btn" onClick={() => ref.current?.close()} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </div>

        {pending ? (
          <>
            <p>
              La copia{savedAt && !isNaN(savedAt.getTime()) ? ` del ${savedAt.toLocaleDateString('es-ES')}` : ''} trae{' '}
              <strong>{backupSummary(pending)}</strong>.
            </p>
            <p className="muted">Sustituye la configuración de este móvil. La partida en curso no se toca.</p>
            <div className="backup-actions">
              <button className="ghost-btn" onClick={() => setPending(null)} disabled={busy}>
                Cancelar
              </button>
              <button className="ghost-btn accent" onClick={restore} disabled={busy}>
                <OpenIcon />
                Cargar copia
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted">
              Sets de fichas, ciegas, premios, amigos, sonido y sonidos propios en un archivo. Sirve para no perderlos
              al reinstalar o para pasárselos a otro móvil.
            </p>
            <div className="backup-actions">
              <button className="ghost-btn accent" onClick={save} disabled={busy}>
                <SaveIcon />
                Guardar copia
              </button>
              <button className="ghost-btn" onClick={() => fileRef.current?.click()} disabled={busy}>
                <OpenIcon />
                Cargar copia
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                void read(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </>
        )}
        {message && (
          <p className={`center ${message.error ? 'deal-warning' : 'muted'}`} role="status">
            {message.text}
          </p>
        )}
      </div>
    </dialog>
  )
}
