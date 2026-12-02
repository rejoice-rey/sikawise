import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from './store'
import { EntryRow, Icon, Progress, Readiness } from './ui'
import { t } from './strings'
import { buildBackup, parseBackup, type BackupFile } from './backup'
import {
  POT_NAME, addDays, balances, formatCedis, formatSigned, fullDate, isAside, ledgerProblems, localDateString, methodBreakdown, potOf, prettyDate, progressPercent, rangeLabel, remainingToTarget,
  shortDate, stockTitle, totalsFor, weekCompare, type Entry, type Pot,
} from './money'

export interface Actions {
  newEntry: (type: 'sale' | 'expense') => void
  newAside: (pot?: Pot, dir?: 'in' | 'out') => void
  fix: (e: Entry) => void
  editGoal: (pot: Pot) => void
  toast: (m: string) => void
}

const byNewest = (x: Entry, y: Entry) => (x.date === y.date ? y.createdAt - x.createdAt : x.date < y.date ? 1 : -1)
const dayName = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) }
function useWide() {
  const q = '(min-width: 900px)'
  const [wide, setWide] = useState(() => matchMedia(q).matches)
  useEffect(() => { const m = matchMedia(q), f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return wide
}

/* ================================================================ TODAY */
/** A short amount for a one-line link: GH₵120 when it is whole cedis, otherwise the full GH₵120.50. */
const wholeCedis = (p: number) => (p % 100 === 0 ? `GH₵${(p / 100).toLocaleString('en-US')}` : formatCedis(p))

/** Entries grouped by date, newest day first. */
function groupByDay(list: Entry[]): [string, Entry[]][] {
  const m = new Map<string, Entry[]>()
  for (const e of [...list].sort(byNewest)) m.set(e.date, [...(m.get(e.date) ?? []), e])
  return [...m.entries()]
}

/** The ledger is the main screen: period toggle and figures, one stock line, then the dated feed. */
export function Today({ a }: { a: Actions }) {
  const { entries, today, ready, skipped, goals } = useStore()
  const [range, setRange] = useState<'today' | 'week'>('today')
  const [shown, setShown] = useState(7)
  const wk = useMemo(() => weekCompare(entries, today), [entries, today])
  const t0 = useMemo(() => totalsFor(entries, today), [entries, today])
  const x = range === 'today' ? t0 : wk.thisWeek
  const bal = useMemo(() => balances(entries), [entries])
  const left = remainingToTarget(goals.stockTarget, bal.stock)
  const groups = useMemo(() => groupByDay(entries), [entries])
  const nothingToday = entries.length > 0 && !entries.some((e) => e.date === today)
  const id = range === 'today' ? 'today' : 'week-summary'
  const stockName = (goals.stockName ?? '').trim() || 'Next stock'
  return (
    <div className="page today">
      <header className="head today-head">
        <h1>{t.nav.today}</h1>
        <div className="head-meta"><p className="date">{dayName(today)}</p><Readiness /></div>
      </header>
      {skipped > 0 && <p className="inline-error" role="alert"><Icon name="alert" size={18} />{skipped} saved record{skipped === 1 ? '' : 's'} could not be read and {skipped === 1 ? 'is' : 'are'} not shown.</p>}

      <ActionDock a={a} />

      <section className="summary" aria-label={range === 'today' ? `Totals for today, ${dayName(today)}` : 'Totals for this week so far'}>
        <div className="summary-head">
          <div className="seg range" role="radiogroup" aria-label="Period">
            <button type="button" role="radio" aria-checked={range === 'today'} className={range === 'today' ? 'on' : ''} onClick={() => setRange('today')}>Today</button>
            <button type="button" role="radio" aria-checked={range === 'week'} className={range === 'week' ? 'on' : ''} onClick={() => setRange('week')}>This week</button>
          </div>
          {range === 'today'
            ? <a className="review-link" href={`#/day/${today}`} data-testid="review-today-link">{t.reviewToday}<Icon name="chevron" size={16} /></a>
            : <a className="review-link" href="#/history" data-testid="review-week-link">Review week<Icon name="chevron" size={16} /></a>}
        </div>
        {range === 'week' && <p className="range-label" data-testid="summary-range">{rangeLabel(wk.thisFrom, wk.thisTo)}{wk.partial ? ` · ${wk.daysIn} of 7 days so far` : ''}</p>}
        <dl className="stats">
          <div className="stat-sales"><dt>Sales</dt><dd data-testid={`${id}-sales`}>{formatCedis(x.sale)}</dd></div>
          <div><dt>Expenses</dt><dd data-testid={`${id}-expense`}>{formatCedis(x.expense)}</dd></div>
          <div><dt>Set aside</dt><dd data-testid={`${id}-aside`}>{formatSigned(x.stockNet + x.savedNet)}</dd></div>
        </dl>
        <p className="note">{t.asideTodayNote}</p>
      </section>

      <a className="stock-link" href="#/aside" data-testid="stock-link">
        <Icon name="jar" size={20} />
        <span className="sl-text">
          {goals.stockTarget === null
            ? <>{stockName} · <b>set a goal</b></>
            : left === 0
              ? <b data-testid="mod-stock-remaining">{t.stockCovered}</b>
              : <>{stockName} · <b data-testid="mod-stock-remaining">{wholeCedis(left ?? 0)}</b> {t.stillNeeded}</>}
        </span>
        <Icon name="chevron" size={16} />
      </a>

      <section className="feed recent" aria-label="Transactions">
        {!ready ? null : entries.length === 0 ? (
          <p className="empty">Nothing recorded yet. After your next customer, tap “{t.recordSale}”.</p>
        ) : (
          <>
            {nothingToday && <p className="empty today-empty">Nothing recorded today yet.</p>}
            <DayGroups groups={groups.slice(0, shown)} a={a} today={today} />
            {groups.length > shown && <button className="btn" onClick={() => setShown(shown + 7)}>Show earlier days</button>}
          </>
        )}
      </section>
    </div>
  )
}

/** Dated transaction groups: a compact heading per day, then its rows. Used by Today and History. */
function DayGroups({ groups, a, today }: { groups: [string, Entry[]][]; a: Actions; today: string }) {
  return (
    <>
      {groups.map(([date, list]) => {
        const x = totalsFor(list, date)
        return (
          <section className="day" key={date} aria-label={prettyDate(date, today)}>
            <div className="day-head"><DayHeading date={date} today={today} /><a className="link" href={`#/day/${date}`}>Review day</a></div>
            <p className="day-sum">Sales {formatCedis(x.sale)} · Expenses {formatCedis(x.expense)}{(x.stockNet !== 0 || x.savedNet !== 0) && ` · Set aside ${formatSigned(x.stockNet + x.savedNet)}`}</p>
            <ul className="rows">{list.map((e) => <EntryRow key={e.id} e={e} onOpen={a.fix} today={today} />)}</ul>
          </section>
        )
      })}
    </>
  )
}

/** The recording actions. Fixed above the bottom bar on phones, inline on wide screens. */
export function ActionDock({ a }: { a: Actions }) {
  return (
    <div className="dock" id="dock">
      <button className="btn primary" onClick={() => a.newEntry('sale')} data-testid="record-sale"><Icon name="plus" /><span>{t.recordSale}</span></button>
      <button className="btn quiet" onClick={() => a.newEntry('expense')} data-testid="record-expense"><Icon name="out" /><span>{t.recordExpense}</span></button>
    </div>
  )
}

/* ============================================================ SET ASIDE */
export function Aside({ a }: { a: Actions }) {
  const { entries, goals, today } = useStore()
  const bal = useMemo(() => balances(entries), [entries])
  const problems = useMemo(() => ledgerProblems(entries), [entries])
  return (
    <div className="page">
      <header className="head"><h1>{t.nav.aside}</h1><p className="date lede">{t.asideExplain}</p></header>
      {problems.map((p) => {
        const entry = entries.find((e) => e.id === p.id)
        return (
          <div className="inline-error history-problem" role="alert" key={p.pot} data-testid={`ledger-problem-${p.pot}`}>
            <Icon name="alert" size={18} />
            <span>On {prettyDate(p.date, today)}, “{p.pot === 'stock' ? stockTitle(goals) : POT_NAME[p.pot]}” was short: only {formatCedis(Math.max(0, p.available))} had been put aside before money was taken out. Your records are kept as they are. Change that date or amount, or record the missing deposit.</span>
            {entry && <button className="btn small" onClick={() => a.fix(entry)}>Open that entry</button>}
          </div>
        )
      })}
      <div className="pots">
        <PotPanel pot="stock" balance={bal.stock} target={goals.stockTarget} entries={entries} a={a} today={today} name={stockTitle(goals)} />
        <PotPanel pot="saved" balance={bal.saved} target={goals.savingsTarget} entries={entries} a={a} today={today} name={goals.savingsName} />
      </div>
    </div>
  )
}

function PotPanel({ pot, balance, target, entries, a, today, name }: { pot: Pot; balance: number; target: number | null; entries: Entry[]; a: Actions; today: string; name?: string }) {
  const left = remainingToTarget(target, balance)
  const list = useMemo(() => entries.filter((e) => potOf(e.kind) === pot).sort(byNewest).slice(0, 4), [entries, pot])
  const id = `panel-${pot}`
  return (
    <section className={`panel pot-${pot}`} aria-labelledby={id}>
      <div className="mod-head">
        <span className={`row-ico tone-${pot}`}><Icon name={pot === 'stock' ? 'jar' : 'savings'} size={22} /></span>
        <h2 id={id}>{pot === 'stock' ? name || POT_NAME.stock : POT_NAME.saved}</h2>
        <span className={`status ${target === null ? 'none' : left === 0 ? 'done' : ''}`}>{target === null ? t.noGoal : left === 0 ? t.goalReached : ''}</span>
      </div>
      {pot === 'saved' && name && <p className="note">Saving for {name}</p>}
      {pot === 'stock' && name && name !== POT_NAME.stock && <p className="note">{POT_NAME.stock}</p>}
      {target === null ? (
        <>
          <p className="pot-amount"><b data-testid={`${pot}-balance`}>{formatCedis(balance)}</b><span>set aside</span></p>
          <div className="empty-goal"><p>{pot === 'stock' ? 'Set a goal for your next bale to see how close you are.' : 'Set a savings goal to see how close you are.'}</p><button className="btn" onClick={() => a.editGoal(pot)}>{t.setGoal}</button></div>
        </>
      ) : (
        <>
          <p className={`goal-lead ${left === 0 ? 'covered' : ''}`}>
            {left === 0
              ? <b data-testid={`${pot}-remaining`}><Icon name="check" size={24} /> {pot === 'stock' ? t.stockCovered : t.goalReached}</b>
              : <><b data-testid={`${pot}-remaining`}>{formatCedis(left ?? 0)}</b> <span>{t.stillNeeded}</span></>}
          </p>
          <Progress target={target} balance={balance} pot={pot} id={pot} barOnly />
          <p className="goal-sub">
            <span><b data-testid={`${pot}-balance`}>{formatCedis(balance)}</b> of <span data-testid={`${pot}-target`}>{formatCedis(target)}</span> {t.setAsideTotal}</span>
            <button className="textbtn" onClick={() => a.editGoal(pot)}>{t.changeGoal}</button>
          </p>
        </>
      )}
      <div className="pot-actions">
        <button className="btn primary" onClick={() => a.newAside(pot, 'in')}>{t.putAside}</button>
        <button className="btn" onClick={() => a.newAside(pot, 'out')} disabled={balance <= 0}>{t.tookOut}</button>
      </div>
      <div className="section-head sub"><h3>Recent activity</h3>{list.length > 0 && <a className="link" href="#/history?f=aside">{t.viewAll}</a>}</div>
      {list.length === 0 ? <p className="empty">Nothing here yet.</p> : <ul className="rows">{list.map((e) => <EntryRow key={e.id} e={e} onOpen={a.fix} today={today} showDate />)}</ul>}
    </section>
  )
}

/* =============================================================== HISTORY */
type TypeFilter = 'all' | 'sale' | 'expense' | 'aside'
const FILTERS: { id: TypeFilter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'sale', label: 'Sales' }, { id: 'expense', label: 'Expenses' }, { id: 'aside', label: 'Set aside' }]

function DayHeading({ date, today }: { date: string; today: string }) {
  const rel = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : ''
  const year = date.slice(0, 4) !== today.slice(0, 4) ? ` ${date.slice(0, 4)}` : ''
  return <h3 className="day-title">{rel && <span className="rel">{rel}</span>}{dayName(date)}{year}</h3>
}

export function History({ a, initial }: { a: Actions; initial: TypeFilter }) {
  const { entries, today } = useStore()
  const wide = useWide()
  const [type, setType] = useState<TypeFilter>(initial)
  const [day, setDay] = useState('')
  const [shown, setShown] = useState(14)
  useEffect(() => setType(initial), [initial])
  const wk = useMemo(() => weekCompare(entries, today), [entries, today])
  const filtered = useMemo(() => entries.filter((e) => (type === 'all' || (type === 'aside' ? isAside(e.kind) : e.kind === type)) && (!day || e.date === day)), [entries, type, day])
  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>()
    for (const e of [...filtered].sort(byNewest)) m.set(e.date, [...(m.get(e.date) ?? []), e])
    return [...m.entries()]
  }, [filtered])

  const rows = [
    { id: 'sales', label: 'Sales', last: wk.lastWeek.sale, now: wk.thisWeek.sale, f: formatCedis },
    { id: 'expense', label: 'Business expenses', last: wk.lastWeek.expense, now: wk.thisWeek.expense, f: formatCedis },
    { id: 'stock', label: 'Money for new stock, net', last: wk.lastWeek.stockNet, now: wk.thisWeek.stockNet, f: formatSigned },
    { id: 'saved', label: 'Savings, net', last: wk.lastWeek.savedNet, now: wk.thisWeek.savedNet, f: formatSigned },
  ]
  const nothingToCompare = wk.thisCount === 0 && wk.lastCount === 0
  const weekBody = nothingToCompare ? (
    <p className="empty" data-testid="week-empty">Record a few days of sales and this will show how this week compares with last week.</p>
  ) : (
    <>
      <p className="ranges">
        <span><b>Last week</b> <span data-testid="week-last-range">{rangeLabel(wk.lastFrom, wk.lastTo)}</span></span>
        <span><b>This week{wk.partial ? ' so far' : ''}</b> <span data-testid="week-range">{rangeLabel(wk.thisFrom, wk.thisTo)}</span></span>
      </p>
      <table className="compare" data-testid="week-table">
        <caption className="sr-only">This week beside last week</caption>
        <thead>
          <tr><td /><th scope="col">Last week</th><th scope="col">This week{wk.partial ? ' so far' : ''}</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}><th scope="row">{r.label}</th><td data-col="Last week" data-testid={`week-last-${r.id}`}>{r.f(r.last)}</td><td data-col={`This week${wk.partial ? ' so far' : ''}`} data-testid={`week-${r.id}`}><b>{r.f(r.now)}</b></td></tr>
          ))}
        </tbody>
      </table>
      {wk.partial && (
        <p className="note partial" data-testid="week-partial">
          This week is not finished: {wk.daysIn} of 7 days so far. For the same {wk.daysIn} days last week ({rangeLabel(wk.lastFrom, wk.sameDaysTo)}), sales were <b data-testid="week-same-sales">{formatCedis(wk.sameDays.sale)}</b> and business expenses <b>{formatCedis(wk.sameDays.expense)}</b>.
        </p>
      )}
      {wk.lastCount === 0 && <p className="note" data-testid="week-nolast">Nothing was recorded last week, so there is nothing to compare with yet.</p>}
      {wk.thisCount === 0 && <p className="note">Nothing recorded yet this week.</p>}
      <p className="note">Money set aside is not a business expense, so it is kept apart. SikaWise does not work out profit because it does not know what your stock cost.</p>
    </>
  )

  return (
    <div className="page history">
      <header className="head"><h1>{t.nav.history}</h1></header>
      <div className="history-grid">
        <div className="week-wrap">
          <details className="week" open={wide} key={wide ? 'w' : 'n'} data-testid="week">
            <summary><span className="wk-title">This week and last week</span>
              <span className="wk-sum">Sales {formatCedis(wk.thisWeek.sale)} so far · last week {formatCedis(wk.lastWeek.sale)}</span></summary>
            {weekBody}
          </details>
        </div>

        <div className="history-list">
          <div className="filters">
            <div className="chips" role="group" aria-label="Show">
              {FILTERS.map((f) => <button key={f.id} className={`chipbtn ${type === f.id ? 'on' : ''}`} aria-pressed={type === f.id} onClick={() => { setType(f.id); setShown(14) }}>{f.label}</button>)}
            </div>
            <label className="dayfilter"><span>Jump to a day</span>
              <input type="date" value={day} max={today} onChange={(e) => { setDay(e.target.value); setShown(14) }} />
            </label>
            {day && <button className="textbtn" onClick={() => setDay('')}>Show all days</button>}
          </div>

          {groups.length === 0 && <p className="empty">{entries.length === 0 ? 'No records yet. Record your first sale on the Today screen.' : 'Nothing matches. Choose another day or tap “All”.'}</p>}
          <DayGroups groups={groups.slice(0, shown)} a={a} today={today} />
          {groups.length > shown && <button className="btn" onClick={() => setShown(shown + 14)}>Show earlier days</button>}
        </div>
      </div>
    </div>
  )
}

/* ============================================================ DAY REVIEW */
/** How a total was paid. Shown only when at least one entry says how; entries with no payment noted keep their own line, so the parts add up. */
function Split({ b, id }: { b: { cash: number; momo: number; none: number; any: boolean }; id: string }) {
  if (!b.any) return null
  return <p className="split" data-testid={`${id}-split`}>Cash {formatCedis(b.cash)} · MoMo {formatCedis(b.momo)}{b.none > 0 && <> · No payment noted {formatCedis(b.none)}</>}</p>
}
/** Scrolls to the entries behind a total. A button, not a link, because this app uses the page address for its screens. */
function Jump({ to, n, one }: { to: string; n: number; one: string }) {
  if (n === 0) return null
  return <button type="button" className="textbtn jump" onClick={() => { const e = document.getElementById(to); e?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); e?.focus({ preventScroll: true }) }}>See the {n} {one}{n === 1 ? '' : 's'}</button>
}
export function DayReview({ date, a }: { date: string; a: Actions }) {
  const { entries, today, goals } = useStore()
  const x = useMemo(() => totalsFor(entries, date), [entries, date])
  const list = useMemo(() => entries.filter((e) => e.date === date).sort((p, q) => q.createdAt - p.createdAt), [entries, date])
  const upTo = useMemo(() => balances(entries, date), [entries, date])
  const sales = useMemo(() => ({ ...methodBreakdown(list, 'sale'), count: list.filter((e) => e.kind === 'sale').length }), [list])
  const spend = useMemo(() => ({ ...methodBreakdown(list, 'expense'), count: list.filter((e) => e.kind === 'expense').length }), [list])
  const asideList = list.filter((e) => isAside(e.kind))
  return (
    <div className="page review">
      <header className="head">
        {date === today
          ? <a className="link back" href="#/today"><Icon name="chevron" size={16} />Today</a>
          : <a className="link back" href="#/history"><Icon name="chevron" size={16} />History</a>}
        <h1>{date === today ? 'Review today' : 'Day review'}</h1><p className="date" data-testid="review-date">{prettyDate(date, today)}</p>
      </header>
      <div className="daynav">
        <a className="btn quiet small" href={`#/day/${addDays(date, -1)}`}>‹ Day before</a>
        <input type="date" aria-label="Choose a day" value={date} max={today} onChange={(e) => e.target.value && (location.hash = `#/day/${e.target.value}`)} />
        {date < today ? <a className="btn quiet small" href={`#/day/${addDays(date, 1)}`}>Next day ›</a> : <span />}
      </div>

      <section className="review-block" aria-label={`Business on ${dayName(date)}`}>
        <h2>Business, {dayName(date)}</h2>
        <dl className="figures lg">
          <div><dt>Sales</dt><dd data-testid="review-sales">{formatCedis(x.sale)}</dd><Split b={sales} id="review-sales" /><Jump to="review-sales-list" n={sales.count} one="sale" /></div>
          <div><dt>Business expenses</dt><dd data-testid="review-expense">{formatCedis(x.expense)}</dd><Split b={spend} id="review-expense" /><Jump to="review-expense-list" n={spend.count} one="expense" /></div>
        </dl>
        <p className="note">SikaWise does not work out profit because it does not know what your stock cost.</p>
      </section>

      <section className="review-block" aria-label={`Money set aside on ${dayName(date)}`}>
        <h2>Money set aside on {dayName(date)}</h2>
        <dl className="figures">
          <div><dt>Money for new stock, net change that day</dt><dd data-testid="review-stock">{formatSigned(x.stockNet)}</dd></div>
          <div><dt>Savings, net change that day</dt><dd data-testid="review-saved">{formatSigned(x.savedNet)}</dd></div>
        </dl>
        <div className="upto">
          <p className="label">Money for new stock, total from all days up to {dayName(date)}</p>
          <p className="mod-amount"><b data-testid="review-stock-total">{formatCedis(upTo.stock)}</b>{goals.stockTarget !== null && <span> of {formatCedis(goals.stockTarget)} goal</span>}</p>
          {goals.stockTarget !== null && <Progress target={goals.stockTarget} balance={upTo.stock} pot="stock" id="review-stock" />}
          {goals.stockTarget === null && <p className="note">No goal set yet.</p>}
          <p className="note">Savings up to {dayName(date)}: <b data-testid="review-saved-total">{formatCedis(upTo.saved)}</b></p>
        </div>
      </section>

      <section className="recent" aria-label="Entries">
        <div className="section-head"><h2>Records ({list.length})</h2></div>
        {list.length === 0 ? <p className="empty">Nothing was recorded on {dayName(date)}.</p> : (
          [['review-sales-list', `Sales (${sales.count})`, list.filter((e) => e.kind === 'sale')], ['review-expense-list', `Business expenses (${spend.count})`, list.filter((e) => e.kind === 'expense')], ['review-aside-list', `Set aside (${asideList.length})`, asideList]] as const
        ).filter(([, , l]) => l.length > 0).map(([id, title, l]) => (
          <div className="review-group" key={id}>
            <h3 id={id} tabIndex={-1}>{title}</h3>
            <ul className="rows">{l.map((e) => <EntryRow key={e.id} e={e} onOpen={a.fix} today={today} />)}</ul>
          </div>
        ))}
      </section>
    </div>
  )
}

/* ============================================================== SETTINGS */
interface InstallPromptEvent extends Event { prompt: () => Promise<void> }
let deferredInstall: InstallPromptEvent | null = null
if (typeof window !== 'undefined') addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e as InstallPromptEvent })

export function Settings({ a }: { a: Actions }) {
  const { entries, goals, today, restore } = useStore()
  const [pending, setPending] = useState<{ backup: BackupFile; name: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const installed = matchMedia('(display-mode: standalone)').matches
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => {}) }, [])
  const n = entries.length

  const download = () => {
    const blob = new Blob([JSON.stringify(buildBackup(entries, goals), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = `sikawise-backup-${localDateString()}.json`
    document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    setMsg({ ok: true, text: `Backup saved to your downloads: ${n} record${n === 1 ? '' : 's'} and your goals.` })
  }
  const choose = async (file: File | undefined) => {
    setMsg(null); setPending(null)
    if (!file) return
    const r = parseBackup(await file.text())
    if (!r.ok) { setMsg({ ok: false, text: `${r.error} Nothing was changed. Your records are safe.` }); return }
    setPending({ backup: r.backup, name: file.name })
  }
  const confirmRestore = async () => {
    if (!pending) return
    try {
      await restore(pending.backup.entries, pending.backup.goals)
      const c = pending.backup.entries.length
      setMsg({ ok: true, text: `Restored ${c} record${c === 1 ? '' : 's'} and your goals.` })
      a.toast('Backup restored')
    } catch { setMsg({ ok: false, text: 'The restore did not work, so nothing was changed. Your records are safe.' }) }
    setPending(null)
    if (fileRef.current) fileRef.current.value = ''
  }
  const dates = pending ? pending.backup.entries.map((e) => e.date).sort() : []
  const pc = pending?.backup.entries.length ?? 0
  return (
    <div className="page settings">
      <header className="head"><h1>{t.nav.settings}</h1><Readiness /></header>

      <section className="group" aria-labelledby="g-backup">
        <h2 id="g-backup">Back up</h2>
        <p>Your records live only on this phone. A backup is a file you can keep, so you can get them back if the phone is lost or its browser data is cleared.</p>
        <button className="btn primary" onClick={download} data-testid="download-backup"><Icon name="download" />Download a backup</button>
        <p className="note">{n} record{n === 1 ? '' : 's'} and your goals will be saved.{persisted === false ? ' This browser may clear data if the phone runs low on space, so back up often.' : ''}</p>
      </section>

      <section className="group" aria-labelledby="g-restore">
        <h2 id="g-restore">Restore</h2>
        <p>Choose a backup file you saved before. SikaWise checks it first and changes nothing until you confirm.</p>
        <label className="btn filebtn"><Icon name="upload" />Choose a backup file
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={(e) => choose(e.target.files?.[0])} data-testid="restore-input" />
        </label>
        {pending && (
          <div className="review-box" role="group" aria-label="Check before restoring" data-testid="restore-review">
            <h3>This file looks right</h3>
            <p><b>{pending.name}</b> has <b>{pc}</b> record{pc === 1 ? '' : 's'}{dates.length ? (dates[0] === dates[dates.length - 1] ? ` from ${fullDate(dates[0])}` : ` from ${fullDate(dates[0])} to ${fullDate(dates[dates.length - 1])}`) : ''} and {pending.backup.goals.stockTarget || pending.backup.goals.savingsTarget ? 'your goals' : 'no goals'}.</p>
            <p className="warn"><b>Restoring replaces everything on this phone.</b> Your {n} current record{n === 1 ? '' : 's'} and goals will be removed and swapped for the ones in this file. Download a backup first if you want to keep them.</p>
            <div className="btnrow">
              <button className="btn danger solid" onClick={confirmRestore} data-testid="confirm-restore">Replace my records with this backup</button>
              <button className="btn" onClick={() => { setPending(null); if (fileRef.current) fileRef.current.value = '' }}>Cancel, change nothing</button>
            </div>
          </div>
        )}
        {msg && <p className={msg.ok ? 'okmsg' : 'inline-error'} role={msg.ok ? 'status' : 'alert'} data-testid="backup-message">{msg.text}</p>}
      </section>

      <section className="group" aria-labelledby="g-install">
        <h2 id="g-install">Put SikaWise on your phone</h2>
        {installed ? <p className="okmsg">SikaWise is installed on this phone.</p> : (
          <>
            <ol className="steps">
              <li>Open SikaWise in <b>Chrome</b> on your Android phone.</li>
              <li>Tap the <b>⋮</b> menu at the top right.</li>
              <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li>
              <li>Open SikaWise from your home screen. It works without internet after the first time.</li>
            </ol>
            {deferredInstall && <button className="btn" onClick={() => deferredInstall?.prompt()}>Install now</button>}
          </>
        )}
      </section>

      <section className="group" aria-labelledby="g-know">
        <h2 id="g-know">Good to know</h2>
        <ul className="plain">
          <li>Everything stays on this phone. There are no accounts and nothing is sent anywhere.</li>
          <li>If you clear your browser data, your records are removed. Download a backup now and then.</li>
          <li>SikaWise only writes things down. It does not move money, pay anyone or connect to your bank or Mobile Money.</li>
          <li>The words and screens here are first guesses, to be checked with traders. Today is {fullDate(today)}.</li>
        </ul>
      </section>
    </div>
  )
}
