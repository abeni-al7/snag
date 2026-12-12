import { Copy } from 'lucide-react'
import type { Verdict as V } from '@snag/core'
import { asTime, num, verdictLine, verdictWord, VERDICT, visible } from '../lib/format.ts'
import type { FindingView } from '../lib/view.ts'
import { useCopied } from './useCopied.ts'

interface Props {
  verdict: V
  finding: FindingView | undefined
  busy: boolean
}

export function Verdict({ verdict, finding, busy }: Props) {
  const ink = VERDICT[verdict].ink
  return (
    <section className={`verdict ink-${ink}${busy ? ' is-busy' : ''}`} aria-labelledby="verdict-word">
      <div className="verdict-word-block">
        <h1 id="verdict-word" className="verdict-word">
          {verdictWord(verdict, finding)}
        </h1>
        <p className="verdict-line">{verdictLine(verdict, finding)}</p>
      </div>
      {finding ? <Attack f={finding} /> : <SafeNote />}
    </section>
  )
}

function SafeNote() {
  return (
    <div className="attack attack-safe">
      <p>Snag searched the pattern for two ways to read the same text and found none that the engine would explore. The maze below shows it matching a typical input in one pass.</p>
    </div>
  )
}

function Attack({ f }: { f: FindingView }) {
  const { copied, copy } = useCopied()
  const n = 3
  const pre = [...f.prefix]
  const pump = [...f.pump.repeat(n)]
  const suf = [...f.suffix]
  const full = f.secondAt ? f.prefix + f.pump.repeat(Math.max(1, Math.round((f.secondAt - f.prefix.length - f.suffix.length) / f.pump.length))) + f.suffix : null
  const last = f.samples.filter((s) => !s.gaveUp).at(-1)
  const reps = f.secondAt ? Math.max(1, Math.round((f.secondAt - f.prefix.length - f.suffix.length) / f.pump.length)) : 0
  // Too long to paste as text, so it is offered as an expression that builds it.
  const code = `${JSON.stringify(f.prefix)} + ${JSON.stringify(f.pump)}.repeat(${reps}) + ${JSON.stringify(f.suffix)}`
  return (
    <div className="attack">
      <p className="attack-head">Attack string</p>
      <div className="attack-cells" aria-label={`${JSON.stringify(f.prefix)}, then ${JSON.stringify(f.pump)} repeated, then ${JSON.stringify(f.suffix)}`}>
        {pre.map((c, i) => (
          <span key={`a${i}`} className="cell">
            {visible(c)}
          </span>
        ))}
        <span className="pump" aria-hidden="true">
          {pump.map((c, i) => (
            <span key={`p${i}`} className="cell">
              {visible(c)}
            </span>
          ))}
          <span className="pump-label">{[...f.pump].map(visible).join("")} × n</span>
        </span>
        {suf.map((c, i) => (
          <span key={`s${i}`} className="cell is-suffix">
            {visible(c)}
          </span>
        ))}
      </div>
      <p className="attack-cost">
        <span>
          {f.secondAt ? (
            <>
              About one second of CPU at <b>{num(f.secondAt)} characters</b>
              {last ? `; measured ${num(last.steps)} steps at ${last.length}.` : '.'}
            </>
          ) : (
            last && `Measured ${num(last.steps)} steps at ${last.length} characters (${asTime(last.steps)}).`
          )}
        </span>
        {full && (
          <button type="button" className="btn btn-quiet btn-small" onClick={() => copy(full.length <= 4000 ? full : code)}>
            <Copy aria-hidden="true" size={14} />
            {copied ? 'Copied' : full.length <= 4000 ? `Copy the ${num(full.length)}-character attack` : 'Copy the attack as JavaScript'}
          </button>
        )}
      </p>
    </div>
  )
}
