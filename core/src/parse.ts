// A parser for JavaScript regular expressions (the u and v flags are read as
// u). It keeps the source span of every node so the page can highlight the
// part of the pattern a finding is about.

import { caseFold, CharSet, DIGIT, LINE_TERMINATOR, MAX_BMP, MAX_UNICODE, SPACE, WORD } from './charset.ts'

export type Span = readonly [number, number]

export type Node =
  | { type: 'char'; set: CharSet; span: Span }
  | { type: 'seq'; items: Node[]; span: Span }
  | { type: 'alt'; options: Node[]; span: Span }
  | { type: 'group'; index: number | null; name?: string; body: Node; span: Span }
  | { type: 'repeat'; min: number; max: number; greedy: boolean; body: Node; span: Span }
  | { type: 'assert'; kind: 'start' | 'end' | 'word' | 'notword'; span: Span }
  | { type: 'look'; behind: boolean; negate: boolean; body: Node; span: Span }
  | { type: 'backref'; index: number; span: Span }

export interface Flags {
  ignoreCase: boolean
  multiline: boolean
  dotAll: boolean
  unicode: boolean
}

export interface Regex {
  source: string
  flags: Flags
  flagText: string
  ast: Node
  groups: number
  /** True when the pattern uses backreferences or lookaround, which the automaton analysis treats approximately. */
  approximate: boolean
}

export class RegexError extends Error {
  override name = 'RegexError'
  readonly at: number
  constructor(message: string, at: number) {
    super(message)
    this.at = at
  }
}

export const MAX_PATTERN = 2000

export function parseFlags(text: string): Flags {
  if (!/^[dgimsuvy]*$/.test(text)) throw new RegexError(`Unknown flag in "${text}". JavaScript flags are d, g, i, m, s, u, v and y.`, 0)
  if (new Set(text).size !== text.length) throw new RegexError('A flag is repeated.', 0)
  return { ignoreCase: text.includes('i'), multiline: text.includes('m'), dotAll: text.includes('s'), unicode: text.includes('u') || text.includes('v') }
}

/** Accepts `/pattern/flags` or a bare pattern. */
export function splitLiteral(input: string, flags = ''): { source: string; flags: string } {
  const m = /^\/([\s\S]*)\/([a-z]*)$/.exec(input.trim())
  if (m && input.trim().length > 1) return { source: m[1]!, flags: m[2]! }
  return { source: input, flags }
}

export function parse(source: string, flagText = ''): Regex {
  if (source.length > MAX_PATTERN) throw new RegexError(`Patterns over ${MAX_PATTERN} characters are not checked.`, MAX_PATTERN)
  const flags = parseFlags(flagText)
  // The engine is the final word on syntax; this also catches what the parser below is lenient about.
  try {
    new RegExp(source, flagText.replace(/[^dgimsuvy]/g, ''))
  } catch (e) {
    throw new RegexError((e as Error).message.replace(/^Invalid regular expression: /, ''), 0)
  }
  const p = new Parser(source, flags)
  const ast = p.alternation()
  if (p.i < source.length) throw new RegexError(`Unexpected "${source[p.i]}".`, p.i)
  return { source, flags, flagText, ast, groups: p.groupCount, approximate: p.approximate }
}

const MAX = (f: Flags) => (f.unicode ? MAX_UNICODE : MAX_BMP)

class Parser {
  i = 0
  groupCount = 0
  approximate = false
  private names = new Map<string, number>()
  readonly s: string
  readonly f: Flags

  constructor(s: string, f: Flags) {
    this.s = s
    this.f = f
    // Group numbers follow opening parentheses left to right; count named ones first for \k.
    let n = 0
    for (let k = 0; k < s.length; k++) {
      if (s[k] === '\\') k++
      else if (s[k] === '[') {
        while (k < s.length && s[k] !== ']') k += s[k] === '\\' ? 2 : 1
      } else if (s[k] === '(' && (s[k + 1] !== '?' || (s[k + 2] === '<' && s[k + 3] !== '=' && s[k + 3] !== '!'))) {
        n++
        const m = /^\(\?<([^>]+)>/.exec(s.slice(k))
        if (m) this.names.set(m[1]!, n)
      }
    }
  }

  private peek(o = 0) {
    return this.s[this.i + o]
  }

  private set(set: CharSet): CharSet {
    return this.f.ignoreCase ? caseFold(set) : set
  }

  alternation(): Node {
    const start = this.i
    const options = [this.sequence()]
    while (this.peek() === '|') {
      this.i++
      options.push(this.sequence())
    }
    return options.length === 1 ? options[0]! : { type: 'alt', options, span: [start, this.i] }
  }

  private sequence(): Node {
    const start = this.i
    const items: Node[] = []
    while (this.i < this.s.length && this.peek() !== '|' && this.peek() !== ')') {
      items.push(this.quantified())
    }
    return items.length === 1 ? items[0]! : { type: 'seq', items, span: [start, this.i] }
  }

  private quantified(): Node {
    const start = this.i
    const atom = this.atom()
    const c = this.peek()
    let min: number
    let max: number
    if (c === '*') [min, max] = [0, Infinity]
    else if (c === '+') [min, max] = [1, Infinity]
    else if (c === '?') [min, max] = [0, 1]
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(this.s.slice(this.i))
      if (!m) return atom
      min = Number(m[1])
      max = m[2] ? (m[3] ? Number(m[3]) : Infinity) : min
      this.i += m[0].length - 1
    } else return atom
    this.i++
    let greedy = true
    if (this.peek() === '?') {
      greedy = false
      this.i++
    }
    // Annex B allows a quantifier on a lookahead; it changes nothing worth modelling.
    if (atom.type === 'assert' || atom.type === 'look') return atom
    return { type: 'repeat', min, max, greedy, body: atom, span: [start, this.i] }
  }

  private atom(): Node {
    const start = this.i
    const c = this.s[this.i++]!
    const span = (): Span => [start, this.i]
    switch (c) {
      case '^':
        return { type: 'assert', kind: 'start', span: span() }
      case '$':
        return { type: 'assert', kind: 'end', span: span() }
      case '.': {
        const set = this.f.dotAll ? CharSet.of([[0, MAX(this.f)]]) : LINE_TERMINATOR.negate(MAX(this.f))
        return { type: 'char', set, span: span() }
      }
      case '(':
        return this.group(start)
      case '[':
        return { type: 'char', set: this.set(this.cls()), span: span() }
      case '\\':
        return this.escape(start)
      default: {
        let cp = c.codePointAt(0)!
        if (this.f.unicode && cp >= 0xd800 && cp <= 0xdbff) {
          cp = this.s.codePointAt(start)!
          this.i = start + String.fromCodePoint(cp).length
        }
        return { type: 'char', set: this.set(CharSet.char(cp)), span: span() }
      }
    }
  }

  private group(start: number): Node {
    let index: number | null = null
    let name: string | undefined
    if (this.peek() === '?') {
      const kind = this.s.slice(this.i, this.i + 3)
      if (kind.startsWith('?:')) this.i += 2
      else if (kind === '?<=' || kind === '?<!' || kind.startsWith('?=') || kind.startsWith('?!')) {
        const behind = kind.startsWith('?<')
        const negate = kind.includes('!')
        this.i += behind ? 3 : 2
        const body = this.alternation()
        this.expect(')')
        this.approximate = true
        return { type: 'look', behind, negate, body, span: [start, this.i] }
      } else if (kind.startsWith('?<')) {
        const m = /^\?<([^>]+)>/.exec(this.s.slice(this.i))!
        name = m[1]
        this.i += m[0].length
        index = ++this.groupCount
      } else throw new RegexError('Unsupported group modifier.', this.i)
    } else index = ++this.groupCount
    const body = this.alternation()
    this.expect(')')
    return { type: 'group', index, name, body, span: [start, this.i] }
  }

  private expect(ch: string) {
    if (this.peek() !== ch) throw new RegexError(`Expected "${ch}".`, this.i)
    this.i++
  }

  private escape(start: number): Node {
    const c = this.s[this.i]
    const span = (): Span => [start, this.i]
    if (c === 'b' || c === 'B') {
      this.i++
      return { type: 'assert', kind: c === 'b' ? 'word' : 'notword', span: span() }
    }
    if (c && /[1-9]/.test(c)) {
      const m = /^\d+/.exec(this.s.slice(this.i))!
      const n = Number(m[0])
      if (n <= this.names.size + this.countGroups()) {
        this.i += m[0].length
        this.approximate = true
        return { type: 'backref', index: n, span: span() }
      }
    }
    if (c === 'k' && this.s[this.i + 1] === '<') {
      const m = /^k<([^>]+)>/.exec(this.s.slice(this.i))
      if (m && this.names.has(m[1]!)) {
        this.i += m[0].length
        this.approximate = true
        return { type: 'backref', index: this.names.get(m[1]!)!, span: span() }
      }
    }
    return { type: 'char', set: this.set(this.classEscape()), span: span() }
  }

  private countGroups(): number {
    let n = 0
    for (let k = 0; k < this.s.length; k++) {
      if (this.s[k] === '\\') k++
      else if (this.s[k] === '(' && this.s[k + 1] !== '?') n++
    }
    return n
  }

  /** An escape that stands for a set: \d, \w, \s, their negations, or one character. */
  private classEscape(): CharSet {
    const c = this.s[this.i++]
    const max = MAX(this.f)
    switch (c) {
      case 'd':
        return DIGIT
      case 'D':
        return DIGIT.negate(max)
      case 'w':
        return this.f.ignoreCase && this.f.unicode ? WORD.union(CharSet.of([[0x17f, 0x17f], [0x212a, 0x212a]])) : WORD
      case 'W':
        return WORD.negate(max)
      case 's':
        return SPACE
      case 'S':
        return SPACE.negate(max)
      case 'p':
      case 'P': {
        // Unicode property classes: approximated by letters or everything.
        const m = /^\{[^}]*\}/.exec(this.s.slice(this.i))
        if (m) this.i += m[0].length
        this.approximate = true
        const letters = CharSet.of([[0x41, 0x5a], [0x61, 0x7a], [0xaa, 0xaa], [0xb5, 0xb5], [0xba, 0xba], [0xc0, 0x24f], [0x370, 0x3ff], [0x400, 0x4ff], [0x4e00, 0x9fff]])
        const set = m && /L|Letter|Alpha/i.test(m[0]) ? letters : CharSet.of([[0, max]])
        return c === 'P' ? set.negate(max) : set
      }
      default:
        return CharSet.char(this.escapedChar(c))
    }
  }

  private escapedChar(c: string | undefined): number {
    switch (c) {
      case 't':
        return 9
      case 'n':
        return 10
      case 'v':
        return 11
      case 'f':
        return 12
      case 'r':
        return 13
      case '0':
        return 0
      case 'c': {
        const l = this.s[this.i]
        if (l && /[a-z]/i.test(l)) {
          this.i++
          return l.toUpperCase().charCodeAt(0) % 32
        }
        return 0x5c
      }
      case 'x': {
        const m = /^[0-9a-f]{2}/i.exec(this.s.slice(this.i))
        if (m) {
          this.i += 2
          return parseInt(m[0], 16)
        }
        return 0x78
      }
      case 'u': {
        const braced = /^\{([0-9a-f]{1,6})\}/i.exec(this.s.slice(this.i))
        if (braced && this.f.unicode) {
          this.i += braced[0].length
          return parseInt(braced[1]!, 16)
        }
        const m = /^[0-9a-f]{4}/i.exec(this.s.slice(this.i))
        if (m) {
          this.i += 4
          return parseInt(m[0], 16)
        }
        return 0x75
      }
      case undefined:
        throw new RegexError('The pattern ends with a lone backslash.', this.i)
      default:
        return c.codePointAt(0)!
    }
  }

  private cls(): CharSet {
    const max = MAX(this.f)
    let negate = false
    if (this.peek() === '^') {
      negate = true
      this.i++
    }
    const parts: CharSet[] = []
    while (this.i < this.s.length && this.peek() !== ']') {
      const lo = this.classAtom()
      if (this.peek() === '-' && this.peek(1) !== ']' && this.peek(1) !== undefined && lo.single !== null) {
        this.i++
        const hi = this.classAtom()
        if (hi.single !== null) {
          parts.push(CharSet.of([[lo.single, hi.single]]))
          continue
        }
        parts.push(lo.set, CharSet.char(0x2d), hi.set)
        continue
      }
      parts.push(lo.set)
    }
    this.expect(']')
    const set = parts.reduce((a, b) => a.union(b), CharSet.empty)
    return negate ? set.negate(max) : set
  }

  private classAtom(): { set: CharSet; single: number | null } {
    const c = this.s[this.i++]!
    if (c === '\\') {
      const e = this.s[this.i]
      if (e === 'b') {
        this.i++
        return { set: CharSet.char(8), single: 8 }
      }
      if (e === '-') {
        this.i++
        return { set: CharSet.char(0x2d), single: 0x2d }
      }
      const set = this.classEscape()
      return { set, single: set.size() === 1 && e && !/[dDwWsSpP]/.test(e) ? set.ranges[0]![0] : null }
    }
    let cp = c.codePointAt(0)!
    if (this.f.unicode && cp >= 0xd800 && cp <= 0xdbff) {
      cp = this.s.codePointAt(this.i - 1)!
      this.i = this.i - 1 + String.fromCodePoint(cp).length
    }
    return { set: CharSet.char(cp), single: cp }
  }
}

/** Every node of the tree, parents before children. */
export function* walk(n: Node): Generator<Node> {
  yield n
  switch (n.type) {
    case 'seq':
      for (const x of n.items) yield* walk(x)
      break
    case 'alt':
      for (const x of n.options) yield* walk(x)
      break
    case 'group':
    case 'repeat':
    case 'look':
      yield* walk(n.body)
      break
  }
}
