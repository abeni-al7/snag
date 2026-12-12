import { Check, Copy } from 'lucide-react'
import { useId, useState } from 'react'
import { checkRewrite, Superseded } from '../lib/analyzer.ts'
import type { CheckView, RewriteView } from '../lib/view.ts'
import { useCopied } from './useCopied.ts'

interface Props {
  source: string
  flags: string
  rewrite: RewriteView | null
  verdict: 'safe' | 'polynomial' | 'exponential'
}

type Stamp = 'proven' | 'tested' | 'differs' | 'unknown' | 'slow'

function stampOf(verdict: string, eq: string): Stamp {
  if (eq === 'differs') return 'differs'
  if (verdict !== 'safe') return 'slow'
  return eq as Stamp
}

const STAMP_TEXT: Record<Stamp, string> = {
  proven: 'Proven equal',
  tested: 'Tested equal',
  differs: 'Differs',
  unknown: 'Not compared',
  slow: 'Still slow',
}

function StampMark({ kind }: { kind: Stamp }) {
  return <span className={`stamp stamp-${kind}`}>{STAMP_TEXT[kind]}</span>
}

export function Fix({ source, flags, rewrite, verdict }: Props) {
  const id = useId()
  const { copied, copy } = useCopied()
  const [draft, setDraft] = useState('')
  const [checks, setChecks] = useState<CheckView[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.replace(/^\/(.*)\/[a-z]*$/s, '$1')
    if (!text.trim()) return
    setBusy(true)
    setError(null)
    try {
      const c = await checkRewrite(source, flags, text)
      // Every check stays on the list: a rewrite that differs is kept, struck, with its counterexample.
      setChecks((list) => [c, ...list.filter((x) => x.source !== c.source)].slice(0, 6))
      setDraft('')
    } catch (err) {
      if (!(err instanceof Superseded)) setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel fix-panel" aria-labelledby="fix-title">
      <header className="panel-head">
        <h2 id="fix-title">Fix</h2>
      </header>
      {verdict === 'safe' ? (
        <p className="panel-lede">Nothing to fix. You can still check a variant below against this pattern.</p>
      ) : rewrite ? (
        <div className="rewrite">
          <div className="rewrite-code">
            <code>
              /{rewrite.source}/{flags}
            </code>
            <StampMark kind={stampOf('safe', rewrite.equivalence.result)} />
          </div>
          <p className="rewrite-proof">{rewrite.equivalenceText}</p>
          <p className="rewrite-why">{rewrite.why}</p>
          {rewrite.capturesChanged && <p className="rewrite-warn">Capture groups change. Check code that reads match groups by number.</p>}
          <button type="button" className="btn btn-cyan" onClick={() => copy(rewrite.source)}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy rewrite'}
          </button>
        </div>
      ) : (
        <p className="panel-lede">
          No standard rewrite makes this pattern safe while matching the same strings. Common ways out: anchor it with <code>^</code>, bound the
          repeat with <code>{'{0,64}'}</code>, or cap the input length before matching. Check your attempt below.
        </p>
      )}
      <form className="check-form" onSubmit={submit}>
        <label htmlFor={`${id}-r`} className="field-label">
          Check your own rewrite
        </label>
        <div className="check-row">
          <input id={`${id}-r`} className="mono-input" value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} autoComplete="off" placeholder="^\w+(\s\w+)*\s?$" />
          <button type="submit" className="btn" disabled={busy || !draft.trim()}>
            {busy ? 'Checking' : 'Check'}
          </button>
        </div>
        {error && <p className="form-error">{error}</p>}
      </form>
      {checks.length > 0 && (
        <ul className="checks">
          {checks.map((c) => {
            const k = stampOf(c.verdict, c.equivalence.result)
            return (
              <li key={c.source} className={k === 'differs' || k === 'slow' ? 'is-struck' : ''}>
                <div className="rewrite-code">
                  <code>/{c.source}/</code>
                  <StampMark kind={k} />
                </div>
                <p>{k === 'slow' ? `Still ${c.verdict}${c.degree ? ` (degree ${c.degree})` : ''}. ${c.equivalenceText}` : c.equivalenceText}</p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
