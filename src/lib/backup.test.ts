import { describe, expect, it } from 'vitest'
import { BACKUP_KEYS, backupFileName, backupSummary, buildBackup, parseBackup } from './backup'

const stored: Record<string, string> = {
  'timba:chips': JSON.stringify({ sets: [{ id: 'a' }, { id: 'b' }], players: 6 }),
  'timba:roster': JSON.stringify({ names: ['Ana', 'Dani', 'Iván'], playing: [] }),
  'timba:game': JSON.stringify({ game: { index: 3 } }),
  'timba:blinds': '{roto',
}
const getItem = (key: string) => stored[key] ?? null

describe('copia de seguridad', () => {
  it('guarda la configuración pero no la partida en curso ni lo roto', () => {
    const backup = buildBackup(getItem, { level: 'data:audio/mpeg;base64,AAAA' }, new Date('2026-11-07T20:00:00Z'))
    expect(Object.keys(backup.settings).sort()).toEqual(['timba:chips', 'timba:roster'])
    expect(backup.settings['timba:roster']).toEqual({ names: ['Ana', 'Dani', 'Iván'], playing: [] })
    expect(backup.savedAt).toBe('2026-11-07T20:00:00.000Z')
    expect(BACKUP_KEYS).not.toContain('timba:game')
  })

  it('se lee de vuelta tal cual y dice qué trae', () => {
    const backup = buildBackup(getItem, { level: 'data:audio/mpeg;base64,AAAA' })
    const read = parseBackup(JSON.stringify(backup))
    expect(read.settings).toEqual(backup.settings)
    expect(read.sounds).toEqual(backup.sounds)
    expect(backupSummary(read)).toBe('2 sets de fichas, 3 amigos, 1 sonido propio')
  })

  it('rechaza archivos que no son copias y descarta lo que no toca', () => {
    expect(() => parseBackup('hola')).toThrow('no es una copia')
    expect(() => parseBackup('{"app":"otra"}')).toThrow('no es una copia')
    expect(() => parseBackup('{"app":"timba","version":2,"settings":{}}')).toThrow('más nueva')
    const read = parseBackup(
      JSON.stringify({
        app: 'timba',
        version: 1,
        settings: { 'timba:game': { game: {} }, 'timba:alerts': { muted: true }, 'timba:prizes': 'raro' },
        sounds: { level: 'https://malo', out: 'data:audio/ogg;base64,AA' },
      }),
    )
    expect(read.settings).toEqual({ 'timba:alerts': { muted: true } })
    expect(read.sounds).toEqual({ out: 'data:audio/ogg;base64,AA' })
    expect(backupSummary(read)).toBe('1 sonido propio')
  })

  it('el archivo lleva la fecha en el nombre', () => {
    expect(backupFileName(new Date('2026-11-07T10:00:00Z'))).toBe('timba-copia-2026-11-07.json')
  })
})
