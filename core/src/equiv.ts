// Checks that a rewrite matches what the original matched. When both patterns
// are anchored at both ends and use no other assertions, the check is a proof:
// a search over the product of their subset automata either finds a string
// that one accepts and the other does not, or shows there is none. Otherwise
// it compares the two on generated strings, and says so.

import { CharSet, MAX_BMP, MAX_UNICODE, type Range } from './charset.ts'
import { buildNfa, TooComplex, type Nfa } from './nfa.ts'
import { walk, type Node, type Regex } from './parse.ts'
import { anchoredAtStart, compile, run, type Program } from './vm.ts'

export type Equivalence =
  | { result: 'proven' }
  | { result: 'tested'; strings: number }
  | { result: 'differs'; input: string; original: string | null; rewrite: string | null }
  | { result: 'unknown'; reason: string }

function anchoredAtEnd(n: Node): boolean {
  if (n.type === 'assert') return n.kind === 'end'
  if (n.type === 'seq') return n.items.length > 0 && anchoredAtEnd(n.items[n.items.length - 1]!)
  if (n.type === 'group') return anchoredAtEnd(n.body)
  if (n.type === 'alt') return n.options.every(anchoredAtEnd)
  return false
}

/** True when the pattern is ^body$ and nothing else asserts anything. */
function wholeString(re: Regex): boolean {
  if (re.flags.multiline || re.approximate) return false
  if (!anchoredAtStart(re) || !anchoredAtEnd(re.ast)) return false
  for (const n of walk(re.ast)) {
    if (n.type === 'look' || n.type === 'backref') return false
    if (n.type === 'assert' && (n.kind === 'word' || n.kind === 'notword')) return false
  }
  // ^ and $ must only appear at the ends; the automaton ignores them.
  const asserts = [...walk(re.ast)].filter((n) => n.type === 'assert')
  return asserts.every((a) => a.span[0] === 0 || a.span[1] === re.source.length || isEdge(re, a))
}

function isEdge(re: Regex, a: Node): boolean {
  // An anchor at the start or end of a top-level alternative, as in ^a$|^b$.
  if (re.ast.type !== 'alt') return false
  return re.ast.options.some((o) => o.span[0] === a.span[0] || o.span[1] === a.span[1])
}

/** Splits the alphabet into classes no transition can tell apart. */
function atoms(sets: CharSet[], max: number): CharSet[] {
  const cuts = new Set<number>([0, max + 1])
  for (const s of sets) for (const [a, b] of s.ranges) cuts.add(a), cuts.add(b + 1)
  const points = [...cuts].sort((x, y) => x - y)
  const out: CharSet[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const r: Range = [points[i]!, points[i + 1]! - 1]
    out.push(CharSet.of([r]))
  }
  return out
}

const MAX_SUBSET_PAIRS = 40_000

function step(nfa: Nfa, from: number[], c: number): number[] {
  const next = new Set<number>()
  for (const s of from) for (const e of nfa.out[s]!) if (nfa.sets[e.to]!.has(c)) next.add(e.to)
  return [...next].sort((x, y) => x - y)
}

const accepts = (nfa: Nfa, set: number[]) => set.some((s) => nfa.accepting.has(s))

function prove(a: Regex, b: Regex): Equivalence {
  let na: Nfa
  let nb: Nfa
  try {
    na = buildNfa(a)
    nb = buildNfa(b)
  } catch (e) {
    if (e instanceof TooComplex) return { result: 'unknown', reason: e.message }
    throw e
  }
  const max = a.flags.unicode || b.flags.unicode ? MAX_UNICODE : MAX_BMP
  const sets = [...na.sets, ...nb.sets].filter((s): s is CharSet => s !== null)
  const letters = atoms(sets, max).map((s) => s.pick()!)
  const key = (x: number[], y: number[]) => `${x.join(',')}|${y.join(',')}`
  const start: [number[], number[]] = [[0], [0]]
  const seen = new Map<string, { from: string | null; c: number }>([[key(...start), { from: null, c: -1 }]])
  const queue: [number[], number[]][] = [start]
  while (queue.length) {
    const [x, y] = queue.shift()!
    const k = key(x, y)
    if (accepts(na, x) !== accepts(nb, y)) {
      const cps: number[] = []
      for (let at: string | null = k; at; ) {
        const s: { from: string | null; c: number } = seen.get(at)!
        if (s.c >= 0) cps.unshift(s.c)
        at = s.from
      }
      const input = String.fromCodePoint(...cps)
      return { result: 'differs', input, original: accepts(na, x) ? input : null, rewrite: accepts(nb, y) ? input : null }
    }
    for (const c of letters) {
      const nx = step(na, x, c)
      const ny = step(nb, y, c)
      if (!nx.length && !ny.length) continue
      const nk = key(nx, ny)
      if (seen.has(nk)) continue
      if (seen.size >= MAX_SUBSET_PAIRS) return { result: 'unknown', reason: 'The two patterns have too many combined states to compare exactly.' }
      seen.set(nk, { from: k, c })
      queue.push([nx, ny])
    }
  }
  return { result: 'proven' }
}

/** A small deterministic generator so test runs repeat exactly. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function sample(a: Regex, b: Regex, count: number): string[] {
  const letters = new Set<string>(['', ' ', '\n', 'a', 'Z', '0', '_', '-', '.', '@', '!'])
  for (const re of [a, b]) {
    for (const n of walk(re.ast)) {
      if (n.type !== 'char') continue
      const p = n.set.pick()
      if (p !== null) letters.add(String.fromCodePoint(p))
      const outside = n.set.negate(MAX_BMP).pick()
      if (outside !== null) letters.add(String.fromCodePoint(outside))
    }
  }
  const alphabet = [...letters].filter(Boolean)
  const rand = rng(0x5eed)
  const out = new Set<string>([''])
  // Every string up to length 3 over a short alphabet, then random ones up to 14.
  const short = alphabet.slice(0, 9)
  const grow = (s: string, d: number) => {
    out.add(s)
    if (d) for (const c of short) grow(s + c, d - 1)
  }
  grow('', 3)
  while (out.size < count) {
    const len = 1 + Math.floor(rand() * 14)
    let s = ''
    for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)]!
    out.add(s)
  }
  return [...out]
}

function show(r: ReturnType<typeof run>, text: string): string | null {
  return r.match ? text.slice(r.match[0], r.match[1]) : null
}

function test(a: Regex, b: Regex, count: number): Equivalence {
  const pa: Program = compile(a)
  const pb: Program = compile(b)
  let compared = 0
  for (const text of sample(a, b, count)) {
    const ra = run(pa, a, text, { maxSteps: 200_000 })
    const rb = run(pb, b, text, { maxSteps: 200_000 })
    if (ra.gaveUp || rb.gaveUp) continue
    compared++
    const same = ra.matched === rb.matched && (!ra.match || (ra.match[0] === rb.match![0] && ra.match[1] === rb.match![1]))
    if (!same) return { result: 'differs', input: text, original: show(ra, text), rewrite: show(rb, text) }
  }
  return { result: 'tested', strings: compared }
}

export function equivalent(original: Regex, rewrite: Regex): Equivalence {
  if (original.flagText.replace(/[dgy]/g, '') !== rewrite.flagText.replace(/[dgy]/g, '')) {
    return { result: 'unknown', reason: 'The rewrite changes the flags; compare them by hand.' }
  }
  if (wholeString(original) && wholeString(rewrite)) {
    const proof = prove(original, rewrite)
    if (proof.result !== 'unknown') return proof
  }
  return test(original, rewrite, 4000)
}
