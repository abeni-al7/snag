import { useId } from 'react'
import { visible } from '../lib/format.ts'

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
}

/** The pattern being checked. Analysis reruns as it changes. */
export function PatternField({ source, flags, onSource, onFlags, status, error }: FieldProps) {
  const id = useId()
  return (
    <div className="pattern-field">
      <div className="pattern-row">
        <label htmlFor={`${id}-p`} className="field-label">
          Pattern
        </label>
        <div className={`pattern-input${error ? ' has-error' : ''}`}>
          <span className="slash" aria-hidden="true">
            /
          </span>
          <input
            id={`${id}-p`}
            value={source}
            onChange={(e) => onSource(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-invalid={!!error}
            aria-describedby={`${id}-s`}
            placeholder="^(\w+\s?)*$"
          />
          <span className="slash" aria-hidden="true">
            /
          </span>
          <input
            className="flags"
            value={flags}
            onChange={(e) => onFlags(e.target.value.replace(/[^a-z]/g, ''))}
            aria-label="Flags"
            spellCheck={false}
            autoComplete="off"
            maxLength={8}
            placeholder="flags"
          />
        </div>
      </div>
      <p id={`${id}-s`} className={`pattern-status${error ? ' is-error' : ''}`} aria-live="polite">
        {error ? error.message : status}
      </p>
    </div>
  )
}

interface MarkedProps {
  source: string
  marks: Mark[]
  /** Source span of the step being shown in the maze, if any. */
  active: [number, number] | null
  overlap: string | null
  search: boolean
}

/**
 * The pattern set one character per cell, with a numbered bar under each
 * blamed part. Bars stack when parts nest.
 */
export function MarkedPattern({ source, marks, active, overlap, search }: MarkedProps) {
  const cells = source.split('')
  const depth = marks.length
  return (
    <figure className="marked" aria-label="The pattern with the parts to blame marked">
      <div className="marked-cells" style={{ gridTemplateColumns: `repeat(${cells.length}, var(--cell))` }}>
        {cells.map((c, i) => {
          const on = active && i >= active[0] && i < active[1]
          const blamed = marks.some((m) => i >= m.span[0] && i < m.span[1])
          return (
            <span key={i} className={`cell${on ? ' is-active' : ''}${blamed ? ' is-blamed' : ''}`}>
              {visible(c)}
            </span>
          )
        })}
        {marks.map((m, k) => (
          <span
            key={k}
            className="bar"
            style={{ gridColumn: `${m.span[0] + 1} / ${m.span[1] + 1}`, gridRow: k + 2 }}
            title={`${m.label}: ${source.slice(...m.span)}`}
          >
            <span className="bar-label">{m.label}</span>
          </span>
        ))}
        {depth === 0 && <span className="bar-none" style={{ gridColumn: `1 / ${cells.length + 1}` }} />}
      </div>
      {marks.length > 0 && (
        <figcaption className="marked-key">
          {marks.map((m, k) => (
            <span key={k}>
              <b>{m.label}</b> <code>{source.slice(...m.span)}</code>
            </span>
          ))}
          {overlap && (
            <span>
              {marks.length > 1 ? 'Both can match' : 'It can match'} <code>{overlap}</code>
              {search ? ', and the engine retries it from every start position' : ''}.
            </span>
          )}
        </figcaption>
      )}
    </figure>
  )
}
