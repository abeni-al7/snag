import { useEffect, useRef, useState } from 'react'
import { asTime, num, visible } from '../lib/format.ts'
import type { FindingView } from '../lib/view.ts'

const H = 220
const PAD = { l: 52, r: 16, t: 18, b: 34 }

function ticks(max: number, count = 4): number[] {
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const out: number[] = []
  for (let v = 0; ; v += step) {
    out.push(v)
    if (v >= max) break
  }
  return out
}

const short = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : `${n}`)

/** Steps against input length, as measured on the counting matcher. */
export function Curve({ f }: { f: FindingView }) {
  // The chart is drawn at its real width so its text stays at its set size.
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e!.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const s = f.samples
  const maxX = Math.max(...s.map((p) => p.length))
  const maxY = Math.max(...s.map((p) => p.steps))
  const xt = ticks(maxX)
  const yt = ticks(maxY)
  const sx = (v: number) => PAD.l + (v / (xt.at(-1) || 1)) * (W - PAD.l - PAD.r)
  const sy = (v: number) => H - PAD.b - (v / (yt.at(-1) || 1)) * (H - PAD.t - PAD.b)
  const d = s.map((p, i) => `${i ? 'L' : 'M'}${sx(p.length).toFixed(1)},${sy(p.steps).toFixed(1)}`).join(' ')
  const word = f.kind === 'exponential' ? 'exponential' : f.degree === 2 ? 'quadratic' : f.degree === 3 ? 'cubic' : `degree ${f.degree}`
  return (
    <section className="panel curve-panel" aria-labelledby="curve-title">
      <header className="panel-head">
        <h2 id="curve-title">Measured cost</h2>
        <span className="panel-note">Steps counted, not timed</span>
      </header>
      <div ref={box} className="curve-box">
      <svg className="curve" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Steps grow ${word}ally with input length, from ${num(s[0]!.steps)} at ${s[0]!.length} characters to ${num(s.at(-1)!.steps)} at ${s.at(-1)!.length}. The table below lists every measurement.`}>
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} />
            <text className="tick" x={PAD.l - 8} y={sy(v) + 4} textAnchor="end">
              {short(v)}
            </text>
          </g>
        ))}
        {xt.map((v) => (
          <text key={`x${v}`} className="tick" x={sx(v)} y={H - PAD.b + 18} textAnchor="middle">
            {v}
          </text>
        ))}
        <text className="axis" x={W - PAD.r} y={H - 4} textAnchor="end">
          input length, characters
        </text>
        <text className="axis" x={PAD.l + 6} y={PAD.t + 4}>
          steps
        </text>
        <path className="curve-line" d={d} />
        {s.map((p) => (
          <circle key={p.n} className={`curve-dot${p.gaveUp ? ' is-limit' : ''}`} cx={sx(p.length)} cy={sy(p.steps)} r={3.5} />
        ))}
      </svg>
      </div>
      <div className="table-scroll">
      <table className="specimen">
        <caption className="sr-only">Each measured run: the attack at that length, its length and the steps it took</caption>
        <thead>
          <tr>
            <th scope="col">Attack at this length</th>
            <th scope="col" className="num">
              Chars
            </th>
            <th scope="col" className="num">
              Steps
            </th>
            <th scope="col" className="num wide-col">
              At 10⁸/s
            </th>
          </tr>
        </thead>
        <tbody>
          {s.map((p) => {
            const text = f.prefix + f.pump.repeat(p.n) + f.suffix
            const shown = [...text].slice(0, 34).map(visible).join('')
            return (
              <tr key={p.n}>
                <td>
                  <code className="specimen-text">
                    {shown}
                    {text.length > 34 && <span className="more">…+{text.length - 34}</span>}
                  </code>
                </td>
                <td className="num">{p.length}</td>
                <td className="num">
                  {num(p.steps)}
                  {p.gaveUp && <span className="limit"> limit</span>}
                </td>
                <td className="num wide-col">{asTime(p.steps)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>
    </section>
  )
}
