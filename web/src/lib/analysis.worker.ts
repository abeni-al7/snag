// Runs Snag's analysis off the main thread. Each message is one job; errors
// that come from the pattern go back as messages, anything else is a bug.

import { RegexError } from '@snag/core'
import { analyzeView, checkView, tryInputs } from './view.ts'

export type Job =
  | { token: number; kind: 'analyze'; source: string; flags: string }
  | { token: number; kind: 'try'; source: string; flags: string; inputs: string[] }
  | { token: number; kind: 'check'; source: string; flags: string; rewrite: string }

self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data
  try {
    const result =
      job.kind === 'analyze' ? analyzeView(job.source, job.flags) : job.kind === 'try' ? tryInputs(job.source, job.flags, job.inputs) : checkView(job.source, job.flags, job.rewrite)
    self.postMessage({ token: job.token, result })
  } catch (err) {
    if (err instanceof RegexError) self.postMessage({ token: job.token, error: err.message, at: err.at })
    else {
      console.error(err)
      self.postMessage({ token: job.token, error: 'Snag could not analyse this pattern. This is a bug; the pattern itself may be fine.' })
    }
  }
}
