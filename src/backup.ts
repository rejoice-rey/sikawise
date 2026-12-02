import { EMPTY_GOALS, checkBalances, normalizeEntry, normalizeGoals, type Entry, type Goals } from './money'

export const BACKUP_APP = 'SikaWise'
export const BACKUP_SCHEMA = 2
const MAX_BYTES = 10 * 1024 * 1024

export interface BackupFile {
  app: typeof BACKUP_APP
  schema: number
  exportedAt: string
  entries: Entry[]
  goals: Goals
}

export function buildBackup(entries: Entry[], goals: Goals, now: Date = new Date()): BackupFile {
  return { app: BACKUP_APP, schema: BACKUP_SCHEMA, exportedAt: now.toISOString(), entries, goals }
}

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string }

/** Validate a backup before anything on the phone is touched. Accepts v1-style files (no goals). */
export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BYTES) return { ok: false, error: 'This file is too big to be a SikaWise backup.' }
  let data: unknown
  try { data = JSON.parse(text) } catch { return { ok: false, error: 'This is not a SikaWise backup. The file could not be read.' } }
  if (!data || typeof data !== 'object' || (data as Record<string, unknown>).app !== BACKUP_APP) return { ok: false, error: 'This is not a SikaWise backup file.' }
  const d = data as Record<string, unknown>
  if (typeof d.schema !== 'number' || d.schema < 1 || d.schema > BACKUP_SCHEMA) return { ok: false, error: 'This backup was made by a newer version of SikaWise. Update the app and try again.' }
  if (!Array.isArray(d.entries)) return { ok: false, error: 'The backup has no records list.' }
  const entries: Entry[] = []
  const seen = new Set<string>()
  for (let i = 0; i < d.entries.length; i++) {
    const e = normalizeEntry(d.entries[i])
    if (!e) return { ok: false, error: `Record number ${i + 1} in the backup is damaged.` }
    if (seen.has(e.id)) return { ok: false, error: `Record number ${i + 1} in the backup appears twice.` }
    seen.add(e.id)
    entries.push(e)
  }
  const goals = normalizeGoals(d.goals)
  if (!goals) return { ok: false, error: 'The goals in the backup are damaged.' }
  if (!checkBalances(entries).ok) return { ok: false, error: 'The backup takes out more set-aside money than was put in, so it cannot be right.' }
  return { ok: true, backup: { app: BACKUP_APP, schema: d.schema, exportedAt: typeof d.exportedAt === 'string' ? d.exportedAt : '', entries, goals: goals ?? { ...EMPTY_GOALS } } }
}
