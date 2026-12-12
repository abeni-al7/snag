import type { Verdict } from '@snag/core'
import type { FindingView } from './view.ts'

export const VERDICT: Record<Verdict, { word: string; ink: string }> = {
  exponential: { word: 'Exponential', ink: 'exp' },
  polynomial: { word: 'Polynomial', ink: 'poly' },
  safe: { word: 'Safe', ink: 'safe' },
}

export function verdictWord(v: Verdict, f: FindingView | undefined): string {
  if (v !== 'polynomial' || !f?.degree) return VERDICT[v].word
  return f.degree === 2 ? 'Quadratic' : f.degree === 3 ? 'Cubic' : `Polynomial, degree ${f.degree}`
}

export function verdictLine(v: Verdict, f: FindingView | undefined): string {
  if (v === 'safe') return 'No input makes this pattern do more than a little work per character.'
  if (v === 'exponential') return 'Each extra character of the attack multiplies the work. A few dozen characters stall the thread.'
  const d = f?.degree ?? 2
  return `The work grows with the ${d === 2 ? 'square' : d === 3 ? 'cube' : `power ${d}`} of the input length. A few thousand characters stall the thread.`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export const num = (n: number) => n.toLocaleString('en-US')

/** Steps as an approximate time at 10^8 steps a second. */
export function asTime(steps: number): string {
  const s = steps / 1e8
  if (s < 0.001) return 'under a millisecond'
  if (s < 1) return `${Math.round(s * 1000)} ms`
  if (s < 120) return `${s.toFixed(s < 10 ? 1 : 0)} s`
  if (s < 7200) return `${Math.round(s / 60)} minutes`
  if (s < 172800) return `${Math.round(s / 3600)} hours`
  if (s < 3.15e7 * 2) return `${Math.round(s / 86400)} days`
  return `${(s / 3.15e7).toExponential(1).replace('e+', ' × 10^')} years`
}

/** Characters shown visibly: a space as an open box, control characters by name. */
export function visible(c: string): string {
  if (c === ' ') return '␣'
  if (c === '\n') return '↵'
  if (c === '\t') return '⇥'
  const cp = c.codePointAt(0)!
  if (cp < 0x20 || cp === 0x7f) return `\\x${cp.toString(16).padStart(2, '0')}`
  return c
}

export function expiry(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}
