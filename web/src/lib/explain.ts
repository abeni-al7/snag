// The Explain prompt. It carries the pattern, the verdict, the attack and the
// marked parts. The user's test inputs are never sent.

import type { View } from './view.ts'

export function buildPrompt(v: View): string {
  const f = v.findings[0]
  const marks = f ? f.spans.map(([a, b], i) => `P${i + 1}: ${v.source.slice(a, b)}`) : []
  const lines = [
    'You are helping a developer understand why a regular expression is or is not vulnerable to catastrophic backtracking (ReDoS) in JavaScript.',
    `Pattern: /${v.source}/${v.flags}`,
    `Measured verdict: ${v.verdict}${f?.kind === 'polynomial' ? ` (degree ${f.degree})` : ''}.`,
  ]
  if (f) {
    lines.push(
      `Attack: ${JSON.stringify(f.prefix)} + ${JSON.stringify(f.pump)} repeated + ${JSON.stringify(f.suffix)}.`,
      `Both marked parts can match: ${f.overlap}.${f.search ? ' The engine also retries the pattern from every start position because it has no leading ^.' : ''}`,
      `Marked parts: ${marks.join('; ') || 'none'}.`,
    )
  }
  if (v.rewrite) lines.push(`Suggested rewrite: /${v.rewrite.source}/${v.flags} (${v.rewrite.equivalence.result}).`)
  lines.push(
    '',
    'In plain English, under 180 words:',
    '1. Why the engine does this much work on the attack, citing marked parts as [P1], [P2].',
    '2. What the rewrite changes, if there is one, and what to check in code that uses capture groups.',
    'Cite only marked parts that exist. Do not invent timings. No headings, no bold.',
  )
  return lines.join('\n')
}

/** Marked parts the answer cites, split into ones that exist and ones that do not. */
export function citations(text: string, count: number): { known: number[]; unknown: number[] } {
  const seen = new Set<number>()
  for (const m of text.matchAll(/\bP(\d{1,3})\b/g)) seen.add(Number(m[1]))
  const all = [...seen].sort((a, b) => a - b)
  return { known: all.filter((n) => n >= 1 && n <= count), unknown: all.filter((n) => n < 1 || n > count) }
}
