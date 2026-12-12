// Finds regular expressions in JavaScript and TypeScript source: regex
// literals and `new RegExp('...')` / `RegExp("...")` calls with a literal
// string. It reads tokens well enough to tell a regex from a division; it is
// not a full parser, and patterns built at run time are out of its reach.

export interface Found {
  line: number
  column: number
  source: string
  flags: string
  /** How the pattern was written, for the report. */
  form: 'literal' | 'constructor'
}

// After these tokens a slash starts a regex, not a division.
const REGEX_AFTER = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', 'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await', '=>', ''])

export function scanSource(text: string): Found[] {
  const out: Found[] = []
  let i = 0
  let lastToken = ''
  const lineStarts = [0]
  for (let k = 0; k < text.length; k++) if (text[k] === '\n') lineStarts.push(k + 1)
  const where = (at: number) => {
    let lo = 0
    let hi = lineStarts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (lineStarts[mid]! <= at) lo = mid
      else hi = mid - 1
    }
    return { line: lo + 1, column: at - lineStarts[lo]! + 1 }
  }
  const readString = (q: string): string | null => {
    // i is at the opening quote.
    let k = i + 1
    let value = ''
    while (k < text.length && text[k] !== q) {
      if (text[k] === '\n' && q !== '`') return null
      if (text[k] === '\\') {
        const e = text[k + 1]
        const map: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '`': '`' }
        value += e && e in map ? map[e]! : '\\' + (e ?? '')
        k += 2
        continue
      }
      if (q === '`' && text[k] === '$' && text[k + 1] === '{') return null
      value += text[k]
      k++
    }
    i = k + 1
    return value
  }
  while (i < text.length) {
    const c = text[i]!
    if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
      continue
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
      continue
    }
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      const start = i
      const value = readString(c)
      if (value === null) {
        // An unterminated or templated string: skip to its end.
        i = start + 1
        while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1
        i++
        lastToken = 'str'
        continue
      }
      // RegExp("..." [, "flags"])
      const before = text.slice(Math.max(0, start - 40), start)
      if (/\bRegExp\s*\(\s*$/.test(before)) {
        let flags = ''
        const rest = /^\s*,\s*(['"])([a-z]*)\1/.exec(text.slice(i))
        if (rest) flags = rest[2]!
        out.push({ ...where(start), source: value, flags, form: 'constructor' })
      }
      lastToken = 'str'
      continue
    }
    if (c === '/' && REGEX_AFTER.has(lastToken)) {
      const start = i
      let k = i + 1
      let inClass = false
      let ok = false
      while (k < text.length && text[k] !== '\n') {
        const ch = text[k]
        if (ch === '\\') {
          k += 2
          continue
        }
        if (ch === '[') inClass = true
        else if (ch === ']') inClass = false
        else if (ch === '/' && !inClass) {
          ok = true
          break
        }
        k++
      }
      if (ok && k > start + 1) {
        const source = text.slice(start + 1, k)
        const fm = /^[a-z]*/.exec(text.slice(k + 1))![0]
        out.push({ ...where(start), source, flags: fm, form: 'literal' })
        i = k + 1 + fm.length
        lastToken = 'regex'
        continue
      }
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(text.slice(i, i + 64))
    if (word) {
      lastToken = word[0]
      i += word[0].length
      continue
    }
    if (text.startsWith('=>', i)) {
      lastToken = '=>'
      i += 2
      continue
    }
    if (/[0-9]/.test(c)) {
      const num = /^[0-9][\w.]*/.exec(text.slice(i))![0]
      lastToken = 'num'
      i += num.length
      continue
    }
    lastToken = c === ')' || c === ']' ? c : c
    i++
  }
  return out
}
