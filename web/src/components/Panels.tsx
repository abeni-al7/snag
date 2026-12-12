import { Check, Copy, Link2, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { SharedResult } from '@snag/core'
import { Superseded, tryPattern } from '../lib/analyzer.ts'
import { buildPrompt, citations } from '../lib/explain.ts'
import { expiry, num, visible } from '../lib/format.ts'
import { GeminiError, generate, loadKey, saveKey } from '../lib/gemini.ts'
import { canDelete, linkFor, remove, share } from '../lib/share.ts'
import type { TryView, View } from '../lib/view.ts'
import { useCopied } from './useCopied.ts'

const DEFAULT_INPUTS = ['hello world', 'hello  world', 'a'.repeat(22) + '!']

export function TryPanel({ source, flags, valid }: { source: string; flags: string; valid: boolean }) {
  const id = useId()
  const [text, setText] = useState(DEFAULT_INPUTS.join('\n'))
  const [rows, setRows] = useState<TryView[]>([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!valid) return
    const inputs = text.split('\n').slice(0, 20)
    setRunning(true)
    const t = window.setTimeout(() => {
      tryPattern(source, flags, inputs)
        .then((r) => {
          setRows(r)
          setError('')
          setRunning(false)
        })
        .catch((e: Error) => {
          if (e instanceof Superseded) return
          setError(e.message)
          setRunning(false)
        })
    }, 200)
    return () => clearTimeout(t)
  }, [source, flags, text, valid])

  return (
    <div className="tab-body">
      <label htmlFor={`${id}-t`} className="field-label">
        Inputs, one per line
      </label>
      <textarea id={`${id}-t`} className="mono-input try-input" value={text} onChange={(e) => setText(e.target.value)} rows={4} spellCheck={false} />
      {error && <p className="form-error">{error}</p>}
      <p className="try-status" aria-live="polite">
        {running ? 'Running the inputs through the counting engine…' : `${rows.length} ${rows.length === 1 ? 'input' : 'inputs'}, up to 5 million steps each.`}
      </p>
      <div className="table-scroll">
      <table className={`try-table${running ? ' is-running' : ''}`}>
        <caption className="sr-only">Each input, whether it matched, and the steps it took</caption>
        <thead>
          <tr>
            <th scope="col">Input</th>
            <th scope="col">Result</th>
            <th scope="col" className="num">
              Steps
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>
                <code className="try-text">{[...r.input].slice(0, 40).map(visible).join('') || <span className="muted">(empty)</span>}</code>
              </td>
              <td>{r.gaveUp ? <span className="result-limit">Stopped at 5M steps</span> : r.matched ? <span className="result-yes">Match</span> : <span className="result-no">No match</span>}</td>
              <td className={`num${r.steps > 100_000 ? ' is-heavy' : ''}`}>{num(r.steps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  )
}

interface ShareProps {
  makeDoc: (title: string) => SharedResult
  sharedId: string | null
}

export function SharePanel({ makeDoc, sharedId }: ShareProps) {
  const id = useId()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [made, setMade] = useState<{ id: string; expiresAt: string } | null>(null)
  const { copied, copy } = useCopied()
  const link = made?.id ?? sharedId

  const run = async () => {
    setBusy(true)
    setError('')
    try {
      setMade(await share(makeDoc(title)))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const del = async () => {
    if (!link) return
    setBusy(true)
    setError('')
    try {
      await remove(link)
      setMade(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tab-body">
      {link ? (
        <>
          <p>Anyone with this link can see the pattern and its result{made ? ` until ${expiry(made.expiresAt)}` : ''}. Your test inputs are not in it.</p>
          <div className="check-row">
            <input className="mono-input" readOnly value={linkFor(link)} aria-label="Shared link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-ink" onClick={() => copy(linkFor(link))}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          {canDelete(link) && (
            <button type="button" className="btn btn-quiet" onClick={del} disabled={busy}>
              <Trash2 size={16} aria-hidden="true" />
              Delete link
            </button>
          )}
        </>
      ) : (
        <>
          <p>A link holds the pattern, the verdict, the attack, the measurements and the fix. It does not hold your test inputs. Links last 30 days and you can delete yours sooner.</p>
          <label htmlFor={`${id}-title`} className="field-label">
            Title, optional
          </label>
          <input id={`${id}-title`} className="text-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Signup form: name field" />
          <button type="button" className="btn btn-ink" onClick={run} disabled={busy}>
            <Link2 size={16} aria-hidden="true" />
            {busy ? 'Making the link' : 'Make a link'}
          </button>
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export function ExplainPanel({ view, onMark }: { view: View; onMark: (n: number) => void }) {
  const id = useId()
  const initial = loadKey()
  const [key, setKey] = useState(initial.key)
  const [remember, setRemember] = useState(initial.remembered)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const marks = view.findings[0]?.spans.length ?? 0
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    abort.current?.abort()
    setText('')
    setError('')
  }, [view])

  const run = async () => {
    saveKey(key.trim(), remember)
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(true)
    setError('')
    setText('')
    try {
      await generate(key.trim(), buildPrompt(view), setText, ctl.signal)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setError(e instanceof GeminiError ? e.message : 'Gemini could not answer. Try again.')
    } finally {
      if (abort.current === ctl) setBusy(false)
    }
  }

  const cited = citations(text, marks)
  return (
    <div className="tab-body">
      <p>Gemini explains the result in plain words, with your own key. It gets the pattern, the verdict, the attack and the marked parts, not your test inputs.</p>
      <label htmlFor={`${id}-k`} className="field-label">
        Gemini API key
      </label>
      <input id={`${id}-k`} className="text-input" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste a key from Google AI Studio" />
      <label className="check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Remember the key on this device
      </label>
      <button type="button" className="btn btn-ink" onClick={run} disabled={busy || !key.trim()}>
        {busy ? 'Explaining' : 'Explain this result'}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {text && (
        <div className="answer" aria-live="polite">
          {text.split(/\n{2,}/).map((para, i) => (
            <p key={i}>{linkMarks(para, marks, onMark)}</p>
          ))}
          {!busy && (
            <p className="cites">
              {cited.known.length ? `Cites ${cited.known.map((n) => `P${n}`).join(', ')}.` : 'Cites no marked parts.'}
              {cited.unknown.length > 0 && <strong> Also cites {cited.unknown.map((n) => `P${n}`).join(', ')}, which do not exist: read those lines with care.</strong>}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function linkMarks(text: string, count: number, onMark: (n: number) => void) {
  return text.split(/(\[?P\d{1,3}\]?)/g).map((p, i) => {
    const m = /^\[?P(\d{1,3})\]?$/.exec(p)
    if (!m) return p
    const n = Number(m[1])
    return n >= 1 && n <= count ? (
      <button key={i} type="button" className="cite" onClick={() => onMark(n)}>
        P{n}
      </button>
    ) : (
      <span key={i} className="cite cite-bad">
        P{n}
      </span>
    )
  })
}

