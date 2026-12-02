import { describe, expect, it } from 'vitest'
import { checkBalances, checkChange, ledgerProblems, methodBreakdown, normalizeGoals, stockTitle, weekCompare, type Entry, type Kind } from './money'
import { parseBackup } from './backup'

let n = 0
const e = (kind: Kind, pesewas: number, date: string, extra: Partial<Entry> = {}): Entry => ({ id: `e${++n}`, kind, pesewas, date, note: '', createdAt: n, ...extra })

describe('set-aside balances are checked in date order', () => {
  it('accepts a deposit followed by a withdrawal', () => {
    expect(ledgerProblems([e('stock', 6000, '2026-11-10'), e('stock_out', 1000, '2026-11-12')])).toEqual([])
  })

  it('finds a withdrawal dated before its deposit even though the total is fine', () => {
    const rows = [e('stock_out', 1000, '2026-11-10'), e('stock', 6000, '2026-11-12')]
    expect(checkBalances(rows).ok).toBe(true) // the old total-only check could not see this
    const p = ledgerProblems(rows)
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ pot: 'stock', date: '2026-11-10', available: 0, worst: 1000 })
  })

  it('counts money put in before money taken out within the same day', () => {
    expect(ledgerProblems([e('saved_out', 500, '2026-11-10', { createdAt: 1 }), e('saved', 500, '2026-11-10', { createdAt: 2 })])).toEqual([])
  })

  it('keeps stock money and savings apart', () => {
    const p = ledgerProblems([e('stock', 9000, '2026-11-01'), e('saved_out', 100, '2026-11-02')])
    expect(p.map((x) => x.pot)).toEqual(['saved'])
  })

  it('refuses a backdated withdrawal that would leave a day short', () => {
    const before = [e('stock', 6000, '2026-11-10'), e('stock', 2000, '2026-11-20')]
    const after = [...before, e('stock_out', 7000, '2026-11-15')]
    const c = checkChange(before, after)
    expect(c.ok).toBe(false)
    if (!c.ok) expect(c.problem).toMatchObject({ pot: 'stock', date: '2026-11-15', available: 6000 })
    // the same withdrawal dated after the second deposit is fine
    expect(checkChange(before, [...before, e('stock_out', 7000, '2026-11-21')]).ok).toBe(true)
  })

  it('refuses editing a deposit to a later date when a withdrawal depends on it', () => {
    const dep = e('stock', 6000, '2026-11-10')
    const before = [dep, e('stock_out', 1000, '2026-11-12')]
    expect(checkChange(before, [{ ...dep, date: '2026-11-14' }, before[1]]).ok).toBe(false)
  })

  it('refuses deleting a deposit that a later withdrawal depends on', () => {
    const dep = e('stock', 6000, '2026-11-10')
    const out = e('stock_out', 1000, '2026-11-12')
    expect(checkChange([dep, out], [out]).ok).toBe(false)
  })

  it('keeps existing records with a dip, allows repairs, and refuses anything that makes it worse', () => {
    const out = e('stock_out', 1000, '2026-11-10')
    const dep = e('stock', 6000, '2026-11-12')
    const before = [out, dep]
    expect(ledgerProblems(before)).toHaveLength(1) // reported, never deleted
    // repair: move the withdrawal after the deposit
    expect(checkChange(before, [{ ...out, date: '2026-11-13' }, dep]).ok).toBe(true)
    // a smaller withdrawal is an improvement
    expect(checkChange(before, [{ ...out, pesewas: 500 }, dep]).ok).toBe(true)
    // a bigger withdrawal makes the dip deeper
    expect(checkChange(before, [{ ...out, pesewas: 2000 }, dep]).ok).toBe(false)
    // an unrelated sale does not matter
    expect(checkChange(before, [...before, e('sale', 5000, '2026-11-14')]).ok).toBe(true)
  })

  it('a backup with such a dip can still be restored (records are preserved), but a negative total cannot', () => {
    const ok = JSON.stringify({ app: 'SikaWise', schema: 2, entries: [e('stock_out', 1000, '2026-11-10'), e('stock', 6000, '2026-11-12')], goals: {} })
    expect(parseBackup(ok).ok).toBe(true)
    const bad = JSON.stringify({ app: 'SikaWise', schema: 2, entries: [e('stock_out', 9000, '2026-11-10'), e('stock', 6000, '2026-11-12')], goals: {} })
    expect(parseBackup(bad).ok).toBe(false)
  })
})

describe('the market-day scenario in pesewas', () => {
  it('GH₵60 set aside + GH₵50 sale, GH₵15 transport and GH₵20 set aside today = GH₵80 stock, GH₵120 still needed; taking out GH₵10 leaves GH₵70', () => {
    const rows = [e('stock', 6000, '2026-11-26'), e('sale', 5000, '2026-11-28'), e('expense', 1500, '2026-11-28', { category: 'Transport' }), e('stock', 2000, '2026-11-28')]
    expect(checkChange([], rows).ok).toBe(true)
    const withdrawal = [...rows, e('stock_out', 1000, '2026-11-28')]
    expect(checkChange(rows, withdrawal).ok).toBe(true)
    const sum = (list: Entry[], k: Kind) => list.filter((x) => x.kind === k).reduce((s, x) => s + x.pesewas, 0)
    expect(sum(rows, 'stock') - sum(rows, 'stock_out')).toBe(8000)
    expect(20000 - (sum(rows, 'stock') - sum(rows, 'stock_out'))).toBe(12000)
    expect(sum(withdrawal, 'stock') - sum(withdrawal, 'stock_out')).toBe(7000)
    expect(sum(withdrawal, 'sale')).toBe(5000) // sales and expenses untouched by moving set-aside money
    expect(sum(withdrawal, 'expense')).toBe(1500)
  })
})

describe('this week beside last week', () => {
  const rows = [
    e('sale', 10000, '2026-11-16'), e('sale', 20000, '2026-11-20'), e('sale', 7000, '2026-11-22'), // last week (Mon 16 to Sun 22)
    e('expense', 3000, '2026-11-18'), e('stock', 4000, '2026-11-19'),
    e('sale', 5000, '2026-11-23'), e('sale', 8000, '2026-11-27'), e('expense', 1500, '2026-11-27'), e('saved', 500, '2026-11-28'),
  ]

  it('on a Saturday this week is partial: 6 of 7 days, compared with the same 6 days last week', () => {
    const w = weekCompare(rows, '2026-11-28')
    expect(w).toMatchObject({ thisFrom: '2026-11-23', thisTo: '2026-11-28', daysIn: 6, partial: true, lastFrom: '2026-11-16', lastTo: '2026-11-22', sameDaysTo: '2026-11-21' })
    expect(w.thisWeek.sale).toBe(13000)
    expect(w.thisWeek.expense).toBe(1500)
    expect(w.thisWeek.savedNet).toBe(500)
    expect(w.lastWeek.sale).toBe(37000)
    expect(w.lastWeek.expense).toBe(3000)
    expect(w.lastWeek.stockNet).toBe(4000)
    expect(w.sameDays.sale).toBe(30000) // Sunday 22's GH₵70 is not in the same 6 days
    expect([w.thisCount, w.lastCount]).toEqual([4, 5])
  })

  it('on Sunday the week is complete; on Monday it is 1 of 7', () => {
    expect(weekCompare(rows, '2026-11-29')).toMatchObject({ daysIn: 7, partial: false, thisFrom: '2026-11-23' })
    expect(weekCompare(rows, '2026-11-23')).toMatchObject({ daysIn: 1, partial: true, thisFrom: '2026-11-23', sameDaysTo: '2026-11-16' })
  })

  it('reports empty weeks honestly', () => {
    const w = weekCompare([e('sale', 1000, '2026-11-01')], '2026-11-28')
    expect([w.thisCount, w.lastCount]).toEqual([0, 0])
    expect(w.thisWeek.sale).toBe(0)
  })

  it('crosses month and year boundaries', () => {
    const w = weekCompare([e('sale', 100, '2026-12-30')], '2027-01-02') // Saturday
    expect(w).toMatchObject({ thisFrom: '2026-12-28', daysIn: 6, lastFrom: '2026-12-21' })
    expect(w.thisWeek.sale).toBe(100)
  })
})

describe('how it was paid', () => {
  it('splits cash, MoMo and entries with no method so the parts add up', () => {
    const list = [e('sale', 5000, '2026-11-28', { method: 'cash' }), e('sale', 2000, '2026-11-28', { method: 'momo' }), e('sale', 1500, '2026-11-28'), e('expense', 900, '2026-11-28')]
    expect(methodBreakdown(list, 'sale')).toEqual({ cash: 5000, momo: 2000, none: 1500, total: 8500, any: true })
    expect(methodBreakdown(list, 'expense')).toEqual({ cash: 0, momo: 0, none: 900, total: 900, any: false }) // nothing noted: no breakdown shown
  })
})

describe('naming the stock goal', () => {
  it('keeps the trader’s name and falls back to the standard title', () => {
    expect(stockTitle({ stockTarget: 20000, savingsTarget: null, savingsName: '', stockName: ' Next bale ' })).toBe('Next bale')
    expect(stockTitle({ stockTarget: 20000, savingsTarget: null, savingsName: '' })).toBe('Money for new stock')
  })
  it('round-trips through normalizeGoals; older goals without a name read back unchanged', () => {
    expect(normalizeGoals({ stockTarget: 20000, savingsTarget: null, savingsName: '', stockName: 'Next restock' })).toEqual({ stockTarget: 20000, savingsTarget: null, savingsName: '', stockName: 'Next restock' })
    expect(normalizeGoals({ stockTarget: 20000, savingsTarget: null, savingsName: '' })).toEqual({ stockTarget: 20000, savingsTarget: null, savingsName: '' })
    expect(normalizeGoals({ stockTarget: null, savingsTarget: null, stockName: 5 })).toBeNull()
  })
})
