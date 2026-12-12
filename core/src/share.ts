// The shared document: the pattern, its verdict, the evidence and the
// rewrite. It carries what the page needs to redraw a result without
// re-running the analysis, and nothing else.

import type { Report } from './report.ts'

export const SHARE_VERSION = 1

export interface SharedFinding {
  kind: 'exponential' | 'polynomial'
  degree: number | null
  prefix: string
  pump: string
  suffix: string
  spans: [number, number][]
  overlap: string
  search: boolean
  samples: { length: number; steps: number }[]
}

export interface SharedResult {
  v: 1
  title: string
  source: string
  flags: string
  verdict: 'safe' | 'polynomial' | 'exponential'
  findings: SharedFinding[]
  rewrite: { source: string; equivalence: 'proven' | 'tested' | 'unknown'; strings: number | null; capturesChanged: boolean } | null
}

export const SHARE_LIMITS = { source: 2000, title: 120, findings: 6, part: 200, samples: 40, overlap: 80 }

export class ShareError extends Error {
  override name = 'ShareError'
}

export function toShared(r: Report, title: string): SharedResult {
  const rw = r.rewrite
  return {
    v: SHARE_VERSION,
    title: title.trim().slice(0, SHARE_LIMITS.title),
    source: r.regex.source,
    flags: r.regex.flagText,
    verdict: r.analysis.verdict,
    findings: r.analysis.findings.slice(0, SHARE_LIMITS.findings).map((f) => ({
      kind: f.kind,
      degree: f.kind === 'exponential' ? null : f.degree,
      prefix: f.prefix.slice(0, SHARE_LIMITS.part),
      pump: f.pump.slice(0, SHARE_LIMITS.part),
      suffix: f.suffix.slice(0, SHARE_LIMITS.part),
      spans: f.spans.map(([a, b]) => [a, b] as [number, number]),
      overlap: f.overlap.slice(0, SHARE_LIMITS.overlap),
      search: f.search,
      samples: f.samples.slice(0, SHARE_LIMITS.samples).map((s) => ({ length: s.length, steps: s.steps })),
    })),
    rewrite: rw
      ? {
          source: rw.source,
          equivalence: rw.equivalence.result === 'proven' || rw.equivalence.result === 'tested' ? rw.equivalence.result : 'unknown',
          strings: rw.equivalence.result === 'tested' ? rw.equivalence.strings : null,
          capturesChanged: rw.capturesChanged,
        }
      : null,
  }
}

const isStr = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max
const isInt = (x: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): x is number => Number.isInteger(x) && (x as number) >= min && (x as number) <= max

/** Validates a shared document read from the network. Throws ShareError. */
export function checkShared(x: unknown): SharedResult {
  const fail = (what: string): never => {
    throw new ShareError(`Shared result is malformed: ${what}.`)
  }
  if (!x || typeof x !== 'object') fail('not an object')
  const d = x as Record<string, unknown>
  if (d.v !== 1) fail('unknown version')
  if (!isStr(d.title, SHARE_LIMITS.title)) fail('title')
  if (!isStr(d.source, SHARE_LIMITS.source) || !d.source) fail('source')
  if (!isStr(d.flags, 8) || !/^[dgimsuvy]*$/.test(d.flags as string)) fail('flags')
  if (!['safe', 'polynomial', 'exponential'].includes(d.verdict as string)) fail('verdict')
  if (!Array.isArray(d.findings) || d.findings.length > SHARE_LIMITS.findings) fail('findings')
  for (const f of d.findings as Record<string, unknown>[]) {
    if (!f || typeof f !== 'object') fail('finding')
    if (f.kind !== 'exponential' && f.kind !== 'polynomial') fail('finding kind')
    if (!(f.degree === null || isInt(f.degree, 1, 50))) fail('degree')
    for (const k of ['prefix', 'pump', 'suffix'] as const) if (!isStr(f[k], SHARE_LIMITS.part)) fail(k)
    if (!isStr(f.overlap, SHARE_LIMITS.overlap)) fail('overlap')
    if (typeof f.search !== 'boolean') fail('search')
    const len = (d.source as string).length
    if (!Array.isArray(f.spans) || f.spans.length > 20 || !f.spans.every((s) => Array.isArray(s) && s.length === 2 && isInt(s[0], 0, len) && isInt(s[1], 0, len) && s[0] <= s[1])) fail('spans')
    if (!Array.isArray(f.samples) || f.samples.length > SHARE_LIMITS.samples || !f.samples.every((s) => s && isInt(s.length, 0, 1e6) && isInt(s.steps, 0, 1e9))) fail('samples')
  }
  const rw = d.rewrite as Record<string, unknown> | null
  if (rw !== null) {
    if (!rw || typeof rw !== 'object') fail('rewrite')
    if (!isStr(rw.source, SHARE_LIMITS.source * 2) || !rw.source) fail('rewrite source')
    if (!['proven', 'tested', 'unknown'].includes(rw.equivalence as string)) fail('rewrite equivalence')
    if (!(rw.strings === null || isInt(rw.strings, 0, 1e6))) fail('rewrite strings')
    if (typeof rw.capturesChanged !== 'boolean') fail('rewrite captures')
  }
  return d as unknown as SharedResult
}
