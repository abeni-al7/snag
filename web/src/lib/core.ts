// The parts of core the page thread needs. Analysis itself runs in the worker.

import { SHARE_LIMITS, SHARE_VERSION, type SharedResult } from '@snag/core'
import type { View } from './view.ts'

export { EXAMPLES, splitLiteral, type SharedResult } from '@snag/core'

/** The shared document, built from what the worker returned. Mirrors core's toShared. */
export function toSharedView(v: View, title: string): SharedResult {
  const rw = v.rewrite
  return {
    v: SHARE_VERSION,
    title: title.trim().slice(0, SHARE_LIMITS.title),
    source: v.source,
    flags: v.flags,
    verdict: v.verdict,
    findings: v.findings.slice(0, SHARE_LIMITS.findings).map((f) => ({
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
