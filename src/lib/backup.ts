import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { deleteStoredSound, loadStoredSounds, saveStoredSound } from './soundStore'

/**
 * Copia de seguridad: toda la configuración (sets de fichas, ciegas, sonido,
 * premios y amigos) y los sonidos propios en un archivo JSON. Sirve para no
 * perderla al borrar datos o reinstalar, y para pasársela a otro móvil. La
 * partida en curso no va: es de esa noche.
 */

/** Lo que se guarda de localStorage (ver storage.ts) */
export const BACKUP_KEYS = ['timba:chips', 'timba:blinds', 'timba:alerts', 'timba:prizes', 'timba:roster'] as const

export interface Backup {
  app: 'timba'
  version: 1
  /** Fecha de la copia (ISO) */
  savedAt: string
  settings: Partial<Record<(typeof BACKUP_KEYS)[number], unknown>>
  /** Sonidos propios por momento, como data URL */
  sounds: Record<string, string>
}

/** Arma la copia con lo guardado (getItem se puede cambiar en los tests) */
export function buildBackup(
  getItem: (key: string) => string | null,
  sounds: Record<string, string>,
  now = new Date(),
): Backup {
  const settings: Backup['settings'] = {}
  for (const key of BACKUP_KEYS) {
    const raw = getItem(key)
    if (raw === null) continue
    try {
      settings[key] = JSON.parse(raw)
    } catch {
      // Un valor roto no se copia
    }
  }
  return { app: 'timba', version: 1, savedAt: now.toISOString(), settings, sounds }
}

/** Lee un archivo de copia; lanza un Error con un mensaje para enseñar si no lo es */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es una copia de Timba.')
  }
  const b = data as Partial<Backup> | null
  if (!b || b.app !== 'timba' || typeof b.settings !== 'object' || b.settings === null) {
    throw new Error('El archivo no es una copia de Timba.')
  }
  if (b.version !== 1) throw new Error('La copia es de una versión más nueva de la app.')
  const settings: Backup['settings'] = {}
  for (const key of BACKUP_KEYS) {
    const value = (b.settings as Record<string, unknown>)[key]
    if (value && typeof value === 'object') settings[key] = value
  }
  const sounds: Record<string, string> = {}
  for (const [event, url] of Object.entries(b.sounds ?? {})) {
    if (typeof url === 'string' && url.startsWith('data:audio/')) sounds[event] = url
  }
  return { app: 'timba', version: 1, savedAt: String(b.savedAt ?? ''), settings, sounds }
}

/** Qué trae una copia, en palabras, para confirmar antes de cargarla */
export function backupSummary(backup: Backup): string {
  const chips = backup.settings['timba:chips'] as { sets?: unknown[] } | undefined
  const roster = backup.settings['timba:roster'] as { names?: unknown[] } | undefined
  const parts: string[] = []
  const sets = chips?.sets?.length ?? 0
  if (sets) parts.push(`${sets} ${sets === 1 ? 'set' : 'sets'} de fichas`)
  const friends = roster?.names?.length ?? 0
  if (friends) parts.push(`${friends} ${friends === 1 ? 'amigo' : 'amigos'}`)
  const sounds = Object.keys(backup.sounds).length
  if (sounds) parts.push(`${sounds} ${sounds === 1 ? 'sonido propio' : 'sonidos propios'}`)
  return parts.length ? parts.join(', ') : 'ajustes'
}

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

async function storedSoundsAsUrls(): Promise<Record<string, string>> {
  try {
    const stored = await loadStoredSounds()
    const out: Record<string, string> = {}
    for (const [key, blob] of stored) out[key] = await blobToDataUrl(blob)
    return out
  } catch {
    return {}
  }
}

/** Nombre del archivo: timba-copia-2026-11-07.json */
export const backupFileName = (date = new Date()) => `timba-copia-${date.toISOString().slice(0, 10)}.json`

/**
 * Guarda la copia: en el navegador se descarga el archivo; en el APK se abre
 * el menú de compartir (Drive, WhatsApp, Archivos…).
 */
export async function exportBackup(): Promise<void> {
  const backup = buildBackup((k) => localStorage.getItem(k), await storedSoundsAsUrls())
  const json = JSON.stringify(backup)
  const name = backupFileName()
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: 'Copia de Timba', files: [uri], dialogTitle: 'Guardar la copia de Timba' })
    return
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Sustituye la configuración y los sonidos propios por los de la copia. Después hay que recargar la app */
export async function restoreBackup(backup: Backup): Promise<void> {
  for (const key of BACKUP_KEYS) {
    const value = backup.settings[key]
    if (value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  }
  try {
    const current = await loadStoredSounds()
    for (const key of current.keys()) if (!(key in backup.sounds)) await deleteStoredSound(key)
    for (const [key, url] of Object.entries(backup.sounds)) {
      await saveStoredSound(key, await (await fetch(url)).blob())
    }
  } catch {
    // Sin IndexedDB: se recupera la configuración, sin sonidos propios
  }
}
