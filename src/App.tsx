import { useCallback, useEffect, useRef, useState } from 'react'
import { StoreProvider, useStore } from './store'
import { Icon, Problem, Toast } from './ui'
import { t } from './strings'
import EntrySheet, { sheetKey, type SheetInit } from './EntrySheet'
import GoalSheet from './GoalSheet'
import { Aside, DayReview, History, Settings, Today, type Actions } from './views'
import { isValidDateString, type Entry, type Pot } from './money'

type Route = { name: 'today' } | { name: 'aside' } | { name: 'history'; f: 'all' | 'sale' | 'expense' | 'aside' } | { name: 'settings' } | { name: 'day'; date: string }

function parseRoute(hash: string, today: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  if (path === 'aside') return { name: 'aside' }
  if (path === 'history') { const f = new URLSearchParams(query).get('f'); return { name: 'history', f: f === 'sale' || f === 'expense' || f === 'aside' ? f : 'all' } }
  if (path === 'settings') return { name: 'settings' }
  if (path.startsWith('day/')) { const d = path.slice(4); if (isValidDateString(d)) return { name: 'day', date: d > today ? today : d } }
  return { name: 'today' }
}

const NAV = [
  { id: 'today', label: t.nav.today, icon: 'today', href: '#/today' },
  { id: 'aside', label: t.nav.aside, icon: 'aside', href: '#/aside' },
  { id: 'history', label: t.nav.history, icon: 'history', href: '#/history' },
  { id: 'settings', label: t.nav.settings, icon: 'settings', href: '#/settings' },
] as const

function Shell() {
  const { today, ready, loadError, retryLoad, onboarded, finishOnboarding } = useStore()
  const [hash, setHash] = useState(location.hash)
  const [sheet, setSheet] = useState<SheetInit | null>(null)
  const [goalPot, setGoalPot] = useState<Pot | null>(null)
  const [toast, setToast] = useState<{ text: string; entry: Entry | null }>({ text: '', entry: null })
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => { const f = () => { setHash(location.hash); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const showToast = useCallback((text: string, entry: Entry | null = null) => {
    setToast({ text, entry }); clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast({ text: '', entry: null }), 4200)
  }, [])

  const actions: Actions = {
    newEntry: (type) => setSheet({ mode: 'new', type }),
    newAside: (pot, dir) => setSheet({ mode: 'new', type: 'aside', pot, dir }),
    fix: (entry: Entry) => setSheet({ mode: 'edit', entry }),
    editGoal: setGoalPot,
    toast: (m) => showToast(m),
  }
  const route = parseRoute(hash, today)
  const active = route.name === 'day' ? (route.date === today ? 'today' : 'history') : route.name
  const showDock = route.name === 'today'

  // Tell the CSS how tall the dock is, so nothing is ever hidden behind it (large text, narrow phones)
  useEffect(() => {
    const root = document.documentElement
    const dock = document.getElementById('dock')
    if (!showDock || !dock) { root.style.setProperty('--dock-h', '0px'); return }
    const set = () => root.style.setProperty('--dock-h', `${dock.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set); ro.observe(dock)
    return () => ro.disconnect()
  }, [showDock, ready])

  return (
    <div className="app">
      <nav className="nav" aria-label="Main">
        <p className="brand"><span className="mark" aria-hidden="true">₵</span>SikaWise</p>
        <ul>
          {NAV.map((n) => (
            <li key={n.id}><a href={n.href} aria-current={active === n.id ? 'page' : undefined} className={active === n.id ? 'on' : ''}><span className="navico"><Icon name={n.icon} /></span><span>{n.label}</span></a></li>
          ))}
        </ul>
      </nav>
      <main className="content">
        {loadError && <Problem title="Your records could not be opened" action="Try again" onAction={retryLoad}>{loadError} Nothing has been lost. Close other SikaWise tabs, check that you are not in a private window, then try again.</Problem>}
        {route.name === 'today' && <Today a={actions} />}
        {route.name === 'aside' && <Aside a={actions} />}
        {route.name === 'history' && <History a={actions} initial={route.f} />}
        {route.name === 'day' && <DayReview date={route.date} a={actions} />}
        {route.name === 'settings' && <Settings a={actions} />}
      </main>

      {sheet && <EntrySheet key={sheetKey(sheet)} init={sheet} onClose={() => setSheet(null)} onDone={(m, saved) => { setSheet(null); showToast(m, sheet.mode === 'new' ? saved : null) }} />}
      {goalPot && <GoalSheet pot={goalPot} onClose={() => setGoalPot(null)} onDone={(m) => { setGoalPot(null); showToast(m) }} />}
      {ready && !onboarded && <Welcome onClose={finishOnboarding} />}
      <Toast text={toast.text} action={toast.entry ? t.edit : undefined} onAction={() => { if (toast.entry) { setSheet({ mode: 'edit', entry: toast.entry }); setToast({ text: '', entry: null }) } }} />
    </div>
  )
}

function Welcome({ onClose }: { onClose: () => void }) {
  return (
    <div className="scrim center">
      <div className="sheet welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <h2 id="welcome-title">Welcome to SikaWise</h2>
        <ul className="plain">
          <li><b>Record a sale in three steps:</b> tap “{t.recordSale}”, type the amount, tap Save.</li>
          <li><b>Money for new stock</b> and <b>Savings</b> are written down separately. They are never counted as business spending.</li>
          <li>Your records stay on this phone and work without internet.</li>
        </ul>
        <div className="sheet-foot"><button className="btn primary big" onClick={onClose} autoFocus>Start</button><button className="textbtn" onClick={onClose}>Skip</button></div>
      </div>
    </div>
  )
}

export default function App() { return <StoreProvider><Shell /></StoreProvider> }
