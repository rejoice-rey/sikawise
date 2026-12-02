import { describe, expect, it } from 'vitest'
import {
  addDays, balances, checkBalances, formatCedis, formatSigned, lastDays, localDateString, normalizeEntry, parseCedis,
  pesewasToInput, progressPercent, remainingToTarget, totalsBetween, totalsFor, type Entry,
} from './money'

describe('parseCedis', () => {
  it('parses whole and decimal amounts to integer pesewas', () => {
    expect(parseCedis('120')).toEqual({ ok: true, pesewas: 12000 })
    expect(parseCedis('15.5')).toEqual({ ok: true, pesewas: 1550 })
    expect(parseCedis('0.10')).toEqual({ ok: true, pesewas: 10 })
    expect(parseCedis('1,200.05')).toEqual({ ok: true, pesewas: 120005 })
    expect(parseCedis('19.99')).toEqual({ ok: true, pesewas: 1999 }) // float trap: 19.99*100 = 1998.99..
    expect(parseCedis('1.15')).toEqual({ ok: true, pesewas: 115 })
  })
  it('rejects bad input', () => {
    for (const s of ['', '0', '0.00', '-5', '1.234', 'abc', '1e3', '12.5.1', '99999999999999']) expect(parseCedis(s).ok, s).toBe(false)
  })
})

describe('formatting', () => {
  it('formats pesewas', () => {
    expect(formatCedis(0)).toBe('GH₵0.00')
    expect(formatCedis(12000)).toBe('GH₵120.00')
    expect(formatCedis(123456)).toBe('GH₵1,234.56')
    expect(formatCedis(5)).toBe('GH₵0.05')
    expect(formatCedis(-2000)).toBe('−GH₵20.00')
    expect(formatSigned(8000)).toBe('+GH₵80.00')
    expect(formatSigned(-2000)).toBe('−GH₵20.00')
  })
  it('round-trips for edit boxes', () => {
    expect(pesewasToInput(12050)).toBe('120.50')
    expect(pesewasToInput(12000)).toBe('120')
    expect(pesewasToInput(5)).toBe('0.05')
  })
})

const mk = (kind: Entry['kind'], pesewas: number, date = '2026-11-27', id = kind + pesewas + date): Entry => ({ id, kind, pesewas, date, note: '', createdAt: 0 })

describe('totals', () => {
  it('keeps sales, expenses and set-aside separate; set-aside never becomes an expense', () => {
    const t = totalsFor([mk('sale', 12000), mk('expense', 1500), mk('stock', 8000), mk('saved', 1000), mk('sale', 500, '2026-11-26')], '2026-11-27')
    expect(t).toEqual({ sale: 12000, expense: 1500, stockNet: 8000, savedNet: 1000 })
  })
  it('taking money out lowers the set-aside net but leaves sales and expenses alone', () => {
    const t = totalsFor([mk('sale', 12000), mk('expense', 1500), mk('stock', 8000), mk('stock_out', 2000)], '2026-11-27')
    expect(t).toEqual({ sale: 12000, expense: 1500, stockNet: 6000, savedNet: 0 })
  })
  it('range totals are inclusive and range-bound', () => {
    const e = [mk('sale', 100, '2026-11-20'), mk('sale', 200, '2026-11-21'), mk('sale', 400, '2026-11-27'), mk('sale', 800, '2026-11-28')]
    expect(totalsBetween(e, '2026-11-21', '2026-11-27').sale).toBe(600)
  })
  it('lastDays gives seven days ending today, across month ends', () => {
    expect(lastDays('2026-12-02', 7)).toEqual(['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'])
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('local date string uses local fields', () => {
    expect(localDateString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('set-aside balances and targets', () => {
  const ledger = [mk('stock', 8000), mk('saved', 1000), mk('stock_out', 2000)]
  it('balances are all-time put in minus taken out', () => {
    expect(balances(ledger)).toEqual({ stock: 6000, saved: 1000 })
    expect(balances([mk('stock', 8000, '2026-11-01'), mk('stock_out', 2000, '2026-11-02')]).stock).toBe(6000)
  })
  it('target scenario: GH₵200 target, GH₵80 in -> GH₵120 to go; take out 20 -> 60 and GH₵140 to go', () => {
    expect(remainingToTarget(20000, 8000)).toBe(12000)
    expect(remainingToTarget(5000, 1000)).toBe(4000)
    expect(remainingToTarget(20000, 6000)).toBe(14000)
    expect(remainingToTarget(20000, 25000)).toBe(0)
    expect(remainingToTarget(null, 100)).toBeNull()
    expect(progressPercent(20000, 6000)).toBe(30)
    expect(progressPercent(20000, 99999)).toBe(100)
    expect(progressPercent(null, 5)).toBe(0)
  })
  it('refuses a negative balance', () => {
    expect(checkBalances(ledger)).toEqual({ ok: true })
    expect(checkBalances([...ledger, mk('stock_out', 6001)])).toEqual({ ok: false, pot: 'stock', balance: -1 })
    expect(checkBalances([mk('saved_out', 5)]).ok).toBe(false)
  })
})

describe('balances as of a day', () => {
  it('counts only entries up to that date', () => {
    const e = [mk('stock', 8000, '2026-11-25'), mk('stock', 3000, '2026-11-27'), mk('stock_out', 1000, '2026-11-27'), mk('saved', 500, '2026-11-26')]
    expect(balances(e, '2026-11-25')).toEqual({ stock: 8000, saved: 0 })
    expect(balances(e, '2026-11-26')).toEqual({ stock: 8000, saved: 500 })
    expect(balances(e, '2026-11-27')).toEqual({ stock: 10000, saved: 500 })
    expect(balances(e)).toEqual({ stock: 10000, saved: 500 })
  })
})

describe('payment method label', () => {
  const base = { id: 'a', pesewas: 1000, date: '2026-11-27', note: '', createdAt: 1 }
  it('is optional: entries without it stay valid and unchanged', () => {
    expect(normalizeEntry({ ...base, kind: 'sale' })).toEqual({ ...base, kind: 'sale' })
  })
  it('keeps Cash or MoMo on sales and expenses', () => {
    expect(normalizeEntry({ ...base, kind: 'sale', method: 'momo' })?.method).toBe('momo')
    expect(normalizeEntry({ ...base, kind: 'expense', method: 'cash' })?.method).toBe('cash')
  })
  it('rejects unknown methods, and ignores it on money set aside', () => {
    expect(normalizeEntry({ ...base, kind: 'sale', method: 'bitcoin' })).toBeNull()
    expect(normalizeEntry({ ...base, kind: 'stock', method: 'cash' })?.method).toBeUndefined()
  })
  it('a label never changes any total', () => {
    const a = [{ ...base, kind: 'sale' as const, method: 'momo' as const }, { ...base, id: 'b', kind: 'sale' as const }]
    expect(totalsFor(a, '2026-11-27').sale).toBe(2000)
  })
})

describe('normalizeEntry', () => {
  it('accepts v1-shaped records unchanged', () => {
    const v1 = { id: 'a', kind: 'saved', pesewas: 1000, date: '2026-11-27', note: 'x', createdAt: 5 }
    expect(normalizeEntry(v1)).toEqual(v1)
  })
  it('rejects damaged records', () => {
    for (const bad of [null, 'x', { id: '', kind: 'sale', pesewas: 1, date: '2026-11-27' }, { id: 'a', kind: 'profit', pesewas: 1, date: '2026-11-27' },
      { id: 'a', kind: 'sale', pesewas: 1.5, date: '2026-11-27' }, { id: 'a', kind: 'sale', pesewas: 0, date: '2026-11-27' }, { id: 'a', kind: 'sale', pesewas: 1, date: '2026-13-40' }]) {
      expect(normalizeEntry(bad)).toBeNull()
    }
  })
})
