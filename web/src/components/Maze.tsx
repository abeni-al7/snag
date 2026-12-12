import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { TraceEvent } from '@snag/core'
import { num, plural, visible } from '../lib/format.ts'
import type { TraceView } from '../lib/view.ts'

interface Props {
  source: string
  rewriteSource: string | null
  trace: TraceView
  rewriteTrace: TraceView | null
  onActive: (span: readonly [number, number] | null, which: 'original' | 'rewrite') => void
}

const ROW = 22
const LABEL = 34
const HEAD = 6

/**
 * The search maze: input characters down the side, one column per step the
 * engine takes. The route moves down a row each time a character is taken
 * and jumps back up when the engine backs out of a dead end.
 */
export function Maze({ source, rewriteSource, trace, rewriteTrace, onActive }: Props) {
  const [which, setWhich] = useState<'original' | 'rewrite'>('original')
  const t = which === 'rewrite' && rewriteTrace ? rewriteTrace : trace
  const src = which === 'rewrite' && rewriteSource ? rewriteSource : source
  const last = t.events.length - 1
  const [index, setIndex] = useState(last)
  const [playing, setPlaying] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  // A new trace starts fully drawn, so the whole route is visible first.
  useEffect(() => {
    setIndex(t.events.length - 1)
    setPlaying(false)
  }, [t])

  // A new pattern opens on its own search, not the previous pattern's rewrite.
  useEffect(() => {
    setWhich('original')
  }, [trace])

  useEffect(() => {
    if (!playing) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const stepEvery = reduce ? 160 : Math.max(8, Math.min(60, 6000 / Math.max(1, t.events.length)))
    timer.current = window.setInterval(() => {
      setIndex((i) => {
        if (i >= t.events.length - 1) {
          setPlaying(false)
          return i
        }
        return i + 1
      })
    }, stepEvery)
    return () => clearInterval(timer.current)
  }, [playing, t])

  const ev = t.events[index]
  useEffect(() => {
    onActive(ev && index < last ? ev.span : null, which)
  }, [ev, index, last, which, onActive])

  const { width, height, path, done, deadEnds, x, y } = useMemo(() => layout(t), [t])
  const head = ev ? { cx: x(index) + colWidth(t) / 2, cy: y(posAfter(ev)) } : null
  const doneUpTo = done.slice(0, index + 1).join(' ')

  const backs = t.events.filter((e) => e.kind === 'back').length

  return (
    <section className="panel maze-panel" aria-labelledby="maze-title">
      <header className="panel-head">
        <h2 id="maze-title">Search maze</h2>
        {rewriteTrace && (
          <div className="seg" role="tablist" aria-label="Which pattern to trace">
            <button role="tab" aria-selected={which === 'original'} className={which === 'original' ? 'is-on' : ''} onClick={() => setWhich('original')}>
              Original <span className="seg-count">{num(trace.steps)}</span>
            </button>
            <button role="tab" aria-selected={which === 'rewrite'} className={which === 'rewrite' ? 'is-on is-rewrite' : ''} onClick={() => setWhich('rewrite')}>
              Rewrite <span className="seg-count">{num(rewriteTrace.steps)}</span>
            </button>
          </div>
        )}
      </header>
      <p className="panel-lede">
        The engine reading <code>{t.chars.map(visible).join('')}</code>: {plural(t.steps, 'step')}, {plural(backs, 'back-up')}{t.matched ? ', then a match' : ', and no match'}.
        {' '}Each column below is one move: taking a character, hitting a dead end or backing up.{t.cut && ' The drawing stops at the first 1,200 moves.'}
      </p>
      <div className={`maze-scroll${which === 'rewrite' ? ' is-rewrite' : ''}`}>
        <svg className="maze" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Route of ${t.events.length} steps over ${t.chars.length} characters`}>
          {t.chars.map((c, i) => (
            <g key={i}>
              <rect className="maze-row" x={LABEL} y={y(i)} width={width - LABEL} height={ROW} />
              <text className="maze-char" x={LABEL / 2} y={y(i) + ROW / 2 + 5} textAnchor="middle">
                {visible(c)}
              </text>
            </g>
          ))}
          <line className="maze-end" x1={LABEL} x2={width} y1={y(t.chars.length)} y2={y(t.chars.length)} />
          <path className="maze-route is-ahead" d={path} />
          <path className="maze-route is-done" d={doneUpTo} />
          {deadEnds.map((d, i) =>
            d.i <= index ? <line key={i} className="maze-wall" x1={d.x - 4} x2={d.x + 4} y1={d.y} y2={d.y} /> : null,
          )}
          {head && <circle className="maze-head" cx={head.cx} cy={head.cy} r={4.5} />}
        </svg>
      </div>
      <div className="scrub">
        <button type="button" className="btn btn-icon" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play the search'}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
        <button type="button" className="btn btn-icon" onClick={() => setIndex((i) => Math.max(0, i - 1))} aria-label="Previous step" disabled={index <= 0}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, last)}
          value={Math.max(0, index)}
          onChange={(e) => {
            setPlaying(false)
            setIndex(Number(e.target.value))
          }}
          aria-label="Move through the search"
          aria-valuetext={`Move ${index + 1} of ${t.events.length}`}
        />
        <button type="button" className="btn btn-icon" onClick={() => setIndex((i) => Math.min(last, i + 1))} aria-label="Next step" disabled={index >= last}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <span className="scrub-count">
          Move {num(index + 1)} of {num(t.events.length)}
        </span>
      </div>
      <p className="scrub-caption" aria-live="polite">
        {ev ? describe(ev, src, t.chars) : 'No steps recorded.'}
      </p>
    </section>
  )
}

const colWidth = (t: TraceView) => Math.max(1.5, Math.min(14, 760 / Math.max(1, t.events.length)))

/** Where the engine stands after an event. */
function posAfter(e: TraceEvent): number {
  return e.kind === 'try' ? e.pos + 1 : e.pos
}

function layout(t: TraceView) {
  const w = colWidth(t)
  const x = (i: number) => LABEL + i * w
  const y = (pos: number) => HEAD + pos * ROW
  const width = Math.ceil(LABEL + t.events.length * w + 8)
  const height = HEAD + (t.chars.length + 1) * ROW
  const done: string[] = []
  const deadEnds: { i: number; x: number; y: number }[] = []
  let pos = 0
  let cx = LABEL
  // One path segment per event, so the drawn route can stop at any step.
  for (let i = 0; i < t.events.length; i++) {
    const e = t.events[i]!
    const nx = cx + w
    let seg = i === 0 ? `M${cx},${y(pos)}` : ''
    if (e.kind === 'back') {
      seg += `V${y(e.pos)}H${nx}`
      pos = e.pos
    } else if (e.kind === 'try') {
      seg += `H${nx}V${y(e.pos + 1)}`
      pos = e.pos + 1
    } else {
      seg += `H${nx}`
      if (e.kind === 'fail') deadEnds.push({ i, x: nx, y: y(pos) })
    }
    done.push(seg)
    cx = nx
  }
  return { width, height, path: done.join(' '), done, deadEnds, x, y }
}

function describe(e: TraceEvent, source: string, chars: string[]): string {
  const part = source.slice(e.span[0], e.span[1]) || 'the pattern'
  const c = chars[e.pos]
  const at = `position ${e.pos}`
  switch (e.kind) {
    case 'try':
      return `${part} takes “${visible(c ?? '')}” at ${at}.`
    case 'fail':
      return c === undefined ? `${part} needs another character at the end of the input: dead end.` : `${part} cannot take “${visible(c)}” at ${at}: dead end.`
    case 'back':
      return `Backs up to ${at} to try the next way through ${part}.`
    case 'match':
      return `Match found, ending at ${at}.`
  }
}
