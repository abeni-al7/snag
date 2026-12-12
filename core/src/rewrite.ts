// Standard rewrites for the shapes that cause backtracking blowups. Rules are
// allowed to be eager: nothing is offered unless the analysis calls the result
// safe and the equivalence check finds no string where the two disagree.

import { analyze, type Analysis } from './analyze.ts'
import { equivalent, type Equivalence } from './equiv.ts'
import { parse, RegexError, walk, type Node, type Regex } from './parse.ts'

export interface Rewrite {
  source: string
  /** One sentence on what changed and why it removes the blowup. */
  why: string
  /** Capture groups the rewrite removes or renumbers, so callers can check their code. */
  capturesChanged: boolean
  analysis: Analysis
  equivalence: Equivalence
}

interface Proposal {
  source: string
  why: string
  capturesChanged: boolean
}

const text = (re: Regex, n: Node) => re.source.slice(n.span[0], n.span[1])

/** The node's source, wrapped in a non-capturing group if a quantifier would not apply to all of it. */
function atomText(re: Regex, n: Node): string {
  const t = text(re, n)
  if (n.type === 'char' || (n.type === 'group' && n.index === null)) return t
  if (n.type === 'group') return `(?:${text(re, n.body)})`
  return `(?:${t})`
}

const splice = (re: Regex, n: Node, replacement: string) => re.source.slice(0, n.span[0]) + replacement + re.source.slice(n.span[1])

/** Strips groups to reach the meaningful node. */
function inner(n: Node): Node {
  return n.type === 'group' ? inner(n.body) : n
}

const quant = (min: number, max: number) =>
  min === 0 && max === Infinity ? '*' : min === 1 && max === Infinity ? '+' : min === 0 && max === 1 ? '?' : max === Infinity ? `{${min},}` : min === max ? `{${min}}` : `{${min},${max}}`

const capturesIn = (n: Node) => [...walk(n)].some((x) => x.type === 'group' && x.index !== null)

function proposals(re: Regex): Proposal[] {
  const out: Proposal[] = []
  for (const n of walk(re.ast)) {
    if (n.type === 'repeat' && n.max === Infinity) {
      const body = inner(n.body)
      // (R+)+ -> R+, (R*)* (R+)* (R*)+ (R?)* -> R*
      // Only when neither loop has a minimum above one: (x{2,})+ is not x+.
      if (body.type === 'repeat' && body.max === Infinity && body.min <= 1 && n.min <= 1) {
        const both = n.min >= 1 && body.min >= 1
        out.push({
          source: splice(re, n, atomText(re, body.body) + (both ? '+' : '*') + (n.greedy ? '' : '?')),
          why: `A repeat directly inside a repeat can split the same run of characters in exponentially many ways. One ${both ? '+' : '*'} matches the same strings with one way to split them.`,
          capturesChanged: capturesIn(n) !== capturesIn(body.body),
        })
      }
      // (X+ Y?)* -> (?:X+(?:Y X+)*Y?)?   ("unrolling the loop")
      if (body.type === 'seq' && body.items.length === 2) {
        const [x, y] = body.items.map(inner) as [Node, Node]
        if (x.type === 'repeat' && x.min === 1 && x.max === Infinity && y.type === 'repeat' && y.min === 0 && y.max === 1) {
          const X = atomText(re, x.body)
          const Y = atomText(re, y.body)
          const core = `${X}+(?:${Y}${X}+)*${Y}?`
          out.push({
            source: splice(re, n, n.min === 0 ? `(?:${core})?` : core),
            why: `Each pass of the outer loop could end the inner ${X}+ anywhere, because the separator ${Y} was optional. Requiring the separator between runs gives every string exactly one reading.`,
            capturesChanged: capturesIn(n),
          })
        }
      }
      // (a|ab|...)*: options that start the same way. Drop exact duplicates.
      if (body.type === 'alt') {
        const seen = new Set<string>()
        const kept = body.options.filter((o) => {
          const t = text(re, o)
          if (seen.has(t)) return false
          seen.add(t)
          return true
        })
        if (kept.length < body.options.length) {
          const alt = kept.map((o) => text(re, o)).join('|')
          out.push({
            source: splice(re, body, alt),
            why: 'Two alternatives inside the loop were identical, so every repetition could be read two ways.',
            capturesChanged: false,
          })
        }
      }
    }
    // X*X* next to each other -> X*; X+X* -> X+; X+X+ -> X{2,}
    if (n.type === 'seq') {
      for (let i = 0; i + 1 < n.items.length; i++) {
        const a = inner(n.items[i]!)
        const b = inner(n.items[i + 1]!)
        if (a.type !== 'repeat' || b.type !== 'repeat' || a.max !== Infinity || b.max !== Infinity) continue
        if (text(re, a.body) !== text(re, b.body)) continue
        const merged = atomText(re, a.body) + quant(a.min + b.min, Infinity)
        const first = n.items[i]!
        const second = n.items[i + 1]!
        out.push({
          source: re.source.slice(0, first.span[0]) + merged + re.source.slice(second.span[1]),
          why: `Two neighbouring loops over the same characters can share a run in as many ways as it is long. One loop matches the same strings.`,
          capturesChanged: capturesIn(first) || capturesIn(second),
        })
      }
    }
  }
  // A trailing loop in an unanchored pattern: the engine retries it from every start inside a run.
  const last = trailingLoop(re)
  if (last && !re.source.startsWith('^')) {
    const set = atomText(re, last.body)
    out.push({
      source: splice(re, last, `(?<!${set})${text(re, last)}`),
      why: `Without a leading ^, the engine tries the trailing ${set} loop from every position inside a long run and fails each time. The lookbehind lets it start only where the run starts.`,
      capturesChanged: false,
    })
  }
  return out
}

function trailingLoop(re: Regex): Extract<Node, { type: 'repeat' }> | null {
  const items = re.ast.type === 'seq' ? re.ast.items : [re.ast]
  const lastTwo = items.slice(-2).map(inner)
  const [loop, end] = lastTwo.length === 2 ? lastTwo : [lastTwo[0], undefined]
  if (end && end.type === 'assert' && end.kind === 'end' && loop?.type === 'repeat' && loop.max === Infinity && inner(loop.body).type === 'char') return loop
  return null
}

const MAX_ROUNDS = 3

/**
 * Tries the standard rewrites, repeatedly, until one is safe. Returns the
 * first that is safe and not shown to differ, or null.
 */
export function suggest(re: Regex): Rewrite | null {
  let frontier: { re: Regex; why: string[]; captures: boolean }[] = [{ re, why: [], captures: false }]
  const tried = new Set<string>([re.source])
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const next: typeof frontier = []
    for (const f of frontier) {
      for (const p of proposals(f.re)) {
        if (tried.has(p.source)) continue
        tried.add(p.source)
        let candidate: Regex
        try {
          candidate = parse(p.source, re.flagText)
        } catch (e) {
          if (e instanceof RegexError) continue
          throw e
        }
        const why = [...f.why, p.why]
        const captures = f.captures || p.capturesChanged
        const analysis = analyze(candidate)
        if (analysis.verdict === 'safe') {
          const equivalence = equivalent(re, candidate)
          if (equivalence.result === 'differs') continue
          return { source: p.source, why: why.join(' '), capturesChanged: captures, analysis, equivalence }
        }
        next.push({ re: candidate, why, captures })
      }
    }
    frontier = next.slice(0, 8)
    if (!frontier.length) break
  }
  return null
}

/** Checks a rewrite the user typed. */
export function check(original: Regex, source: string): { analysis: Analysis; equivalence: Equivalence; regex: Regex } {
  const regex = parse(source, original.flagText)
  return { analysis: analyze(regex), equivalence: equivalent(original, regex), regex }
}
