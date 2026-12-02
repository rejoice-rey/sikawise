import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as db from './db'
import { EMPTY_GOALS, POT_NAME, checkChange, formatCedis, localDateString, prettyDate, type Entry, type Goals, type LedgerProblem } from './money'

interface Store {
  entries: Entry[]
  goals: Goals
  ready: boolean
  loadError: string
  skipped: number
  onboarded: boolean
  today: string
  /** Returns an error message to show, or null on success. */
  saveOne: (e: Entry, isEdit: boolean) => Promise<string | null>
  deleteOne: (e: Entry) => Promise<string | null>
  updateGoals: (g: Goals) => Promise<void>
  finishOnboarding: () => void
  retryLoad: () => void
  restore: (entries: Entry[], goals: Goals) => Promise<void>
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error('no store'); return s }

/** Plain-language reason for a refused change, naming the day where the money would run short. */
const shortOn = (p: LedgerProblem, today: string, verb: 'save' | 'delete') =>
  verb === 'save'
    ? `This would leave "${POT_NAME[p.pot]}" short on ${prettyDate(p.date, today)}. Only ${formatCedis(Math.max(0, p.available))} had been put aside by then. Choose a later date, a smaller amount, or record the money you put aside first.`
    : `You cannot delete this yet. "${POT_NAME[p.pot]}" would be short on ${prettyDate(p.date, today)}, because money was taken out after it. Fix or delete that later entry first.`

export function StoreProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [goals, setGoals] = useState<Goals>(EMPTY_GOALS)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [skipped, setSkipped] = useState(0)
  const [onboarded, setOnboarded] = useState(true) // avoid a flash of onboarding before load
  const [today, setToday] = useState(localDateString())

  const load = useCallback(() => {
    setLoadError('')
    db.loadAll()
      .then((l) => { setEntries(l.entries); setGoals(l.goals); setOnboarded(l.onboarded); setSkipped(l.skipped) })
      .catch(() => setLoadError('SikaWise could not open the records on this phone.'))
      .finally(() => setReady(true))
  }, [])
  useEffect(() => {
    load()
    try { navigator.storage?.persist?.() } catch { /* optional */ }
  }, [load])

  // keep "today" correct when the app stays open past midnight
  useEffect(() => {
    const tick = () => setToday(localDateString())
    const id = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])

  const saveOne = useCallback(async (e: Entry, isEdit: boolean) => {
    const next = isEdit ? entries.map((x) => (x.id === e.id ? e : x)) : [...entries, e]
    const c = checkChange(entries, next)
    if (!c.ok) return shortOn(c.problem, today, 'save')
    try { await db.saveEntry(e) } catch { return 'Could not save on this phone. Your entry was not saved. Try again.' }
    setEntries(next)
    return null
  }, [entries, today])

  const deleteOne = useCallback(async (e: Entry) => {
    const next = entries.filter((x) => x.id !== e.id)
    const c = checkChange(entries, next)
    if (!c.ok) return shortOn(c.problem, today, 'delete')
    try { await db.removeEntry(e.id) } catch { return 'Could not delete on this phone. Try again.' }
    setEntries(next)
    return null
  }, [entries, today])

  const updateGoals = useCallback(async (g: Goals) => { await db.saveGoals(g); setGoals(g) }, [])
  const finishOnboarding = useCallback(() => { setOnboarded(true); db.markOnboarded().catch(() => {}) }, [])
  const restore = useCallback(async (es: Entry[], g: Goals) => {
    await db.replaceAll(es, g)
    setEntries(es); setGoals(g)
  }, [])

  const value = useMemo<Store>(() => ({ entries, goals, ready, loadError, skipped, onboarded, today, saveOne, deleteOne, updateGoals, finishOnboarding, retryLoad: load, restore }),
    [entries, goals, ready, loadError, skipped, onboarded, today, saveOne, deleteOne, updateGoals, finishOnboarding, load, restore])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
