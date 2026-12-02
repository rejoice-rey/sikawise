export type Pot = 'stock' | 'saved'
/** v1 kinds: sale, expense, stock, saved. v2 adds stock_out and saved_out (taking money back out). */
export type Kind = 'sale' | 'expense' | 'stock' | 'stock_out' | 'saved' | 'saved_out'
export const KINDS: Kind[] = ['sale', 'expense', 'stock', 'stock_out', 'saved', 'saved_out']

export interface Entry {
  id: string
  kind: Kind
  pesewas: number // integer pesewas, always > 0
  date: string // YYYY-MM-DD, device local date
  note: string
  createdAt: number
  category?: string // optional, expenses only
  method?: Method // optional, sales and expenses only: how it was paid (a record, not a calculation)
}

export type Method = 'cash' | 'momo'
export const METHODS: Method[] = ['cash', 'momo']
export const METHOD_LABEL: Record<Method, string> = { cash: 'Cash', momo: 'MoMo' }

export interface Goals {
  stockTarget: number | null // pesewas
  savingsTarget: number | null // pesewas
  savingsName: string
  /** What the trader calls the stock goal: "Next bale", "Next restock", ... Optional; older records and backups have none. */
  stockName?: string
}
export const EMPTY_GOALS: Goals = { stockTarget: null, savingsTarget: null, savingsName: '' }
export const STOCK_NAME_SUGGESTIONS = ['Next bale', 'Next restock'] as const
/** The title shown for the stock goal: the trader's own name, or the standard one. */
export const stockTitle = (g: Goals) => (g.stockName ?? '').trim() || POT_NAME.stock

export const MAX_PESEWAS = 99_999_999_999 // GH₵ 999,999,999.99, well inside Number.MAX_SAFE_INTEGER
export const EXPENSE_CATEGORIES = ['Transport', 'Market fee', 'Food', 'Other'] as const

export const POT_NAME: Record<Pot, string> = { stock: 'Money for new stock', saved: 'Savings' }

export function potOf(kind: Kind): Pot | null {
  if (kind === 'stock' || kind === 'stock_out') return 'stock'
  if (kind === 'saved' || kind === 'saved_out') return 'saved'
  return null
}
export const isOut = (kind: Kind) => kind === 'stock_out' || kind === 'saved_out'
export const isAside = (kind: Kind) => potOf(kind) !== null
export const kindFor = (pot: Pot, dir: 'in' | 'out'): Kind => (pot === 'stock' ? (dir === 'in' ? 'stock' : 'stock_out') : dir === 'in' ? 'saved' : 'saved_out')

export const KIND_LABEL: Record<Kind, string> = {
  sale: 'Sale',
  expense: 'Expense',
  stock: 'Put aside: new stock',
  stock_out: 'Took out: new stock',
  saved: 'Put aside: savings',
  saved_out: 'Took out: savings',
}

/** Parse a typed cedi amount into integer pesewas. No floating point involved. */
export function parseCedis(input: string): { ok: true; pesewas: number } | { ok: false; error: string } {
  const text = input.replace(/[\s,]/g, '').replace(/^GH₵/i, '')
  if (text === '') return { ok: false, error: 'Type the amount.' }
  if (!/^\d+(\.\d*)?$/.test(text)) return { ok: false, error: 'Use numbers only, like 25 or 25.50.' }
  const [whole, frac = ''] = text.split('.')
  if (frac.length > 2) return { ok: false, error: 'Use at most two numbers after the point, like 25.50.' }
  const pesewas = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(pesewas) || pesewas > MAX_PESEWAS) return { ok: false, error: 'That amount is too big.' }
  if (pesewas <= 0) return { ok: false, error: 'The amount must be more than zero.' }
  return { ok: true, pesewas }
}

/** Format integer pesewas as GH₵1,234.50 (negative as −GH₵20.00) */
export function formatCedis(pesewas: number): string {
  const neg = pesewas < 0
  const p = Math.abs(pesewas)
  const whole = Math.floor(p / 100)
  const frac = String(p % 100).padStart(2, '0')
  return `${neg ? '−' : ''}GH₵${whole.toLocaleString('en-US')}.${frac}`
}
/** Like formatCedis but always shows a sign: +GH₵80.00, −GH₵20.00, GH₵0.00 */
export function formatSigned(pesewas: number): string {
  return pesewas > 0 ? `+${formatCedis(pesewas)}` : formatCedis(pesewas)
}

/** Amount as plain text for an edit box, e.g. 12050 -> "120.50", 12000 -> "120" */
export function pesewasToInput(pesewas: number): string {
  const whole = Math.floor(pesewas / 100)
  const frac = pesewas % 100
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0')}`
}

export function localDateString(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function isValidDateString(s: string): boolean {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

const parts = (s: string) => s.split('-').map(Number) as [number, number, number]
export function addDays(s: string, n: number): string {
  const [y, m, d] = parts(s)
  return localDateString(new Date(y, m - 1, d + n))
}

export function prettyDate(s: string, today: string = localDateString()): string {
  const [y, m, d] = parts(s)
  const dt = new Date(y, m - 1, d)
  const text = dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: y === Number(today.slice(0, 4)) ? undefined : 'numeric' })
  if (s === today) return `Today, ${text}`
  if (s === addDays(today, -1)) return `Yesterday, ${text}`
  return text
}
export function shortDate(s: string): string {
  const [y, m, d] = parts(s)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
export function fullDate(s: string): string {
  const [y, m, d] = parts(s)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function rangeLabel(from: string, to: string): string {
  return `${shortDate(from)} to ${shortDate(to)}`
}

export interface DayTotals {
  sale: number
  expense: number
  stockNet: number // put in minus taken out, that day
  savedNet: number
}

function addInto(t: DayTotals, e: Entry) {
  switch (e.kind) {
    case 'sale': t.sale += e.pesewas; break
    case 'expense': t.expense += e.pesewas; break
    case 'stock': t.stockNet += e.pesewas; break
    case 'stock_out': t.stockNet -= e.pesewas; break
    case 'saved': t.savedNet += e.pesewas; break
    case 'saved_out': t.savedNet -= e.pesewas; break
  }
}
const zero = (): DayTotals => ({ sale: 0, expense: 0, stockNet: 0, savedNet: 0 })

export function totalsFor(entries: Entry[], date: string): DayTotals {
  return totalsBetween(entries, date, date)
}
/** Inclusive date range. Sales and business expenses never include money set aside. */
export function totalsBetween(entries: Entry[], from: string, to: string): DayTotals {
  const t = zero()
  for (const e of entries) if (e.date >= from && e.date <= to) addInto(t, e)
  return t
}

/** The last `days` calendar days ending at `end` (inclusive), oldest first. */
export function lastDays(end: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(end, i - (days - 1)))
}

/** Money set aside across all dates up to and including `upTo` (default: everything): put in minus taken out. */
export function balances(entries: Entry[], upTo?: string): Record<Pot, number> {
  const b = { stock: 0, saved: 0 }
  for (const e of entries) {
    if (upTo && e.date > upTo) continue
    const pot = potOf(e.kind)
    if (pot) b[pot] += isOut(e.kind) ? -e.pesewas : e.pesewas
  }
  return b
}

/** A set-aside balance may never go below zero. */
export function checkBalances(entries: Entry[]): { ok: true } | { ok: false; pot: Pot; balance: number } {
  const b = balances(entries)
  for (const pot of ['stock', 'saved'] as Pot[]) if (b[pot] < 0) return { ok: false, pot, balance: b[pot] }
  return { ok: true }
}

export function remainingToTarget(target: number | null, balance: number): number | null {
  return target === null ? null : Math.max(0, target - balance)
}
export function progressPercent(target: number | null, balance: number): number {
  if (!target) return 0
  return Math.max(0, Math.min(100, Math.floor((balance * 100) / target)))
}

/** Normalise a stored record (v1 or v2 shaped). Returns null if it can't be a valid entry. */
export function normalizeEntry(raw: unknown): Entry | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || r.id === '') return null
  if (typeof r.kind !== 'string' || !KINDS.includes(r.kind as Kind)) return null
  if (typeof r.pesewas !== 'number' || !Number.isSafeInteger(r.pesewas) || r.pesewas <= 0 || r.pesewas > MAX_PESEWAS) return null
  if (typeof r.date !== 'string' || !isValidDateString(r.date)) return null
  if (r.note !== undefined && typeof r.note !== 'string') return null
  if (r.category !== undefined && r.category !== null && typeof r.category !== 'string') return null
  const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : 0
  const e: Entry = { id: r.id, kind: r.kind as Kind, pesewas: r.pesewas, date: r.date, note: ((r.note as string) ?? '').slice(0, 200), createdAt }
  if (typeof r.category === 'string' && r.category) e.category = r.category.slice(0, 40)
  if (r.method !== undefined && r.method !== null) {
    if (typeof r.method !== 'string' || !METHODS.includes(r.method as Method)) return null
    if (e.kind === 'sale' || e.kind === 'expense') e.method = r.method as Method
  }
  return e
}

export function normalizeGoals(raw: unknown): Goals | null {
  if (raw === undefined || raw === null) return { ...EMPTY_GOALS }
  if (typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const target = (v: unknown): number | null | undefined =>
    v === null || v === undefined ? null : typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= MAX_PESEWAS ? v : undefined
  const st = target(r.stockTarget), sv = target(r.savingsTarget)
  if (st === undefined || sv === undefined) return null
  if (r.savingsName !== undefined && typeof r.savingsName !== 'string') return null
  if (r.stockName !== undefined && typeof r.stockName !== 'string') return null
  const g: Goals = { stockTarget: st, savingsTarget: sv, savingsName: ((r.savingsName as string) ?? '').slice(0, 60) }
  const sn = ((r.stockName as string) ?? '').slice(0, 40)
  if (sn) g.stockName = sn // only written when the trader named the goal, so older records read back exactly as they were saved
  return g
}

/* ---------------------------------------------------------------- balances in date order */

export interface LedgerProblem {
  pot: Pot
  /** the first date on which the balance would be below zero */
  date: string
  /** the entry whose taking-out first leaves the balance short */
  id: string
  /** how much was available just before that entry, in pesewas */
  available: number
  /** the biggest shortfall anywhere in this pot's history, in pesewas */
  worst: number
}

/**
 * Walk the set-aside records in date order and find where a pot would dip below zero.
 * Inside one day, money put in is counted before money taken out (the app does not know the order within a day).
 */
export function ledgerProblems(entries: Entry[]): LedgerProblem[] {
  const out: LedgerProblem[] = []
  for (const pot of ['stock', 'saved'] as Pot[]) {
    const list = entries.filter((e) => potOf(e.kind) === pot).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : Number(isOut(a.kind)) - Number(isOut(b.kind)) || a.createdAt - b.createdAt))
    let bal = 0
    let first: LedgerProblem | null = null
    let worst = 0
    for (const e of list) {
      const before = bal
      bal += isOut(e.kind) ? -e.pesewas : e.pesewas
      if (bal < 0) {
        worst = Math.max(worst, -bal)
        if (!first) first = { pot, date: e.date, id: e.id, available: before, worst: 0 }
      }
    }
    if (first) out.push({ ...first, worst })
  }
  return out
}
const worstOf = (entries: Entry[], pot: Pot) => ledgerProblems(entries).find((p) => p.pot === pot)?.worst ?? 0

/**
 * May the records change from `before` to `after`? A change is refused when it makes a set-aside balance dip below zero
 * on any day, or makes an existing dip deeper. Records that already have such a dip are kept as they are, and edits that
 * repair it (or leave it no worse) are allowed.
 */
export function checkChange(before: Entry[], after: Entry[]): { ok: true } | { ok: false; problem: LedgerProblem } {
  for (const pot of ['stock', 'saved'] as Pot[]) {
    const a = worstOf(after, pot)
    if (a > worstOf(before, pot)) return { ok: false, problem: ledgerProblems(after).find((p) => p.pot === pot)! }
  }
  return { ok: true }
}

/* ---------------------------------------------------------------- weeks */

const mondayOf = (date: string) => { const [y, m, d] = parts(date); const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; return addDays(date, -dow) }

export interface WeekCompare {
  thisFrom: string; thisTo: string; daysIn: number; partial: boolean
  lastFrom: string; lastTo: string
  /** last week's first `daysIn` days, so a partial week can be compared fairly */
  sameDaysTo: string
  thisWeek: DayTotals; lastWeek: DayTotals; sameDays: DayTotals
  thisCount: number; lastCount: number
}
/** Weeks run Monday to Sunday. This week is counted up to today, so it may be partial. */
export function weekCompare(entries: Entry[], today: string): WeekCompare {
  const thisFrom = mondayOf(today)
  const [ty, tm, td] = parts(today)
  const daysIn = ((new Date(ty, tm - 1, td).getDay() + 6) % 7) + 1 // Monday = 1 ... Sunday = 7
  const lastFrom = addDays(thisFrom, -7), lastTo = addDays(thisFrom, -1), sameDaysTo = addDays(lastFrom, daysIn - 1)
  const count = (from: string, to: string) => entries.filter((e) => e.date >= from && e.date <= to).length
  return {
    thisFrom, thisTo: today, daysIn, partial: daysIn < 7, lastFrom, lastTo, sameDaysTo,
    thisWeek: totalsBetween(entries, thisFrom, today), lastWeek: totalsBetween(entries, lastFrom, lastTo), sameDays: totalsBetween(entries, lastFrom, sameDaysTo),
    thisCount: count(thisFrom, today), lastCount: count(lastFrom, lastTo),
  }
}

/* ---------------------------------------------------------------- how it was paid */

/** Split entries of one kind by how they were paid. Entries with no payment noted stay in their own line, so the parts always add up to the total. */
export function methodBreakdown(entries: Entry[], kind: 'sale' | 'expense'): { cash: number; momo: number; none: number; total: number; any: boolean } {
  const r = { cash: 0, momo: 0, none: 0, total: 0, any: false }
  for (const e of entries) {
    if (e.kind !== kind) continue
    r.total += e.pesewas
    if (e.method === 'cash') { r.cash += e.pesewas; r.any = true } else if (e.method === 'momo') { r.momo += e.pesewas; r.any = true } else r.none += e.pesewas
  }
  return r
}
