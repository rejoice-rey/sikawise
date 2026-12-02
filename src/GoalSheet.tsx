import { useEffect, useRef, useState } from 'react'
import { useStore } from './store'
import { Icon } from './ui'
import { t } from './strings'
import { POT_NAME, STOCK_NAME_SUGGESTIONS, parseCedis, pesewasToInput, type Pot } from './money'

export default function GoalSheet({ pot, onClose, onDone }: { pot: Pot; onClose: () => void; onDone: (m: string) => void }) {
  const { goals, updateGoals } = useStore()
  const current = pot === 'stock' ? goals.stockTarget : goals.savingsTarget
  const [amount, setAmount] = useState(current ? pesewasToInput(current) : '')
  const [name, setName] = useState(goals.savingsName)
  const [stockName, setStockName] = useState(goals.stockName ?? "")
  const [error, setError] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.() }
  }, [onClose])

  const write = async (target: number | null, message: string) => {
    try {
      await updateGoals(pot === 'stock' ? { ...goals, stockTarget: target, stockName: stockName.trim() } : { ...goals, savingsTarget: target, savingsName: name.trim() })
      onDone(message)
    } catch { setError('Could not save on this phone. Try again.') }
  }
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    const p = parseCedis(amount)
    if (!p.ok) { setError(p.error); ref.current?.focus(); return }
    await write(p.pesewas, 'Goal saved')
  }

  return (
    <div className="scrim" onClick={onClose}>
      <form className={`sheet a-${pot}`} role="dialog" aria-modal="true" aria-label={`Goal for ${POT_NAME[pot]}`} onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
        <div className="sheet-head"><h2>{pot === 'stock' ? 'Goal for new stock' : 'Savings goal'}</h2><button type="button" className="iconbtn" onClick={onClose} aria-label={t.close}><Icon name="close" /></button></div>
        <p className="hint">{pot === 'stock' ? 'How much do you want to have ready for your next bale?' : 'How much do you want to save?'} You can change it any time.</p>
        <label className="field amount-field">
          <span>Goal in Ghana cedis</span>
          <div className="money-box"><b aria-hidden="true">GH₵</b>
            <input ref={ref} inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError('') }} enterKeyHint="done" />
          </div>
        </label>
        {error && <p className="inline-error" role="alert"><Icon name="alert" size={18} />{error}</p>}
        {pot === 'stock' && (
          <div className="field">
            <label htmlFor="stock-name"><span>What do you call this goal? (you can skip this)</span></label>
            <input id="stock-name" type="text" maxLength={40} placeholder="For example: Next bale" value={stockName} onChange={(e) => setStockName(e.target.value)} />
            <fieldset className="chipset" aria-label="Suggested names">
              {STOCK_NAME_SUGGESTIONS.map((s) => <button type="button" key={s} aria-pressed={stockName === s} className={stockName === s ? 'on' : ''} onClick={() => setStockName(stockName === s ? '' : s)}>{s}</button>)}
            </fieldset>
          </div>
        )}
        {pot === 'saved' && (
          <label className="field"><span>What are you saving for? (you can skip this)</span>
            <input type="text" maxLength={60} placeholder="For example: school fees" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <div className="sheet-foot">
          <button type="submit" className="btn primary big">Save goal</button>
          {current !== null && <button type="button" className="textbtn danger" onClick={() => write(null, 'Goal removed')}>Remove this goal</button>}
        </div>
      </form>
    </div>
  )
}
