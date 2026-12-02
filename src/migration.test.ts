import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { loadAll, markOnboarded, removeEntry, replaceAll, saveEntry, saveGoals, DB_VERSION } from './db'
import { buildBackup, parseBackup } from './backup'
import { balances, type Entry } from './money'

// Records exactly as v1 wrote them (database "sikawise", version 1, store "entries" keyed by id).
const v1Records = [
  { id: 'v1-sale', kind: 'sale', pesewas: 12000, date: '2026-11-27', note: '2 shirts', createdAt: 1 },
  { id: 'v1-exp', kind: 'expense', pesewas: 1500, date: '2026-11-27', note: 'transport', createdAt: 2 },
  { id: 'v1-stock', kind: 'stock', pesewas: 8000, date: '2026-11-27', note: '', createdAt: 3 },
  { id: 'v1-saved', kind: 'saved', pesewas: 1000, date: '2026-11-26', note: 'for school', createdAt: 4 },
]

function seedV1(): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('sikawise', 1)
    open.onupgradeneeded = () => { open.result.createObjectStore('entries', { keyPath: 'id' }) }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const t = db.transaction('entries', 'readwrite')
      for (const r of v1Records) t.objectStore('entries').put(r)
      t.oncomplete = () => { db.close(); resolve() }
      t.onerror = () => reject(t.error)
    }
  })
}

beforeEach(() => { globalThis.indexedDB = new IDBFactory() })

describe('upgrade from v1 to v2', () => {
  it('keeps every v1 record intact (integer pesewas, same ids) and adds default goals', async () => {
    await seedV1()
    const out = await loadAll()
    expect(DB_VERSION).toBe(2)
    expect(out.skipped).toBe(0)
    expect([...out.entries].sort((a, b) => a.createdAt - b.createdAt)).toEqual(v1Records)
    expect(out.entries.every((e) => Number.isSafeInteger(e.pesewas))).toBe(true)
    expect(out.goals).toEqual({ stockTarget: null, savingsTarget: null, savingsName: '' })
    expect(out.onboarded).toBe(false)
    expect(balances(out.entries)).toEqual({ stock: 8000, saved: 1000 }) // prior restocking and savings entries count as set aside
  })
  it('v2 writes survive and v1 data stays after reopening', async () => {
    await seedV1()
    await saveGoals({ stockTarget: 20000, savingsTarget: 5000, savingsName: 'School fees' })
    await markOnboarded()
    const out: Entry = { id: 'new', kind: 'stock_out', pesewas: 2000, date: '2026-11-27', note: '', createdAt: 9 }
    await saveEntry(out)
    let again = await loadAll()
    expect(again.entries).toHaveLength(5)
    expect(again.goals.stockTarget).toBe(20000)
    expect(again.onboarded).toBe(true)
    await removeEntry('new')
    again = await loadAll()
    expect(again.entries).toHaveLength(4)
  })
  it('a fresh install starts empty', async () => {
    const out = await loadAll()
    expect(out.entries).toEqual([])
  })
})

describe('v2 records (with goals, set-aside withdrawals) survive the upgrade to v3 code', () => {
  it('opens a database written by the previous v2 build and keeps goals, withdrawals and categories', async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('sikawise', 2)
      open.onupgradeneeded = () => { open.result.createObjectStore('entries', { keyPath: 'id' }); open.result.createObjectStore('settings', { keyPath: 'key' }) }
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const t = db.transaction(['entries', 'settings'], 'readwrite')
        t.objectStore('entries').put({ id: 'x1', kind: 'expense', pesewas: 1500, date: '2026-11-27', note: '', createdAt: 1, category: 'Transport' })
        t.objectStore('entries').put({ id: 'x2', kind: 'stock', pesewas: 8000, date: '2026-11-27', note: '', createdAt: 2 })
        t.objectStore('entries').put({ id: 'x3', kind: 'stock_out', pesewas: 2000, date: '2026-11-27', note: '', createdAt: 3 })
        t.objectStore('settings').put({ key: 'goals', value: { stockTarget: 20000, savingsTarget: 5000, savingsName: 'School fees' } })
        t.objectStore('settings').put({ key: 'onboarded', value: true })
        t.oncomplete = () => { db.close(); resolve() }
        t.onerror = () => reject(t.error)
      }
    })
    const out = await loadAll()
    expect(out.entries).toHaveLength(3)
    expect(out.entries.find((e) => e.id === 'x1')?.category).toBe('Transport')
    expect(out.entries.find((e) => e.id === 'x1')?.method).toBeUndefined() // old entries have no label
    expect(balances(out.entries).stock).toBe(6000)
    expect(out.goals).toEqual({ stockTarget: 20000, savingsTarget: 5000, savingsName: 'School fees' })
    expect(out.onboarded).toBe(true)
  })
  it('a payment label survives save, reload and backup round trip', async () => {
    await saveEntry({ id: 'm1', kind: 'sale', pesewas: 4550, date: '2026-11-27', note: '', createdAt: 1, method: 'momo' })
    const { entries, goals } = await loadAll()
    expect(entries[0].method).toBe('momo')
    const parsed = parseBackup(JSON.stringify(buildBackup(entries, goals)))
    expect(parsed.ok && parsed.backup.entries[0].method).toBe('momo')
  })
})

describe('backup and restore', () => {
  it('round-trips records and goals exactly', async () => {
    await seedV1()
    await saveGoals({ stockTarget: 20000, savingsTarget: 5000, savingsName: 'School fees' })
    const { entries, goals } = await loadAll()
    const text = JSON.stringify(buildBackup(entries, goals))
    const parsed = parseBackup(text)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    globalThis.indexedDB = new IDBFactory() // a clean browser profile
    await replaceAll(parsed.backup.entries, parsed.backup.goals)
    const restored = await loadAll()
    expect([...restored.entries].sort((a, b) => a.createdAt - b.createdAt)).toEqual(v1Records)
    expect(restored.goals).toEqual(goals)
  })
  it('validates before changing anything', () => {
    const good = buildBackup([v1Records[0] as Entry], { stockTarget: null, savingsTarget: null, savingsName: '' })
    const bad = (mut: (b: any) => void) => { const b = JSON.parse(JSON.stringify(good)); mut(b); return parseBackup(JSON.stringify(b)) }
    expect(parseBackup('not json').ok).toBe(false)
    expect(parseBackup('{"hello":1}').ok).toBe(false)
    expect(bad((b) => { b.schema = 99 }).ok).toBe(false)
    expect(bad((b) => { b.entries[0].pesewas = 1.5 }).ok).toBe(false)
    expect(bad((b) => { b.entries[0].kind = 'profit' }).ok).toBe(false)
    expect(bad((b) => { b.entries.push({ ...b.entries[0] }) }).ok).toBe(false) // duplicate id
    expect(bad((b) => { b.goals.stockTarget = -5 }).ok).toBe(false)
    expect(bad((b) => { b.entries.push({ id: 'z', kind: 'stock_out', pesewas: 100, date: '2026-11-27', note: '', createdAt: 1 }) }).ok).toBe(false) // withdraws more than put in
    expect(bad(() => {}).ok).toBe(true)
  })
  it('accepts a v1-style backup with no goals', () => {
    const r = parseBackup(JSON.stringify({ app: 'SikaWise', schema: 1, entries: v1Records }))
    expect(r.ok).toBe(true)
  })
  it('a failed restore leaves the current records untouched', async () => {
    await seedV1()
    const before = await loadAll()
    const broken = [{ ...v1Records[0], id: 'ok-one' }, { kind: 'sale' }] as unknown as Entry[] // second record has no id -> put() throws inside the transaction
    await expect(replaceAll(broken, { stockTarget: null, savingsTarget: null, savingsName: '' })).rejects.toBeTruthy()
    const after = await loadAll()
    expect(after.entries.map((e) => e.id).sort()).toEqual(before.entries.map((e) => e.id).sort())
    expect(after.goals).toEqual(before.goals)
  })
})
