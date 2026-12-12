// Sets of code points as sorted, disjoint, inclusive ranges. Every transition
// in the automata and every step in the matcher tests one of these.

export type Range = readonly [number, number]

export class CharSet {
  /** Sorted, disjoint, non-adjacent ranges. */
  readonly ranges: readonly Range[]

  private constructor(ranges: Range[]) {
    this.ranges = ranges
  }

  static of(ranges: Iterable<Range>): CharSet {
    const sorted = [...ranges].filter(([a, b]) => a <= b).sort((x, y) => x[0] - y[0])
    const out: [number, number][] = []
    for (const [a, b] of sorted) {
      const last = out[out.length - 1]
      if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b)
      else out.push([a, b])
    }
    return new CharSet(out)
  }

  static char(c: number): CharSet {
    return new CharSet([[c, c]])
  }

  static readonly empty = new CharSet([])

  isEmpty(): boolean {
    return this.ranges.length === 0
  }

  has(c: number): boolean {
    let lo = 0
    let hi = this.ranges.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const [a, b] = this.ranges[mid]!
      if (c < a) hi = mid - 1
      else if (c > b) lo = mid + 1
      else return true
    }
    return false
  }

  union(o: CharSet): CharSet {
    return CharSet.of([...this.ranges, ...o.ranges])
  }

  intersect(o: CharSet): CharSet {
    const out: Range[] = []
    let i = 0
    let j = 0
    while (i < this.ranges.length && j < o.ranges.length) {
      const [a1, b1] = this.ranges[i]!
      const [a2, b2] = o.ranges[j]!
      const lo = Math.max(a1, a2)
      const hi = Math.min(b1, b2)
      if (lo <= hi) out.push([lo, hi])
      if (b1 < b2) i++
      else j++
    }
    return new CharSet(out)
  }

  negate(max: number): CharSet {
    const out: Range[] = []
    let next = 0
    for (const [a, b] of this.ranges) {
      if (a > next) out.push([next, Math.min(a - 1, max)])
      next = b + 1
    }
    if (next <= max) out.push([next, max])
    return new CharSet(out)
  }

  equals(o: CharSet): boolean {
    return this.ranges.length === o.ranges.length && this.ranges.every(([a, b], i) => a === o.ranges[i]![0] && b === o.ranges[i]![1])
  }

  /** A representative member, preferring something readable. */
  pick(): number | null {
    if (this.isEmpty()) return null
    for (const c of PREFERRED) if (this.has(c)) return c
    for (const [a, b] of this.ranges) {
      if (b >= 0x21 && a <= 0x7e) return Math.max(a, 0x21)
    }
    return this.ranges[0]![0]
  }

  size(): number {
    return this.ranges.reduce((n, [a, b]) => n + b - a + 1, 0)
  }
}

const PREFERRED = [...'a0 _-.!xA'].map((c) => c.codePointAt(0)!)

export const MAX_BMP = 0xffff
export const MAX_UNICODE = 0x10ffff

export const DIGIT = CharSet.of([[0x30, 0x39]])
export const WORD = CharSet.of([
  [0x30, 0x39],
  [0x41, 0x5a],
  [0x5f, 0x5f],
  [0x61, 0x7a],
])
/** ECMAScript WhiteSpace and LineTerminator. */
export const SPACE = CharSet.of([
  [0x09, 0x0d],
  [0x20, 0x20],
  [0xa0, 0xa0],
  [0x1680, 0x1680],
  [0x2000, 0x200a],
  [0x2028, 0x2029],
  [0x202f, 0x202f],
  [0x205f, 0x205f],
  [0x3000, 0x3000],
  [0xfeff, 0xfeff],
])
export const LINE_TERMINATOR = CharSet.of([
  [0x0a, 0x0a],
  [0x0d, 0x0d],
  [0x2028, 0x2029],
])

/** Adds the other case of every letter, as the i flag does (simple case folding). */
export function caseFold(set: CharSet): CharSet {
  const extra: Range[] = []
  for (const [a, b] of set.ranges) {
    // ASCII letters fold by range; others one at a time, bounded.
    const lo = Math.max(a, 0x41)
    const hi = Math.min(b, 0x5a)
    if (lo <= hi) extra.push([lo + 32, hi + 32])
    const lo2 = Math.max(a, 0x61)
    const hi2 = Math.min(b, 0x7a)
    if (lo2 <= hi2) extra.push([lo2 - 32, hi2 - 32])
    for (let c = Math.max(a, 0xc0); c <= Math.min(b, 0x24f); c++) {
      const s = String.fromCodePoint(c)
      for (const t of [s.toLowerCase(), s.toUpperCase()]) {
        const cp = t.codePointAt(0)!
        if ([...t].length === 1 && cp !== c) extra.push([cp, cp])
      }
    }
  }
  return extra.length ? set.union(CharSet.of(extra)) : set
}

export function showChar(c: number): string {
  if (c === 0x20) return '␠'
  if (c === 0x0a) return '\\n'
  if (c === 0x09) return '\\t'
  if (c === 0x0d) return '\\r'
  if (c < 0x20 || (c >= 0x7f && c < 0xa0)) return `\\x${c.toString(16).padStart(2, '0')}`
  return String.fromCodePoint(c)
}

/** A short description of a set for people: [a-z0-9_] style. */
export function describe(set: CharSet): string {
  // Very large sets read better as what they leave out.
  if (set.size() > 0x8000) {
    const top = set.ranges[set.ranges.length - 1]![1] > MAX_BMP ? MAX_UNICODE : MAX_BMP
    const rest = set.negate(top)
    if (rest.isEmpty()) return 'any character'
    if (rest.equals(LINE_TERMINATOR)) return 'any character except a line break'
    return `any character except ${describe(rest)}`
  }
  if (set.equals(WORD)) return '\\w'
  if (set.equals(DIGIT)) return '\\d'
  if (set.equals(SPACE)) return '\\s'
  if (set.size() === 1) return showChar(set.ranges[0]![0])
  const ch = (c: number) => (c === 0x2d || c === 0x5d || c === 0x5c || c === 0x5e ? `\\${String.fromCodePoint(c)}` : showChar(c))
  const parts = set.ranges.slice(0, 6).map(([a, b]) => (a === b ? ch(a) : b === a + 1 ? `${ch(a)}${ch(b)}` : `${ch(a)}-${ch(b)}`))
  return `[${parts.join('')}${set.ranges.length > 6 ? '…' : ''}]`
}
