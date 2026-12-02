import { useEffect, useState, type ReactNode } from 'react'
import { KIND_LABEL, METHOD_LABEL, formatCedis, formatSigned, isAside, isOut, potOf, prettyDate, progressPercent, shortDate, remainingToTarget, type Entry, type Kind, type Pot } from './money'
import { t } from './strings'

export type IconName = 'today' | 'aside' | 'history' | 'settings' | 'check' | 'plus' | 'minus' | 'jar' | 'savings' | 'close' | 'chevron' | 'cash' | 'phone' | 'alert' | 'download' | 'upload' | 'wifi-off' | 'out'

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" className="icon">
      {name === 'today' && <><rect x="4" y="5" width="16" height="15" rx="3" {...p} /><path d="M4 10h16M9 3v4M15 3v4" {...p} /></>}
      {name === 'aside' && <><path d="M7 4h10l-1.5 4h-7z" {...p} /><path d="M8.5 8C5 11 4.5 14 5 16.5 5.5 19 8 20 12 20s6.5-1 7-3.5C19.5 14 19 11 15.5 8" {...p} /></>}
      {name === 'history' && <><circle cx="12" cy="12" r="8.5" {...p} /><path d="M12 7v5l3.5 2" {...p} /></>}
      {name === 'settings' && <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" {...p} /><circle cx="16" cy="7" r="2" {...p} /><circle cx="8" cy="17" r="2" {...p} /></>}
      {name === 'check' && <path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === 'plus' && <path d="M12 5v14M5 12h14" {...p} />}
      {name === 'out' && <path d="M7 17 17 7M9 7h8v8" {...p} />}
      {name === 'minus' && <path d="M5 12h14" {...p} />}
      {name === 'jar' && <><path d="M8 4h8M9 4v2.5C6.5 8 6 10 6 12v5.5A2.5 2.5 0 0 0 8.5 20h7a2.5 2.5 0 0 0 2.5-2.5V12c0-2-.5-4-3-5.5V4" {...p} /><path d="M10 13.5h4" {...p} /></>}
      {name === 'savings' && <><circle cx="12" cy="12" r="8.5" {...p} /><path d="M12 7.5v9M9.5 10c0-1 1-1.8 2.5-1.8s2.5.8 2.5 1.8-1 1.6-2.5 1.9-2.5.9-2.5 1.9 1 1.8 2.5 1.8 2.5-.8 2.5-1.8" {...p} /></>}
      {name === 'close' && <path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'chevron' && <path d="M9 5l7 7-7 7" {...p} />}
      {name === 'cash' && <><rect x="3" y="7" width="18" height="10" rx="2" {...p} /><circle cx="12" cy="12" r="2.3" {...p} /></>}
      {name === 'phone' && <><rect x="7" y="3" width="10" height="18" rx="2.5" {...p} /><path d="M11 18h2" {...p} /></>}
      {name === 'alert' && <><path d="M12 4l9 16H3z" {...p} /><path d="M12 10v4M12 17h.01" {...p} /></>}
      {name === 'download' && <path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19h14" {...p} />}
      {name === 'upload' && <path d="M12 16V5M7.5 9 12 4.5 16.5 9M5 19h14" {...p} />}
      {name === 'wifi-off' && <><path d="M3 9a14 14 0 0 1 4-2.5M21 9a14 14 0 0 0-8-3.8M6.5 12.5A9 9 0 0 1 10 10.6M17.5 12.5a9 9 0 0 0-2.2-1.4M10 16.5a3.5 3.5 0 0 1 4 0M12 20h.01M4 4l16 16" {...p} /></>}
    </svg>
  )
}

/** Quiet readiness text beside the page title. Says in words whether entries will save with no internet. */
export function Readiness() {
  const [online, setOnline] = useState(navigator.onLine)
  const [ready, setReady] = useState(!!navigator.serviceWorker?.controller)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false), rdy = () => setReady(true)
    addEventListener('online', on); addEventListener('offline', off); addEventListener('sikawise-offline-ready', rdy)
    navigator.serviceWorker?.addEventListener('controllerchange', rdy)
    return () => { removeEventListener('online', on); removeEventListener('offline', off); removeEventListener('sikawise-offline-ready', rdy); navigator.serviceWorker?.removeEventListener('controllerchange', rdy) }
  }, [])
  const unsupported = !('serviceWorker' in navigator)
  const [cls, text] = unsupported ? ['bad', 'Offline use is not available in this browser'] : !online ? ['off', 'Offline. Records save on this phone'] : ready ? ['ok', 'Ready to work offline'] : ['wait', 'Getting ready for offline use…']
  return <p className={`ready ${cls}`} role="status" data-testid="offline-chip"><span className="dot" aria-hidden="true" />{text}</p>
}

/** A visible, actionable problem state (storage failed, browser cannot work offline). */
export function Problem({ title, children, action, onAction }: { title: string; children?: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="problem" role="alert">
      <Icon name="alert" />
      <div><p className="problem-title">{title}</p>{children && <p className="problem-body">{children}</p>}</div>
      {action && <button className="btn" onClick={onAction}>{action}</button>}
    </div>
  )
}

const ROW_ICON: Record<Kind, { icon: IconName; tone: string }> = {
  sale: { icon: 'plus', tone: 'sale' },
  expense: { icon: 'out', tone: 'expense' },
  stock: { icon: 'jar', tone: 'stock' },
  stock_out: { icon: 'jar', tone: 'stock' },
  saved: { icon: 'savings', tone: 'saved' },
  saved_out: { icon: 'savings', tone: 'saved' },
}

export function EntryRow({ e, onOpen, today, showDate }: { e: Entry; onOpen: (e: Entry) => void; today: string; showDate?: boolean }) {
  const aside = isAside(e.kind)
  const amount = aside ? formatSigned(isOut(e.kind) ? -e.pesewas : e.pesewas) : formatCedis(e.pesewas)
  // what she sees: money in is +, money out is −, so a list can be scanned by sign and colour
  const shown = e.kind === 'sale' ? `+${amount}` : e.kind === 'expense' ? `−${amount}` : amount
  const pot = potOf(e.kind)
  // the accessible label keeps the full detail (what a screen reader needs, and a stable name to find a row by)
  const detail = [showDate ? prettyDate(e.date, today) : '', e.method ? METHOD_LABEL[e.method] : '', e.category ?? '', e.note].filter(Boolean).join(' · ')
  // on screen: a readable title (her own note when she wrote one), then type, date and how it was paid
  const potWord = pot === 'stock' ? 'New stock' : 'Savings'
  let title: string
  const parts: string[] = []
  if (e.kind === 'sale') { title = e.note || 'Sale'; if (e.note) parts.push('Sale') }
  else if (e.kind === 'expense') { title = e.note || e.category || 'Expense'; if (e.note || e.category) parts.push('Expense'); if (e.note && e.category) parts.push(e.category) }
  else { title = isOut(e.kind) ? 'Took out' : 'Put aside'; parts.push(potWord); if (e.note) parts.push(e.note) }
  parts.push(shortDate(e.date)); if (e.method) parts.push(METHOD_LABEL[e.method])
  const sub = parts.join(' · ')
  const r = ROW_ICON[e.kind]
  return (
    <li>
      <button className="row" onClick={() => onOpen(e)} aria-label={`Edit: ${KIND_LABEL[e.kind]} ${amount}${detail ? ', ' + detail : ''}`}>
        <span className={`row-ico tone-${r.tone}`}><Icon name={r.icon} size={20} /></span>
        <span className="row-main">
          <span className="row-kind">{title}</span>
          <span className="row-sub">{sub}</span>
        </span>
        <span className="row-end">
          <span className={`row-amt amt-${e.kind}`}>{shown}</span>
          <span className="row-edit" aria-hidden="true">{t.edit}<Icon name="chevron" size={14} /></span>
        </span>
      </button>
    </li>
  )
}

/** The goal bar. `barOnly` draws just the bar, for cards that state "still needed" in their own heading. */
export function Progress({ target, balance, id, barOnly }: { target: number | null; balance: number; pot?: Pot; id: string; barOnly?: boolean }) {
  const pct = progressPercent(target, balance)
  const left = remainingToTarget(target, balance)
  if (target === null) return null
  return (
    <div className="progress">
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct} percent of the goal`} aria-label={`${pct} percent of the goal`}><span style={{ width: `${pct}%` }} /></div>
      {!barOnly && <p className="progress-text">
        <span>{left === 0
          ? <b className="reached" data-testid={`${id}-remaining`}><Icon name="check" size={16} /> {t.goalReached}</b>
          : <><b data-testid={`${id}-remaining`}>{formatCedis(left ?? 0)}</b> still needed</>}</span>
        <span className="pct">{pct}%</span>
      </p>}
    </div>
  )
}

export function Toast({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div className={`toast ${text ? 'show' : ''}`} role="status" aria-live="polite">
      <Icon name="check" size={20} /><span>{text}</span>
      {action && <button onClick={onAction}>{action}</button>}
    </div>
  )
}

export const potOfEntry = potOf
