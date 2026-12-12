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

const PAD = 10
const HEAD = 34
const GAP = 8

/**
 * The search maze: the input across the top in cells, one row per move. The
 * route crosses a cell to the right each time the engine takes a character,
 * stops against a wall at a dead end, and doubles back to the left each time
 * the engine backs up to try another way.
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

  // Cells take the panel's width, so short inputs fill it instead of sitting in a strip.
  const box = useRef<HTMLDivElement>(null)
  const [boxWidth, setBoxWidth] = useState(640)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setBoxWidth(Math.round(e!.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const { width, height, path, done, walls, x, y, cell } = useMemo(() => layout(t, boxWidth), [t, boxWidth])

  // Keep the head in view while scrubbing or playing.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const hy = y(index + 1)
    if (hy < el.scrollTop + HEAD || hy > el.scrollTop + el.clientHeight - 24) {
      el.scrollTop = Math.max(0, hy - el.clientHeight / 2)
    }
  }, [index, y])
  const head = ev ? { cx: x(posAfter(ev)), cy: y(index + 1) } : null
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
      </p>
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
      <div ref={box} className={`maze-scroll${which === 'rewrite' ? ' is-rewrite' : ''}`}>
        <svg className="maze" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Route of ${t.events.length} moves over ${t.chars.length} characters`}>
          {t.chars.map((c, i) => (
            <g key={i}>
              <rect className="maze-cell" x={x(i)} y={0} width={cell} height={HEAD - 4} />
              <text className="maze-char" x={x(i) + cell / 2} y={HEAD / 2 + 3} textAnchor="middle">
                {visible(c)}
              </text>
              <line className="maze-lane" x1={x(i)} x2={x(i)} y1={HEAD} y2={height} />
            </g>
          ))}
          <line className="maze-lane is-end" x1={x(t.chars.length)} x2={x(t.chars.length)} y1={0} y2={height} />
          <path className="maze-route is-ahead" d={path} />
          <path className="maze-route is-done" d={doneUpTo} />
          {walls.map((w) => {
            const rows = w.rows.filter((r) => r <= index)
            if (!rows.length) return null
            return <line key={w.x} className="maze-wall" x1={w.x + 3} x2={w.x + 3} y1={y(rows[0]!) - 2} y2={y(rows.at(-1)! + 1) + 2} />
          })}
          {head && <circle className="maze-head" cx={head.cx} cy={head.cy} r={5} />}
        </svg>
      </div>
      <p className="maze-legend">
        One row per move, top to bottom. The route crosses each character the engine takes, stops at a wall at a dead end, and doubles back left when the engine backs up.
        {t.cut && ' The drawing stops at the first 1,200 moves.'}
      </p>
    </section>
  )
}

/** Where the engine stands after an event. */
function posAfter(e: TraceEvent): number {
  return e.kind === 'try' ? e.pos + 1 : e.pos
}

function layout(t: TraceView, boxWidth: number) {
  const cell = Math.max(22, Math.min(64, Math.floor((boxWidth - PAD * 2) / Math.max(1, t.chars.length))))
  const row = Math.max(1.4, Math.min(9, 240 / Math.max(1, t.events.length)))
  const x = (pos: number) => PAD + pos * cell
  const y = (i: number) => HEAD + GAP + i * row
  const width = PAD * 2 + t.chars.length * cell
  const height = Math.ceil(y(t.events.length) + GAP)
  const done: string[] = []
  // One wall per place the engine ran into, spanning the rows where it did.
  const wallAt = new Map<number, number[]>()
  let pos = 0
  // One path segment per move, so the drawn route can stop at any move.
  for (let i = 0; i < t.events.length; i++) {
    const e = t.events[i]!
    let seg = i === 0 ? `M${x(pos)},${y(0)}` : ''
    if (e.kind === 'back') {
      seg += `H${x(e.pos)}`
      pos = e.pos
    } else if (e.kind === 'try') {
      seg += `H${x(e.pos + 1)}`
      pos = e.pos + 1
    }
    seg += `V${y(i + 1)}`
    if (e.kind === 'fail') wallAt.set(pos, [...(wallAt.get(pos) ?? []), i])
    done.push(seg)
  }
  const walls = [...wallAt].map(([p, rows]) => ({ x: x(p), rows }))
  return { width, height, path: done.join(' '), done, walls, x, y, cell }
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
