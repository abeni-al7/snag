// One call that the page, the CLI and the share document all use: parse,
// analyse, suggest a rewrite, and describe the result in words.

import { analyze, attack, showString, type Analysis, type Finding, type Verdict } from './analyze.ts'
import type { Equivalence } from './equiv.ts'
import { parse, type Regex } from './parse.ts'
import { suggest, type Rewrite } from './rewrite.ts'

export interface Report {
  regex: Regex
  analysis: Analysis
  rewrite: Rewrite | null
}

export function report(source: string, flags = ''): Report {
  const regex = parse(source, flags)
  const analysis = analyze(regex)
  const rewrite = analysis.verdict === 'safe' ? null : suggest(regex)
  return { regex, analysis, rewrite }
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  safe: 'Safe: no input makes this pattern backtrack more than a constant amount per character.',
  polynomial: 'Polynomial: the work grows as a power of the input length. Long inputs stall the thread.',
  exponential: 'Exponential: every extra character multiplies the work. A few dozen characters stall the thread for minutes.',
}

export function degreeName(f: Finding): string {
  if (f.kind === 'exponential') return 'exponential'
  return f.degree === 2 ? 'quadratic' : f.degree === 3 ? 'cubic' : `degree ${f.degree}`
}

/** How many characters of the attack it takes to reach a step count. */
export function lengthFor(f: Finding, steps: number): number | null {
  const s = f.samples.filter((x) => !x.gaveUp)
  if (s.length < 2) return null
  const a = s[s.length - 2]!
  const b = s[s.length - 1]!
  if (f.kind === 'exponential') {
    const perChar = Math.pow(b.steps / a.steps, 1 / (b.length - a.length))
    return Math.ceil(b.length + Math.log(steps / b.steps) / Math.log(perChar))
  }
  const k = Math.log(b.steps / a.steps) / Math.log(b.length / a.length)
  return Math.ceil(b.length * Math.pow(steps / b.steps, 1 / k))
}

/** A rough wall-clock figure: engines run on the order of 10^8 simple steps a second. */
export const STEPS_PER_SECOND = 1e8

export function equivalenceText(e: Equivalence): string {
  switch (e.result) {
    case 'proven':
      return 'Proven to match exactly the same strings.'
    case 'tested':
      return `Gave the same match on all ${e.strings.toLocaleString('en-US')} generated strings. Not a proof: the pattern uses lookaround, backreferences or is not anchored at both ends.`
    case 'differs':
      return `Differs on ${JSON.stringify(e.input)}: the original ${e.original === null ? 'does not match' : `matches ${JSON.stringify(e.original)}`}, the rewrite ${e.rewrite === null ? 'does not match' : `matches ${JSON.stringify(e.rewrite)}`}.`
    case 'unknown':
      return e.reason
  }
}

export function textReport(r: Report, name = ''): string {
  const lines: string[] = []
  const head = name ? `${name}: ` : ''
  lines.push(`${head}/${r.regex.source}/${r.regex.flagText}`)
  lines.push(`  ${VERDICT_TEXT[r.analysis.verdict]}`)
  const f = r.analysis.findings[0]
  if (f) {
    const cause = f.spans.map(([a, b]) => r.regex.source.slice(a, b)).join(' and ')
    lines.push(`  Cause: ${cause || 'the pattern'}${f.search ? ', retried from every start position' : ''}; both can match ${f.overlap}.`)
    const parts = [f.prefix && `${JSON.stringify(showString(f.prefix))}, then `, `${JSON.stringify(showString(f.pump))} repeated`, f.suffix && `, then ${JSON.stringify(showString(f.suffix))}`]
    lines.push(`  Attack: ${parts.join('')}.`)
    const last = f.samples.filter((s) => !s.gaveUp).at(-1)
    if (last) lines.push(`  Measured: ${last.steps.toLocaleString('en-US')} steps at ${last.length} characters (${degreeName(f)}).`)
    const second = lengthFor(f, STEPS_PER_SECOND)
    if (second) {
      const n = Math.max(1, Math.round((second - f.prefix.length - f.suffix.length) / f.pump.length))
      const sample = attack(f, n)
      lines.push(`  About one second of CPU at ${second.toLocaleString('en-US')} characters${sample.length <= 80 ? `: ${JSON.stringify(showString(sample))}` : ''}.`)
    }
  }
  if (r.rewrite) {
    lines.push(`  Rewrite: /${r.rewrite.source}/${r.regex.flagText}`)
    lines.push(`    ${equivalenceText(r.rewrite.equivalence)}${r.rewrite.capturesChanged ? ' Capture groups change; check code that reads them.' : ''}`)
  }
  for (const n of r.analysis.notes) lines.push(`  Note: ${n}`)
  return lines.join('\n')
}
