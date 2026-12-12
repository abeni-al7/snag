// What the worker sends back: plain data the page can render without core's
// classes. Built inside the worker so heavy objects never cross threads.

import {
  anchoredAtStart, attack, check, codePoints, compile, equivalenceText, lengthFor, parse, report, run, STEPS_PER_SECOND,
  type Equivalence, type Finding, type Node, type Regex, type TraceEvent, type Verdict,
} from '@snag/core'

export interface FindingView {
  kind: 'exponential' | 'polynomial'
  degree: number | null
  prefix: string
  pump: string
  suffix: string
  spans: [number, number][]
  overlap: string
  search: boolean
  samples: { n: number; length: number; steps: number; gaveUp: boolean }[]
  /** Input length that costs about one second, or null when it cannot be estimated. */
  secondAt: number | null
}

export interface TraceView {
  /** The input the trace ran on, one entry per character the engine reads. */
  chars: string[]
  events: TraceEvent[]
  steps: number
  matched: boolean
  /** True when the trace stopped recording before the run ended. */
  cut: boolean
}

export interface RewriteView {
  source: string
  why: string
  capturesChanged: boolean
  equivalence: Equivalence
  equivalenceText: string
}

export interface View {
  source: string
  flags: string
  verdict: Verdict
  approximate: boolean
  anchored: boolean
  notes: string[]
  findings: FindingView[]
  rewrite: RewriteView | null
  trace: TraceView | null
  rewriteTrace: TraceView | null
  ms: number
}

export interface TryView {
  input: string
  matched: boolean
  match: [number, number] | null
  steps: number
  gaveUp: boolean
}

export interface CheckView {
  source: string
  verdict: Verdict
  degree: number | null
  equivalence: Equivalence
  equivalenceText: string
}

const TRACE_MOVES = 520
const TRACE_EVENTS = 1200

function findingView(f: Finding): FindingView {
  return {
    kind: f.kind,
    degree: f.kind === 'exponential' ? null : f.degree,
    prefix: f.prefix,
    pump: f.pump,
    suffix: f.suffix,
    spans: f.spans.map(([a, b]) => [a, b]),
    overlap: f.overlap,
    search: f.search,
    samples: f.samples.map((s) => ({ n: s.n, length: s.length, steps: s.steps, gaveUp: s.gaveUp })),
    secondAt: lengthFor(f, STEPS_PER_SECOND),
  }
}

function chars(text: string, re: Regex): string[] {
  return codePoints(text, re.flags.unicode).map((c) => String.fromCodePoint(c))
}

export function traceOf(re: Regex, text: string): TraceView {
  const events: TraceEvent[] = []
  const r = run(compile(re), re, text, { trace: events, traceLimit: TRACE_EVENTS, maxSteps: 200_000 })
  return { chars: chars(text, re), events, steps: r.steps, matched: r.matched, cut: events.length >= TRACE_EVENTS || r.gaveUp }
}

/** The longest attack that still fits a readable trace. */
function traceInput(re: Regex, f: Finding): string {
  const prog = compile(re)
  const moves = (text: string) => {
    const events: TraceEvent[] = []
    run(prog, re, text, { trace: events, traceLimit: TRACE_MOVES + 1, maxSteps: 100_000 })
    return events.length
  }
  let best = attack(f, 1)
  for (let n = 2; n <= 16; n++) {
    const text = attack(f, n)
    if ([...text].length > 14 || moves(text) > TRACE_MOVES) break
    best = text
  }
  return best
}

/** A typical input for a safe pattern: one the pattern matches, built by walking it. */
function safeInput(re: Regex): string {
  const out: string[] = []
  const walk = (n: Node): void => {
    switch (n.type) {
      case 'char': {
        const c = n.set.pick()
        if (c !== null) out.push(String.fromCodePoint(c))
        return
      }
      case 'seq':
        return n.items.forEach(walk)
      case 'alt':
        return walk(n.options[0]!)
      case 'group':
        return walk(n.body)
      case 'repeat': {
        const times = Math.min(Math.max(n.min, n.max === Infinity ? 3 : Math.min(n.max, 3)), 12)
        for (let i = 0; i < times; i++) walk(n.body)
        return
      }
      default:
        return
    }
  }
  walk(re.ast)
  const text = out.join('').slice(0, 24)
  if (text && run(compile(re), re, text, { maxSteps: 50_000 }).matched) return text
  return 'abc123'
}

export function analyzeView(source: string, flags: string): View {
  const t = performance.now()
  const r = report(source, flags)
  const top = r.analysis.findings[0]
  const input = top ? traceInput(r.regex, top) : safeInput(r.regex)
  let rewriteTrace: TraceView | null = null
  if (r.rewrite) rewriteTrace = traceOf(parse(r.rewrite.source, flags), input)
  return {
    source,
    flags,
    verdict: r.analysis.verdict,
    approximate: r.analysis.approximate,
    anchored: anchoredAtStart(r.regex),
    notes: r.analysis.notes,
    findings: r.analysis.findings.map(findingView),
    rewrite: r.rewrite
      ? { source: r.rewrite.source, why: r.rewrite.why, capturesChanged: r.rewrite.capturesChanged, equivalence: r.rewrite.equivalence, equivalenceText: equivalenceText(r.rewrite.equivalence) }
      : null,
    trace: traceOf(r.regex, input),
    rewriteTrace,
    ms: Math.round(performance.now() - t),
  }
}

export function tryInputs(source: string, flags: string, inputs: string[]): TryView[] {
  const re = parse(source, flags)
  const prog = compile(re)
  return inputs.map((input) => {
    const r = run(prog, re, input, { maxSteps: 5_000_000 })
    return { input, matched: r.matched, match: r.match, steps: r.steps, gaveUp: r.gaveUp }
  })
}

export function checkView(source: string, flags: string, rewrite: string): CheckView {
  const original = parse(source, flags)
  const c = check(original, rewrite)
  const f = c.analysis.findings[0]
  return { source: rewrite, verdict: c.analysis.verdict, degree: f && f.kind === 'polynomial' ? f.degree : null, equivalence: c.equivalence, equivalenceText: equivalenceText(c.equivalence) }
}
