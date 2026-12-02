import { EMPTY_GOALS, normalizeEntry, normalizeGoals, type Entry, type Goals } from './money'

export const DB_NAME = 'sikawise'
/** v1 had only the "entries" store. v2 adds "settings" (goals, onboarding). Entry records are not rewritten. */
export const DB_VERSION = 2
const ENTRIES = 'entries'
const SETTINGS = 'settings'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(ENTRIES)) db.createObjectStore(ENTRIES, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS, { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Could not open storage'))
    req.onblocked = () => reject(new Error('Storage is busy. Close other SikaWise tabs and try again.'))
  })
}

/** Run a transaction over the given stores. Resolves after the transaction commits. */
async function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(stores, mode)
    let result: T
    let failed: unknown = null
    t.oncomplete = () => { db.close(); failed ? reject(failed) : resolve(result) }
    t.onerror = () => { failed = failed ?? t.error }
    t.onabort = () => { db.close(); reject(failed ?? t.error ?? new Error('Storage error')) }
    Promise.resolve()
      .then(() => fn(t))
      .then((r) => { result = r })
      .catch((err) => { failed = err; try { t.abort() } catch { /* already finished */ } })
  })
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })

export interface Loaded { entries: Entry[]; goals: Goals; onboarded: boolean; skipped: number }

export async function loadAll(): Promise<Loaded> {
  return tx([ENTRIES, SETTINGS], 'readonly', async (t) => {
    const raw = (await req(t.objectStore(ENTRIES).getAll())) as unknown[]
    const entries: Entry[] = []
    for (const r of raw) { const e = normalizeEntry(r); if (e) entries.push(e) }
    const g = (await req(t.objectStore(SETTINGS).get('goals'))) as { value?: unknown } | undefined
    const o = (await req(t.objectStore(SETTINGS).get('onboarded'))) as { value?: unknown } | undefined
    return { entries, goals: normalizeGoals(g?.value) ?? { ...EMPTY_GOALS }, onboarded: o?.value === true, skipped: raw.length - entries.length }
  })
}

export const saveEntry = (e: Entry) => tx([ENTRIES], 'readwrite', (t) => { t.objectStore(ENTRIES).put(e) })
export const removeEntry = (id: string) => tx([ENTRIES], 'readwrite', (t) => { t.objectStore(ENTRIES).delete(id) })
export const saveGoals = (g: Goals) => tx([SETTINGS], 'readwrite', (t) => { t.objectStore(SETTINGS).put({ key: 'goals', value: g }) })
export const markOnboarded = () => tx([SETTINGS], 'readwrite', (t) => { t.objectStore(SETTINGS).put({ key: 'onboarded', value: true }) })

/** Replace every record and the goals in ONE transaction. If anything fails, the transaction aborts and nothing changes. */
export const replaceAll = (entries: Entry[], goals: Goals) =>
  tx([ENTRIES, SETTINGS], 'readwrite', async (t) => {
    const store = t.objectStore(ENTRIES)
    store.clear()
    for (const e of entries) store.put(e) // throws (aborting everything) on a record without an id
    t.objectStore(SETTINGS).put({ key: 'goals', value: goals })
  })
