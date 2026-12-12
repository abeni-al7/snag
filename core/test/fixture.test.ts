import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { report, toShared } from '../src/index.ts'

// The Go server's tests read this file; keep it equal to what the page would share.
describe('server fixture', () => {
  it('matches what core shares today', () => {
    const doc = JSON.parse(readFileSync(new URL('../../server/internal/api/testdata/words-result.json', import.meta.url), 'utf8'))
    expect(doc).toEqual(toShared(report('^(\\w+\\s?)*$'), 'Signup form names'))
  })
})
