// Two workers: one for the full analysis, which a new pattern replaces by
// restarting the worker so a slow analysis never holds up the next one, and
// one for quick jobs (test inputs, rewrite checks), each kind superseding its
// own earlier request.

import type { Job } from './analysis.worker.ts'
import type { CheckView, TryView, View } from './view.ts'

export class Superseded extends Error {
  override name = 'Superseded'
}

export class PatternError extends Error {
  override name = 'PatternError'
  readonly at: number | undefined
  constructor(message: string, at?: number) {
    super(message)
    this.at = at
  }
}

type JobInput = Job extends infer J ? (J extends { token: number } ? Omit<J, 'token'> : never) : never

type Answer = { token: number; result?: unknown; error?: string; at?: number }
type Pending = { token: number; resolve: (v: never) => void; reject: (e: Error) => void; timer?: number }

const LIMIT_MS = 20_000

class Lane {
  private worker: Worker | null = null
  private pending = new Map<string, Pending>()
  private token = 0

  private start(): Worker {
    const w = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<Answer>) => {
      for (const [kind, p] of this.pending) {
        if (p.token !== e.data.token) continue
        this.pending.delete(kind)
        clearTimeout(p.timer)
        if (e.data.error !== undefined) p.reject(new PatternError(e.data.error, e.data.at))
        else p.resolve(e.data.result as never)
      }
    }
    w.onerror = () => this.reset(new Error('The analysis stopped unexpectedly. Edit the pattern to try again.'))
    return w
  }

  reset(reason: Error) {
    this.worker?.terminate()
    this.worker = null
    for (const p of this.pending.values()) {
      clearTimeout(p.timer)
      p.reject(reason)
    }
    this.pending.clear()
  }

  send<T>(job: JobInput, restart: boolean): Promise<T> {
    const earlier = this.pending.get(job.kind)
    if (earlier) {
      if (restart) this.reset(new Superseded())
      else {
        this.pending.delete(job.kind)
        clearTimeout(earlier.timer)
        earlier.reject(new Superseded())
      }
    }
    this.worker ??= this.start()
    const token = ++this.token
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(
        () => this.reset(new Error('The analysis ran past its time limit and was stopped. Try a shorter pattern.')),
        LIMIT_MS,
      )
      this.pending.set(job.kind, { token, resolve: resolve as (v: never) => void, reject, timer })
      this.worker!.postMessage({ ...job, token } as Job)
    })
  }
}

const main = new Lane()
const quick = new Lane()

export const analyzePattern = (source: string, flags: string) => main.send<View>({ kind: 'analyze', source, flags }, true)
export const tryPattern = (source: string, flags: string, inputs: string[]) => quick.send<TryView[]>({ kind: 'try', source, flags, inputs }, false)
export const checkRewrite = (source: string, flags: string, rewrite: string) => quick.send<CheckView>({ kind: 'check', source, flags, rewrite }, false)
