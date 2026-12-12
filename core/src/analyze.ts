// Finds attack strings from the automaton, then proves them on the counting
// matcher. A verdict is never taken from the automaton alone: a candidate
// becomes a finding only when its measured cost grows.
//
// Exponential: a state that can loop back to itself along two different paths
// reading the same string (the pair automaton has a cycle through a diagonal
// pair and an off-diagonal pair or edge). Polynomial: two different looping
// states p and q and a string that loops on p, moves p to q, and loops on q.

import { CharSet, describe, MAX_BMP, MAX_UNICODE, showChar } from './charset.ts'
import { buildNfa, scc, TooComplex, type Edge, type Nfa } from './nfa.ts'
import type { Node, Regex, Span } from './parse.ts'
import { anchoredAtStart, compile, run, TooLarge, type Program } from './vm.ts'

export type Verdict = 'safe' | 'polynomial' | 'exponential'

export interface Sample {
  /** Pump count. */
  n: number
  length: number
  steps: number
  gaveUp: boolean
}

export interface Finding {
  kind: 'exponential' | 'polynomial'
  /** Measured degree for polynomial findings (2 = quadratic). */
  degree: number
  prefix: string
  pump: string
  suffix: string
  /** The repeats responsible, as source spans. */
  spans: Span[]
  /** The characters both paths can read, for the explanation. */
  overlap: string
  samples: Sample[]
  /** Steps per added pump at the largest size measured (exponential), or the fitted exponent. */
  growth: number
  /** True when one of the loops is the engine retrying at each start position (the pattern has no leading ^). */
  search: boolean
}

export interface Analysis {
  verdict: Verdict
  findings: Finding[]
  /** True when lookaround, backreferences or very large counted repeats made the automaton an approximation. */
  approximate: boolean
  notes: string[]
}

export const STEP_LIMIT = 3_000_000

interface Candidate {
  kind: 'exponential' | 'polynomial'
  prefix: number[]
  pump: number[]
  spans: Span[]
  overlap: CharSet
  search: boolean
}

/** Stands for the engine's retry at every start position of an unanchored pattern. */
const SEARCH_SPAN: Span = [-1, -1]

function withSearchLoop(re: Regex): Regex {
  if (anchoredAtStart(re)) return re
  const max = re.flags.unicode ? MAX_UNICODE : MAX_BMP
  const any: Node = { type: 'char', set: CharSet.of([[0, max]]), span: SEARCH_SPAN }
  const loop: Node = { type: 'repeat', min: 0, max: Infinity, greedy: false, body: any, span: SEARCH_SPAN }
  return { ...re, ast: { type: 'seq', items: [loop, re.ast], span: [0, re.source.length] } }
}

const isSearch = (s: Span) => s[0] === -1

const edgeSet = (nfa: Nfa, e: Edge) => nfa.sets[e.to]!

/** Shortest input from the start state to `target`, as code points. */
function prefixTo(nfa: Nfa, target: number): number[] | null {
  const prev = new Map<number, Edge>()
  const seen = new Set([0])
  const queue = [0]
  while (queue.length) {
    const v = queue.shift()!
    if (v === target) break
    for (const e of nfa.out[v]!) {
      if (seen.has(e.to)) continue
      seen.add(e.to)
      prev.set(e.to, e)
      queue.push(e.to)
    }
  }
  if (!seen.has(target)) return null
  const out: number[] = []
  for (let v = target; v !== 0; ) {
    const e = prev.get(v)!
    out.unshift(edgeSet(nfa, e).pick()!)
    v = e.from
  }
  return out
}

const originSpan = (n: Node | null): Span | null => (n && n.type === 'repeat' ? n.span : null)

function uniqueSpans(spans: (Span | null)[]): Span[] {
  const seen = new Set<string>()
  const out: Span[] = []
  for (const s of spans) {
    if (!s) continue
    const k = `${s[0]}:${s[1]}`
    if (!seen.has(k)) {
      seen.add(k)
      out.push(s)
    }
  }
  return out.sort((a, b) => a[0] - b[0] || b[1] - a[1])
}

function splitSpans(spans: Span[]): { spans: Span[]; search: boolean } {
  return { spans: spans.filter((s) => !isSearch(s)), search: spans.some(isSearch) }
}

const MAX_PAIRS = 120_000

/** Exponential candidates from the pair automaton. */
function exponential(nfa: Nfa): Candidate[] {
  const n = nfa.states
  const key = (p: number, q: number) => p * n + q
  const ids = new Map<number, number>()
  const nodes: [number, number][] = []
  const adj: { to: number; e1: Edge; e2: Edge; set: CharSet }[][] = []
  const add = (p: number, q: number) => {
    const k = key(p, q)
    let id = ids.get(k)
    if (id === undefined) {
      if (nodes.length >= MAX_PAIRS) throw new TooComplex('The pair automaton is too large to search.')
      id = nodes.length
      ids.set(k, id)
      nodes.push([p, q])
      adj.push([])
      queue.push(id)
    }
    return id
  }
  const queue: number[] = []
  for (let s = 1; s < n; s++) add(s, s)
  while (queue.length) {
    const id = queue.shift()!
    const [p, q] = nodes[id]!
    for (const e1 of nfa.out[p]!) {
      for (const e2 of nfa.out[q]!) {
        const set = edgeSet(nfa, e1).intersect(edgeSet(nfa, e2))
        if (set.isEmpty()) continue
        const to = add(e1.to, e2.to)
        adj[id]!.push({ to, e1, e2, set })
      }
    }
  }
  const comp = scc(nodes.length, (v) => adj[v]!.map((a) => a.to))
  const found: Candidate[] = []
  const done = new Set<number>()
  for (let d = 0; d < nodes.length; d++) {
    const [p, q] = nodes[d]!
    if (p !== q || done.has(comp[d]!)) continue
    const c = comp[d]!
    // Look for an off-diagonal edge inside this component.
    let target: { from: number; a: (typeof adj)[number][number] } | null = null
    for (let v = 0; v < nodes.length && !target; v++) {
      if (comp[v] !== c) continue
      for (const a of adj[v]!) {
        if (comp[a.to] === c && (a.e1.id !== a.e2.id || nodes[a.to]![0] !== nodes[a.to]![1])) {
          target = { from: v, a }
          break
        }
      }
    }
    if (!target) continue
    done.add(c)
    const path = (from: number, to: number) => {
      const prev = new Map<number, (typeof adj)[number][number] & { from: number }>()
      const seen = new Set([from])
      const q2 = [from]
      while (q2.length) {
        const v = q2.shift()!
        if (v === to) break
        for (const a of adj[v]!) {
          if (comp[a.to] !== c || seen.has(a.to)) continue
          seen.add(a.to)
          prev.set(a.to, { ...a, from: v })
          q2.push(a.to)
        }
      }
      const steps: (typeof adj)[number][number][] = []
      for (let v = to; v !== from; ) {
        const a = prev.get(v)
        if (!a) return null
        steps.unshift(a)
        v = a.from
      }
      return steps
    }
    const there = path(d, target.from)
    const back = path(target.a.to, d)
    if (!there || !back) continue
    const cycle = [...there, target.a, ...back]
    const prefix = prefixTo(nfa, p)
    if (!prefix) continue
    found.push({
      kind: 'exponential',
      prefix,
      pump: cycle.map((a) => a.set.pick()!),
      ...splitSpans(uniqueSpans(cycle.flatMap((a) => [originSpan(a.e1.origin), originSpan(a.e2.origin)]))),
      overlap: cycle.map((a) => a.set).reduce((x, y) => (x.size() <= y.size() ? x : y)),
    })
  }
  return found
}

/** Polynomial candidates: p loops, p reaches q, q loops, all on one string. */
function polynomial(nfa: Nfa): Candidate[] {
  const n = nfa.states
  const comp = scc(n, (v) => nfa.out[v]!.map((e) => e.to))
  const looping = new Set<number>()
  for (const e of nfa.edges) if (comp[e.from] === comp[e.to]) looping.add(comp[e.from]!)
  // Reachability between components.
  const reach = new Map<number, Set<number>>()
  const reachFrom = (s: number) => {
    const seen = new Set([s])
    const st = [s]
    while (st.length) for (const e of nfa.out[st.pop()!]!) if (!seen.has(e.to)) seen.add(e.to), st.push(e.to)
    return seen
  }
  const found: Candidate[] = []
  const tried = new Set<string>()
  let budget = 300
  for (let p = 1; p < n && budget > 0; p++) {
    if (!looping.has(comp[p]!)) continue
    const r = reach.get(p) ?? reachFrom(p)
    reach.set(p, r)
    for (const q of r) {
      if (q === p || comp[q] === comp[p] || !looping.has(comp[q]!)) continue
      const pairKey = `${comp[p]}:${comp[q]}`
      if (tried.has(pairKey)) continue
      tried.add(pairKey)
      if (budget-- <= 0) break
      // Search the triple automaton from (p, p, q) to (p, q, q).
      const k3 = (a: number, b: number, c: number) => (a * n + b) * n + c
      const start = k3(p, p, q)
      const goal = k3(p, q, q)
      const prev = new Map<number, { from: number; c: number; e: Edge[] }>()
      const seen = new Set([start])
      const queue: [number, number, number][] = [[p, p, q]]
      let hit = false
      while (queue.length && seen.size < 30_000) {
        const [a, b, c] = queue.shift()!
        const here = k3(a, b, c)
        if (here === goal && prev.size) {
          hit = true
          break
        }
        for (const ea of nfa.out[a]!) {
          for (const eb of nfa.out[b]!) {
            const s1 = edgeSet(nfa, ea).intersect(edgeSet(nfa, eb))
            if (s1.isEmpty()) continue
            for (const ec of nfa.out[c]!) {
              const s2 = s1.intersect(edgeSet(nfa, ec))
              if (s2.isEmpty()) continue
              const nk = k3(ea.to, eb.to, ec.to)
              if (nk === goal && !prev.has(goal)) {
                prev.set(goal, { from: here, c: s2.pick()!, e: [ea, eb, ec] })
                hit = true
                break
              }
              if (seen.has(nk)) continue
              seen.add(nk)
              prev.set(nk, { from: here, c: s2.pick()!, e: [ea, eb, ec] })
              queue.push([ea.to, eb.to, ec.to])
            }
            if (hit) break
          }
          if (hit) break
        }
        if (hit) break
      }
      if (!hit) continue
      const pump: number[] = []
      const used: Edge[] = []
      for (let v = goal; ; ) {
        const step = prev.get(v)!
        pump.unshift(step.c)
        used.push(...step.e)
        v = step.from
        if (v === start) break
      }
      const prefix = nfa.spans[p] && isSearch(nfa.spans[p]!) ? [] : prefixTo(nfa, p)
      if (!prefix) continue
      const loops = nfa.edges.filter((e) => (comp[e.from] === comp[p] && comp[e.to] === comp[p]) || (comp[e.from] === comp[q] && comp[e.to] === comp[q]))
      found.push({
        kind: 'polynomial',
        prefix,
        pump,
        ...splitSpans(uniqueSpans(loops.map((e) => originSpan(e.origin)))),
        overlap: (nfa.sets[p] ?? CharSet.empty).intersect(nfa.sets[q] ?? CharSet.empty),
      })
    }
  }
  return found
}

const str = (cps: number[]) => String.fromCodePoint(...cps)

/** Characters to try after the pump so the match fails late. */
function suffixes(nfa: Nfa, max: number): string[] {
  const all = nfa.sets.reduce<CharSet>((a, s) => (s ? a.union(s) : a), CharSet.empty)
  const outside = all.negate(max).pick()
  const picks = [outside === null ? null : String.fromCodePoint(outside), '!', '\n', ' ', '0', 'a', '_', '-', '@', '.', '', '\u0000']
  return [...new Set(picks.filter((x): x is string => x !== null))]
}

function measure(prog: Program, re: Regex, prefix: string, pump: string, suffix: string, counts: number[]): Sample[] {
  const out: Sample[] = []
  for (const n of counts) {
    const text = prefix + pump.repeat(n) + suffix
    const r = run(prog, re, text, { maxSteps: STEP_LIMIT })
    out.push({ n, length: text.length, steps: r.steps, gaveUp: r.gaveUp })
    if (r.gaveUp || r.steps > STEP_LIMIT / 2) break
  }
  return out
}

/** Reads the growth from measured samples. */
export function classify(samples: Sample[]): { kind: Verdict; degree: number; growth: number } {
  // A run stopped at the step limit reports the limit, not its cost, so fit the finished runs.
  const finished = samples.filter((s) => s.steps > 0 && !s.gaveUp)
  const usable = finished.length >= 3 ? finished : samples.filter((s) => s.steps > 0)
  if (usable.length < 3) return { kind: 'safe', degree: 1, growth: 1 }
  const [a, b, c] = usable.slice(-3) as [Sample, Sample, Sample]
  const perPump = (x: Sample, y: Sample) => Math.pow(y.steps / x.steps, 1 / (y.n - x.n))
  const r1 = perPump(a, b)
  const r2 = perPump(b, c)
  if (r1 > 1.25 && r2 > 1.25 && c.steps > 20_000 && b.n - a.n <= 4) return { kind: 'exponential', degree: Infinity, growth: Math.min(r1, r2) }
  const slope = Math.log(c.steps / b.steps) / Math.log(c.length / b.length)
  const degree = Math.round(slope * 10) / 10
  if (degree >= 1.7 && c.steps > 20_000) return { kind: 'polynomial', degree: Math.round(slope), growth: slope }
  return { kind: 'safe', degree: Math.max(1, Math.round(slope)), growth: slope }
}

export function analyze(re: Regex): Analysis {
  const notes: string[] = []
  let approximate = re.approximate
  let prog: Program
  try {
    prog = compile(re)
  } catch (e) {
    if (e instanceof TooLarge) return { verdict: 'safe', findings: [], approximate: true, notes: [e.message] }
    throw e
  }
  let nfa: Nfa
  let candidates: Candidate[] = []
  try {
    nfa = buildNfa(withSearchLoop(re))
    candidates = exponential(nfa)
    if (!candidates.length) candidates = polynomial(nfa)
  } catch (e) {
    if (!(e instanceof TooComplex)) throw e
    notes.push(e.message)
    approximate = true
    return { verdict: 'safe', findings: [], approximate, notes }
  }
  if (approximate) notes.push('Lookaround, backreferences or Unicode properties are modelled approximately; the measured curves are exact for the strings tried.')

  const findings: Finding[] = []
  const max = re.flags.unicode ? MAX_UNICODE : MAX_BMP
  for (const cand of candidates.slice(0, 6)) {
    const prefix = str(cand.prefix)
    const pump = str(cand.pump)
    let best: { suffix: string; steps: number } | null = null
    const probe = cand.kind === 'exponential' ? Math.max(4, Math.ceil(10 / pump.length)) : Math.max(24, Math.ceil(120 / pump.length))
    for (const suffix of suffixes(nfa, max)) {
      // A slow match costs as much as a slow failure, so matches are kept too.
      const r = run(prog, re, prefix + pump.repeat(probe) + suffix, { maxSteps: STEP_LIMIT })
      if (!best || r.steps > best.steps) best = { suffix, steps: r.steps }
    }
    if (!best) continue
    const counts =
      cand.kind === 'exponential'
        ? Array.from({ length: 30 }, (_, i) => i + 1).filter((k) => k * pump.length <= 60)
        : [16, 32, 64, 128, 256, 512, 1024].map((k) => Math.max(1, Math.round(k / pump.length)))
    const samples = measure(prog, re, prefix, pump, best.suffix, counts)
    const c = classify(samples)
    if (c.kind === 'safe') continue
    findings.push({
      kind: c.kind,
      degree: c.kind === 'exponential' ? Infinity : c.degree,
      prefix,
      pump,
      suffix: best.suffix,
      spans: cand.spans,
      overlap: describe(cand.overlap),
      samples,
      growth: c.growth,
      search: cand.search,
    })
  }
  const rank = (f: Finding) => (f.kind === 'exponential' ? 1e9 : f.degree)
  findings.sort((a, b) => rank(b) - rank(a))
  const verdict: Verdict = findings[0]?.kind ?? 'safe'
  return { verdict, findings, approximate, notes }
}

/** The attack string at a given pump count, for display and for the user to try. */
export function attack(f: Finding, n: number): string {
  return f.prefix + f.pump.repeat(n) + f.suffix
}

export function showString(s: string): string {
  return [...s].map((c) => (/[\x21-\x7e]/.test(c) ? c : showChar(c.codePointAt(0)!))).join('')
}
