import { useEffect, useRef, useState } from 'react'
import { useStore } from './store'
import { Icon } from './ui'
import { t } from './strings'
import {
  EXPENSE_CATEGORIES, METHODS, METHOD_LABEL, POT_NAME, balances, formatCedis, isAside, isOut, isValidDateString, kindFor, parseCedis, pesewasToInput, potOf, prettyDate,
  type Entry, type Kind, type Method, type Pot,
} from './money'

export type SheetInit =
  | { mode: 'new'; type: 'sale' | 'expense' }
  | { mode: 'new'; type: 'aside'; pot?: Pot; dir?: 'in' | 'out' }
  | { mode: 'edit'; entry: Entry }

const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`

export function sheetKey(s: SheetInit) {
  if (s.mode === 'edit') return s.entry.id
  return s.type === 'aside' ? `new-aside-${s.pot ?? ''}-${s.dir ?? ''}` : `new-${s.type}`
}

/** When a phone keyboard covers part of the page, lift the sheet so Save stays visible. */
function useKeyboardInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    update()
    vv.addEventListener('resize', update); vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update) }
  }, [])
  return inset
}

export default function EntrySheet({ init, onClose, onDone }: { init: SheetInit; onClose: () => void; onDone: (message: string, saved: Entry | null) => void }) {
  const { today, entries, saveOne, deleteOne } = useStore()
  const inset = useKeyboardInset()
  const editing = init.mode === 'edit' ? init.entry : null
  const type: 'sale' | 'expense' | 'aside' = init.mode === 'edit' ? (isAside(init.entry.kind) ? 'aside' : (init.entry.kind as 'sale' | 'expense')) : init.type
  const [pot, setPot] = useState<Pot>(editing ? potOf(editing.kind) ?? 'stock' : init.mode === 'new' && init.type === 'aside' ? init.pot ?? 'stock' : 'stock')
  const [dir, setDir] = useState<'in' | 'out'>(editing ? (isOut(editing.kind) ? 'out' : 'in') : init.mode === 'new' && init.type === 'aside' ? init.dir ?? 'in' : 'in')
  const [amount, setAmount] = useState(editing ? pesewasToInput(editing.pesewas) : '')
  const [date, setDate] = useState(editing ? editing.date : today)
  const [note, setNote] = useState(editing?.note ?? '')
  const [category, setCategory] = useState(editing?.category ?? '')
  const [method, setMethod] = useState<Method | ''>(editing?.method ?? '')
  const [error, setError] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const [busy, setBusy] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    amountRef.current?.focus()
    return () => { before?.focus?.() }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const kind: Kind = type === 'aside' ? kindFor(pot, dir) : type
  const held = balances(entries)[pot] - (editing && potOf(editing.kind) === pot ? (isOut(editing.kind) ? -editing.pesewas : editing.pesewas) : 0)
  const title = editing ? 'Edit entry' : type === 'sale' ? t.recordSale : type === 'expense' ? t.recordExpense : dir === 'out' ? 'Record money taken out' : 'Record money put aside'
  const accent = type === 'aside' ? pot : type
  const summary = [date !== today ? prettyDate(date, today) : 'Today', type !== 'aside' && method ? METHOD_LABEL[method] : '', category, note.trim() ? 'Note' : ''].filter(Boolean).join(' · ')

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (busy) return
    const parsed = parseCedis(amount)
    if (!parsed.ok) { setError(parsed.error); amountRef.current?.focus(); return }
    if (!isValidDateString(date) || date > today) { setError('Pick a real date that is not in the future.'); return }
    setBusy(true)
    const entry: Entry = { id: editing?.id ?? newId(), kind, pesewas: parsed.pesewas, date, note: note.trim(), createdAt: editing?.createdAt ?? Date.now() }
    if (kind === 'expense' && category) entry.category = category
    if ((kind === 'sale' || kind === 'expense') && method) entry.method = method
    const err = await saveOne(entry, !!editing)
    if (err) { setError(err); setBusy(false); return }
    const amt = formatCedis(entry.pesewas)
    const on = date !== today ? ` on ${prettyDate(date, today)}` : ''
    const what = kind === 'sale' ? `Sale saved: ${amt}` : kind === 'expense' ? `Expense saved: ${amt}`
      : `${isOut(kind) ? 'Took out of' : 'Put aside for'} ${pot === 'stock' ? 'new stock' : 'savings'}: ${amt}`
    onDone(editing ? `Changes saved: ${amt}` : `${what}${on}`, entry)
  }

  const remove = async () => {
    if (!editing) return
    const err = await deleteOne(editing)
    if (err) { setError(err); setConfirmDel(false); return }
    onDone('Entry deleted', null)
  }

  return (
    <div className="scrim" onClick={onClose} style={{ paddingBottom: inset }}>
      <form className={`sheet a-${accent}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="iconbtn" onClick={onClose} aria-label={t.close}><Icon name="close" /></button>
        </div>

        {type === 'aside' && (
          <>
            <div className="seg" role="radiogroup" aria-label="Which money">
              {(['stock', 'saved'] as const).map((x) => (
                <button type="button" key={x} role="radio" aria-checked={pot === x} className={`pot-${x} ${pot === x ? 'on' : ''}`} onClick={() => { setPot(x); amountRef.current?.focus() }}>{POT_NAME[x]}</button>
              ))}
            </div>
            <div className="seg" role="radiogroup" aria-label="Put aside or took out">
              {(['in', 'out'] as const).map((x) => (
                <button type="button" key={x} role="radio" aria-checked={dir === x} className={dir === x ? 'on' : ''} onClick={() => { setDir(x); amountRef.current?.focus() }}>{x === 'in' ? 'I put money aside' : 'I took money out'}</button>
              ))}
            </div>
            <p className="hint">{dir === 'out' ? `You have ${formatCedis(Math.max(0, held))} in ${POT_NAME[pot]}. ` : ''}{t.asideExplain}</p>
          </>
        )}

        <label className="field amount-field">
          <span>Amount in Ghana cedis</span>
          <div className="money-box">
            <b aria-hidden="true">GH₵</b>
            <input ref={amountRef} inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} aria-invalid={!!error} aria-describedby={error ? 'sheet-error' : undefined}
              onChange={(e) => { setAmount(e.target.value); setError('') }} enterKeyHint="done" />
          </div>
        </label>
        {error && <p className="inline-error" role="alert" id="sheet-error"><Icon name="alert" size={18} />{error}</p>}

        <details className="more" open={!!editing}>
          <summary><span>{t.addDetails}</span><small>{summary}</small></summary>
          <div className="more-body">
            <label className="field">
              <span>Date</span>
              <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </label>
            {(kind === 'sale' || kind === 'expense') && (
              <fieldset className="chipset">
                <legend>How was it paid? (a note only)</legend>
                {METHODS.map((m) => (
                  <button type="button" key={m} aria-pressed={method === m} className={method === m ? 'on' : ''} onClick={() => setMethod(method === m ? '' : m)}><Icon name={m === 'cash' ? 'cash' : 'phone'} size={18} />{METHOD_LABEL[m]}</button>
                ))}
              </fieldset>
            )}
            {kind === 'expense' && (
              <fieldset className="chipset">
                <legend>What was it for?</legend>
                {EXPENSE_CATEGORIES.map((c) => (
                  <button type="button" key={c} aria-pressed={category === c} className={category === c ? 'on' : ''} onClick={() => setCategory(category === c ? '' : c)}>{c}</button>
                ))}
              </fieldset>
            )}
            <label className="field">
              <span>Note (you can skip this)</span>
              <input type="text" maxLength={120} placeholder={type === 'sale' ? 'For example: 2 shirts' : type === 'expense' ? 'For example: taxi to market' : 'For example: for the next bale'} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            {editing && !confirmDel && <button type="button" className="textbtn danger" onClick={() => setConfirmDel(true)}>Delete this entry</button>}
            {editing && confirmDel && (
              <div className="confirm">
                <p>Delete this entry for {formatCedis(editing.pesewas)}? This cannot be undone.</p>
                <div><button type="button" className="btn danger solid" onClick={remove}>Yes, delete it</button><button type="button" className="btn" onClick={() => setConfirmDel(false)}>No, keep it</button></div>
              </div>
            )}
          </div>
        </details>

        <div className="sheet-foot">
          <button type="submit" className="btn primary big" disabled={busy}>{t.save}</button>
        </div>
      </form>
    </div>
  )
}
