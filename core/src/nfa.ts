// A position (Glushkov) automaton that keeps parallel edges. Each character
// node becomes a state; reading a character moves along an edge into the
// state of the node that consumed it. Two loops that can both repeat the same
// characters, as in (a+)+, give two edges between the same states. That
// multiplicity is the ambiguity a backtracking engine pays for, so it is kept
// instead of being merged away as a plain automaton would.

import type { CharSet } from './charset.ts'
import type { Node, Regex, Span } from './parse.ts'

export interface Edge {
  id: number
  from: number
  to: number
  /** The repeat or sequence node that created this edge; null for edges out of the start state. */
  origin: Node | null
}

export interface Nfa {
  /** State 0 is the start; states 1..n are character positions. */
  states: number
  sets: (CharSet | null)[]
  spans: (Span | null)[]
  edges: Edge[]
  out: Edge[][]
  accepting: Set<number>
}

export const MAX_STATES = 1500

export class TooComplex extends Error {
  override name = 'TooComplex'
}

interface Part {
  nullable: boolean
  first: number[]
  last: number[]
}

export function buildNfa(re: Regex): Nfa {
  const sets: (CharSet | null)[] = [null]
  const spans: (Span | null)[] = [null]
  const pairs: { from: number; to: number; origin: Node | null }[] = []

  const link = (from: number[], to: number[], origin: Node) => {
    for (const a of from) for (const b of to) pairs.push({ from: a, to: b, origin })
  }

  const build = (n: Node): Part => {
    switch (n.type) {
      case 'char': {
        if (sets.length > MAX_STATES) throw new TooComplex('The pattern has too many character positions to analyse.')
        sets.push(n.set)
        spans.push(n.span)
        const s = sets.length - 1
        return { nullable: false, first: [s], last: [s] }
      }
      case 'seq':
        return concat(n.items.map(build), n)
      case 'alt': {
        const parts = n.options.map(build)
        return { nullable: parts.some((p) => p.nullable), first: parts.flatMap((p) => p.first), last: parts.flatMap((p) => p.last) }
      }
      case 'group':
        return build(n.body)
      case 'assert':
      case 'look':
      case 'backref':
        return { nullable: true, first: [], last: [] }
      case 'repeat': {
        const copies: Part[] = []
        const fixed = Math.min(n.min, 100)
        for (let k = 0; k < fixed; k++) copies.push(build(n.body))
        if (n.max === Infinity) {
          const loop = build(n.body)
          link(loop.last, loop.first, n)
          copies.push({ nullable: true, first: loop.first, last: loop.last })
        } else {
          const extra = Math.min(n.max, 100) - fixed
          // Optional copies nest: x{0,3} = (x(x(x)?)?)?
          const opts: Part[] = []
          for (let k = 0; k < extra; k++) opts.push(build(n.body))
          let tail: Part | null = null
          for (let k = opts.length - 1; k >= 0; k--) {
            const body = opts[k]!
            if (tail) {
              link(body.last, tail.first, n)
              tail = { nullable: true, first: body.first, last: [...tail.last, ...body.last] }
              if (body.nullable) tail.first = [...body.first, ...tail.first]
            } else tail = { nullable: true, first: body.first, last: body.last }
          }
          if (tail) copies.push(tail)
        }
        return concat(copies, n)
      }
    }
  }

  const concat = (parts: Part[], origin: Node): Part => {
    let acc: Part = { nullable: true, first: [], last: [] }
    for (const p of parts) {
      link(acc.last, p.first, origin)
      acc = {
        nullable: acc.nullable && p.nullable,
        first: acc.nullable ? [...acc.first, ...p.first] : acc.first,
        last: p.nullable ? [...acc.last, ...p.last] : p.last,
      }
    }
    return acc
  }

  const root = build(re.ast)
  const edges: Edge[] = []
  for (const f of root.first) edges.push({ id: edges.length, from: 0, to: f, origin: null })
  for (const p of pairs) edges.push({ id: edges.length, ...p })
  const out: Edge[][] = sets.map(() => [])
  for (const e of edges) out[e.from]!.push(e)
  const accepting = new Set(root.last)
  if (root.nullable) accepting.add(0)
  return { states: sets.length, sets, spans, edges, out, accepting }
}

/** Strongly connected components (iterative Tarjan). Returns the component index of each node. */
export function scc(count: number, next: (v: number) => Iterable<number>): number[] {
  const index = new Array<number>(count).fill(-1)
  const low = new Array<number>(count).fill(0)
  const comp = new Array<number>(count).fill(-1)
  const onStack = new Array<boolean>(count).fill(false)
  const stack: number[] = []
  let counter = 0
  let comps = 0
  for (let root = 0; root < count; root++) {
    if (index[root] !== -1) continue
    const work: { v: number; it: Iterator<number> }[] = [{ v: root, it: next(root)[Symbol.iterator]() }]
    index[root] = low[root] = counter++
    stack.push(root)
    onStack[root] = true
    while (work.length) {
      const top = work[work.length - 1]!
      const r = top.it.next()
      if (!r.done) {
        const w = r.value
        if (index[w] === -1) {
          index[w] = low[w] = counter++
          stack.push(w)
          onStack[w] = true
          work.push({ v: w, it: next(w)[Symbol.iterator]() })
        } else if (onStack[w]) low[top.v] = Math.min(low[top.v]!, index[w]!)
        continue
      }
      work.pop()
      if (work.length) {
        const parent = work[work.length - 1]!.v
        low[parent] = Math.min(low[parent]!, low[top.v]!)
      }
      if (low[top.v] === index[top.v]) {
        for (;;) {
          const w = stack.pop()!
          onStack[w] = false
          comp[w] = comps
          if (w === top.v) break
        }
        comps++
      }
    }
  }
  return comp
}
