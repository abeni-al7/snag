import { useId } from 'react'

export interface Mark {
  span: [number, number]
  label: string
}

interface FieldProps {
  source: string
  flags: string
  onSource: (s: string) => void
  onFlags: (f: string) => void
  status: string
  error: { message: string; at?: number } | null
  marks: Mark[]
  /** Source span of the move being shown in the maze, if any. */
  active: [number, number] | null
}

const BAND = 4
const STEP = 6

/**
 * The pattern being checked, with the parts to blame marked on its own
 * characters. A transparent text area sits over a mirror of the same text;
 * the mirror draws one magenta band per mark under the characters it covers
 * and a number at its start. Both wrap the same way, so long patterns keep
 * their marks in view on a phone.
 */
export function PatternField({ source, flags, onSource, onFlags, status, error, marks, active }: FieldProps) {
  const id = useId()
  const chars = source.split('')
  return (
    <div className="pattern-field">
      <div className="pattern-labels">
        <label htmlFor={`${id}-p`} className="field-label">
          Pattern
        </label>
        <label className="flags-field">
          <span>Flags</span>
          <input value={flags} onChange={(e) => onFlags(e.target.value.replace(/[^a-z]/g, ''))} spellCheck={false} autoComplete="off" maxLength={8} placeholder="none" />
        </label>
      </div>
      <div className={`pattern-input${error ? ' has-error' : ''}`} style={{ ['--depth' as string]: marks.length }}>
        <div className="pattern-mirror" aria-hidden="true">
          {chars.map((c, i) => {
            const on = marks.map((m, k) => (i >= m.span[0] && i < m.span[1] ? k : -1)).filter((k) => k >= 0)
            const starts = marks.filter((m) => m.span[0] === i)
            const lit = active && i >= active[0] && i < active[1]
            const bands = on.map((k) => `linear-gradient(var(--magenta), var(--magenta)) 0 calc(100% - ${k * STEP}px) / 100% ${BAND}px no-repeat`)
            return (
              <span key={i} className={`pm${on.length ? ' is-blamed' : ''}${lit ? ' is-active' : ''}`} style={bands.length ? { background: [...bands, lit ? 'var(--yellow)' : 'transparent'].join(', ') } : undefined}>
                {c}
                {starts.map((m) => (
                  <span key={m.label} className="pm-label" style={{ ['--mark' as string]: marks.indexOf(m) }}>
                    {m.label}
                  </span>
                ))}
              </span>
            )
          })}
          {/* Keeps the last line's height when the pattern ends in a space. */}
          <span className="pm">{'​'}</span>
        </div>
        <textarea
          id={`${id}-p`}
          value={source}
          rows={1}
          onChange={(e) => onSource(e.target.value.replace(/[\r\n]+/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-invalid={!!error}
          aria-describedby={`${id}-s`}
          placeholder="^(\w+\s?)*$"
        />
      </div>
      <p id={`${id}-s`} className={`pattern-status${error ? ' is-error' : ''}`} aria-live="polite">
        {error ? error.message : status}
      </p>
    </div>
  )
}

interface KeyProps {
  source: string
  marks: Mark[]
  overlap: string | null
  search: boolean
}

/** The marks in words, under the field. */
export function MarkKey({ source, marks, overlap, search }: KeyProps) {
  if (!marks.length) return null
  return (
    <p className="marked-key">
      {marks.map((m) => (
        <span key={m.label}>
          <b>{m.label}</b> <code>{source.slice(...m.span)}</code>
        </span>
      ))}
      {overlap && (
        <span>
          {marks.length > 1 ? 'Both can match' : 'It can match'} {overlap.startsWith('any ') ? overlap : <code>{overlap}</code>}
          {search ? ', and the engine retries it from every start position' : ''}.
        </span>
      )}
    </p>
  )
}
