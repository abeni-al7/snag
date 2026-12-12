import { describe, expect, it } from 'vitest'
import { checkShared, toShared, report } from '@snag/core'
import { toSharedView } from '../src/lib/core.ts'
import { buildPrompt, citations } from '../src/lib/explain.ts'
import { asTime, verdictWord, visible } from '../src/lib/format.ts'
import { analyzeView, checkView, tryInputs } from '../src/lib/view.ts'

describe('view', () => {
  const v = analyzeView('^(\\w+\\s?)*$', '')

  it('carries the verdict, a readable trace and the rewrite', () => {
    expect(v.verdict).toBe('exponential')
    expect(v.trace!.events.length).toBeGreaterThan(20)
    expect(v.trace!.events.length).toBeLessThanOrEqual(520)
    expect(v.rewrite!.equivalence.result).toBe('proven')
    expect(v.rewriteTrace!.steps).toBeLessThan(v.trace!.steps)
  })

  it('shares the same document the core would', () => {
    const doc = toSharedView(v, 'x')
    expect(checkShared(JSON.parse(JSON.stringify(doc)))).toEqual(toShared(report('^(\\w+\\s?)*$'), 'x'))
  })

  it('runs test inputs and user rewrites', () => {
    const [a, b] = tryInputs('^\\d+$', '', ['123', '12a'])
    expect([a!.matched, b!.matched]).toEqual([true, false])
    const c = checkView('^(\\w+\\s?)*$', '', '^\\w+(\\s\\w+)*\\s?$')
    expect(c.equivalence.result).toBe('differs')
  })
})

describe('explain', () => {
  it('sends the marked parts and checks citations', () => {
    const v = analyzeView('^(a+)+$', '')
    const prompt = buildPrompt(v)
    expect(prompt).toContain('P1: (a+)+')
    expect(citations('The outer loop [P1] and [P2] and P7', 2)).toEqual({ known: [1, 2], unknown: [7] })
  })
})

describe('format', () => {
  it('names degrees and times', () => {
    expect(verdictWord('polynomial', { degree: 2 } as never)).toBe('Quadratic')
    expect(asTime(5e8)).toBe('5.0 s')
    expect(visible(' ')).toBe('␣')
  })
})
