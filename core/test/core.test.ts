import { describe, expect, it } from 'vitest'
import {
  analyze, attack, check, checkShared, classify, compile, equivalent, EXAMPLES, parse, RegexError, report, run, scanSource, ShareError, splitLiteral, suggest, toShared,
} from '../src/index.ts'

const verdict = (p: string, f = '') => analyze(parse(p, f)).verdict

describe('matcher', () => {
  // The counting matcher must agree with the engine it models, or its step counts mean nothing.
  const cases: [string, string, string[]][] = [
    ['^(a+)+$', '', ['aaa', 'aab', '', 'a']],
    ['(\\w+\\s?)*$', '', ['hello world', 'a b!', '']],
    ['colou?r', 'i', ['COLOR', 'colour', 'colr']],
    ['^\\d{3}-\\d{2,4}$', '', ['123-45', '123-4', '123-45678']],
    ['(a|ab)(c|bcd)(d*)', '', ['abcd', 'acd']],
    ['(?<=\\$)\\d+', '', ['cost $42', '42']],
    ['(\\w)\\1', '', ['hello', 'abc']],
    ['^(?:a|b)*?c', '', ['ababc', 'abab']],
    ['\\bfoo\\b', '', ['a foo b', 'afoo']],
    ['[^\\s@]+@[^\\s@]+\\.[a-z]{2,}', 'i', ['me@x.COM', 'bad@x']],
    ['(a*)*b', '', ['aaab', 'aaa']],
    ['x(?=y)|z(?!q)', '', ['xy', 'xz', 'zq', 'zz']],
    ['^$', 'm', ['a\n\nb', 'ab']],
    ['[\\u{1F600}-\\u{1F64F}]+', 'u', ['hi 😀😃', 'none']],
    ['[a-c-e]', '', ['-', 'd']],
  ]
  it.each(cases)('matches %s like the engine', (src, flags, inputs) => {
    const re = parse(src, flags)
    const prog = compile(re)
    for (const t of inputs) {
      const m = new RegExp(src, flags).exec(t)
      expect(run(prog, re, t).match).toEqual(m ? [m.index, m.index + m[0].length] : null)
    }
  })

  it('counts steps instead of timing, and stops at the limit', () => {
    const re = parse('^(a+)+$')
    const prog = compile(re)
    const small = run(prog, re, 'a'.repeat(10) + '!').steps
    const bigger = run(prog, re, 'a'.repeat(12) + '!').steps
    expect(bigger / small).toBeGreaterThan(3.5)
    const capped = run(prog, re, 'a'.repeat(40) + '!', { maxSteps: 10_000 })
    expect(capped).toMatchObject({ gaveUp: true, matched: false })
  })
})

describe('verdicts', () => {
  it.each([
    ['^(\\w+\\s?)*$', 'exponential'],
    ['^(a+)+$', 'exponential'],
    ['^(a|aa)+$', 'exponential'],
    ['(x+x+)+y', 'exponential'],
    ['\\s+$', 'polynomial'],
    ['.*.*=.*', 'polynomial'],
    ['^\\d{4}-\\d{2}-\\d{2}$', 'safe'],
    ['^[a-z]+@[a-z]+\\.[a-z]+$', 'safe'],
    ['^(?:\\w+(?:\\s\\w+)*\\s?)?$', 'safe'],
  ])('%s is %s', (p, v) => {
    expect(verdict(p)).toBe(v)
  })

  it('gives an attack string that really is slow', () => {
    const re = parse('^(\\w+\\s?)*$')
    const f = analyze(re).findings[0]!
    const prog = compile(re)
    const steps = (n: number) => run(prog, re, attack(f, n)).steps
    expect(steps(8) / steps(6)).toBeGreaterThan(3)
    expect(f.spans.map(([a, b]) => re.source.slice(a, b))).toEqual(['(\\w+\\s?)*', '\\w+'])
  })

  it('reports the degree of a polynomial blowup', () => {
    const f = analyze(parse('\\s+$')).findings[0]!
    expect(f).toMatchObject({ kind: 'polynomial', degree: 2, search: true })
  })

  it('reads growth only from runs that finished', () => {
    const samples = [16, 32, 64, 128].map((n) => ({ n, length: n, steps: n * n * 4, gaveUp: false }))
    samples.push({ n: 256, length: 256, steps: 100_000, gaveUp: true })
    expect(classify(samples)).toMatchObject({ kind: 'polynomial', degree: 2 })
  })
})

describe('rewrites', () => {
  it('suggests the unrolled loop and proves it matches the same strings', () => {
    const r = suggest(parse('^(\\w+\\s?)*$'))!
    expect(r.source).toBe('^(?:\\w+(?:\\s\\w+)*\\s?)?$')
    expect(r.equivalence.result).toBe('proven')
    expect(r.analysis.verdict).toBe('safe')
    expect(r.capturesChanged).toBe(true)
  })

  it('collapses a repeat inside a repeat', () => {
    expect(suggest(parse('^(a+)+$'))!.source).toBe('^a+$')
  })

  it('does not collapse when the inner repeat has a minimum above one', () => {
    const r = suggest(parse('^(?:a{2,})+$'))
    expect(r?.source).not.toBe('^a+$')
  })

  it('fixes a trailing loop with a lookbehind, and says it was tested, not proven', () => {
    const r = suggest(parse('\\s+$'))!
    expect(r.source).toBe('(?<!\\s)\\s+$')
    expect(r.equivalence.result).toBe('tested')
  })

  it('finds the string where a plausible rewrite differs', () => {
    const e = equivalent(parse('^(\\w+\\s?)*$'), parse('^\\w+(\\s\\w+)*\\s?$'))
    expect(e).toEqual({ result: 'differs', input: '', original: '', rewrite: null })
  })

  it('checks a rewrite the user typed', () => {
    const r = check(parse('^(\\d+)*\\.\\d+$'), '^\\d*\\.\\d+$')
    expect(r.analysis.verdict).toBe('safe')
    expect(r.equivalence.result).toBe('proven')
  })
})

describe('parsing', () => {
  it('reads a literal with flags', () => {
    expect(splitLiteral('/a+b/gi')).toEqual({ source: 'a+b', flags: 'gi' })
    expect(splitLiteral('a/b', 'u')).toEqual({ source: 'a/b', flags: 'u' })
  })

  it('rejects invalid patterns and flags with the engine message', () => {
    expect(() => parse('(a')).toThrow(RegexError)
    expect(() => parse('a', 'q')).toThrow(/Unknown flag/)
    expect(() => parse('a'.repeat(3000))).toThrow(/2000/)
  })

  it('marks lookaround and backreferences as approximate', () => {
    expect(parse('(a)\\1').approximate).toBe(true)
    expect(parse('a(?=b)').approximate).toBe(true)
    expect(parse('ab').approximate).toBe(false)
  })
})

describe('scan', () => {
  it('finds literals and RegExp calls, not divisions, strings or comments', () => {
    const src = [
      'const x = a / b / c',
      'const email = /^([a-z0-9]+\\.?)*@x\\.com$/i',
      '// const commented = /(a+)+$/',
      'const s = "not /a regex/"',
      "const trim = new RegExp('\\\\s+$', 'g')",
      'if (x) return /[/]+b/',
    ].join('\n')
    expect(scanSource(src).map((f) => [f.line, f.source, f.flags, f.form])).toEqual([
      [2, '^([a-z0-9]+\\.?)*@x\\.com$', 'i', 'literal'],
      [5, '\\s+$', 'g', 'constructor'],
      [6, '[/]+b', '', 'literal'],
    ])
  })
})

describe('share', () => {
  it('round-trips through the validator', () => {
    const doc = toShared(report('^(\\w+\\s?)*$'), ' Signup form ')
    expect(doc.title).toBe('Signup form')
    expect(checkShared(JSON.parse(JSON.stringify(doc)))).toEqual(doc)
  })

  it('rejects malformed documents', () => {
    const doc = toShared(report('\\s+$'), '')
    expect(() => checkShared({ ...doc, v: 2 })).toThrow(ShareError)
    expect(() => checkShared({ ...doc, flags: 'x' })).toThrow(ShareError)
    expect(() => checkShared({ ...doc, findings: [{ ...doc.findings[0], spans: [[0, 999]] }] })).toThrow(ShareError)
  })
})

describe('examples', () => {
  it.each(EXAMPLES.map((e) => [e.id, e]))('%s analyses', (_, e) => {
    const r = report(e.source, e.flags)
    expect(r.analysis.verdict).toBe(e.id === 'date' ? 'safe' : e.id === 'words' || e.id === 'email' ? 'exponential' : 'polynomial')
  })
})
