// An instrumented backtracking matcher. It compiles the tree to a small
// program and runs it the way backtracking engines (V8's irregexp, PCRE, Java,
// Python's re) do: try the preferred branch, back up on failure. Every
// instruction executed is one step, so cost is counted, not timed.

import type { CharSet } from './charset.ts'
import { WORD } from './charset.ts'
import type { Node, Regex, Span } from './parse.ts'

type Inst =
  | { op: 'char'; set: CharSet; span: Span }
  | { op: 'split'; first: number; second: number; span: Span }
  | { op: 'jmp'; to: number; span: Span }
  | { op: 'save'; slot: number; span: Span }
  | { op: 'mark'; reg: number; span: Span }
  | { op: 'progress'; reg: number; span: Span }
  | { op: 'assert'; kind: 'start' | 'end' | 'word' | 'notword'; span: Span }
  | { op: 'look'; prog: Program; behind: boolean; negate: boolean; span: Span }
  | { op: 'backref'; group: number; span: Span }
  | { op: 'match'; span: Span }

export interface Program {
  code: Inst[]
  slots: number
  regs: number
}

export class TooLarge extends Error {
  override name = 'TooLarge'
}

const MAX_PROGRAM = 20_000

export function compile(re: Regex): Program {
  const code: Inst[] = []
  let regs = 0
  const emit = (i: Inst) => {
    if (code.length >= MAX_PROGRAM) throw new TooLarge('The pattern expands to too many steps to check (counted repeats are expanded).')
    code.push(i)
    return code.length - 1
  }
  const gen = (n: Node): void => {
    switch (n.type) {
      case 'char':
        emit({ op: 'char', set: n.set, span: n.span })
        return
      case 'seq':
        for (const x of n.items) gen(x)
        return
      case 'alt': {
        const jumps: number[] = []
        n.options.forEach((o, k) => {
          if (k < n.options.length - 1) {
            const split = emit({ op: 'split', first: 0, second: 0, span: n.span })
            ;(code[split] as { first: number }).first = code.length
            gen(o)
            jumps.push(emit({ op: 'jmp', to: 0, span: n.span }))
            ;(code[split] as { second: number }).second = code.length
          } else gen(o)
        })
        for (const j of jumps) (code[j] as { to: number }).to = code.length
        return
      }
      case 'group':
        if (n.index !== null) emit({ op: 'save', slot: n.index * 2, span: n.span })
        gen(n.body)
        if (n.index !== null) emit({ op: 'save', slot: n.index * 2 + 1, span: n.span })
        return
      case 'assert':
        emit({ op: 'assert', kind: n.kind, span: n.span })
        return
      case 'backref':
        emit({ op: 'backref', group: n.index, span: n.span })
        return
      case 'look': {
        const sub = compile({ ...re, ast: n.body })
        emit({ op: 'look', prog: sub, behind: n.behind, negate: n.negate, span: n.span })
        return
      }
      case 'repeat': {
        const { min, max, greedy, body, span } = n
        if (min > 1000 || (max !== Infinity && max > 1000)) throw new TooLarge('Counted repeats above 1000 are not expanded.')
        for (let k = 0; k < min; k++) gen(body)
        if (max === Infinity) {
          // L: split body, out; body: mark; <body>; progress; jmp L
          const reg = regs++
          const l = emit({ op: 'split', first: 0, second: 0, span })
          const bodyStart = code.length
          emit({ op: 'mark', reg, span })
          gen(body)
          emit({ op: 'progress', reg, span })
          emit({ op: 'jmp', to: l, span })
          const out = code.length
          Object.assign(code[l]!, greedy ? { first: bodyStart, second: out } : { first: out, second: bodyStart })
        } else {
          const splits: number[] = []
          for (let k = min; k < max; k++) {
            const s = emit({ op: 'split', first: 0, second: 0, span })
            splits.push(s)
            const bodyStart = code.length
            gen(body)
            Object.assign(code[s]!, greedy ? { first: bodyStart } : { second: bodyStart })
          }
          const out = code.length
          for (const s of splits) Object.assign(code[s]!, greedy ? { second: out } : { first: out })
        }
        return
      }
    }
  }
  gen(re.ast)
  emit({ op: 'match', span: [re.source.length, re.source.length] })
  return { code, slots: (re.groups + 1) * 2, regs }
}

export interface TraceEvent {
  /** Source span of the instruction. */
  span: Span
  pos: number
  kind: 'try' | 'fail' | 'back' | 'match'
}

export interface RunResult {
  matched: boolean
  /** Index range of the first match, when there is one. */
  match: [number, number] | null
  steps: number
  /** True when the step limit stopped the run before an answer. */
  gaveUp: boolean
}

export interface RunOptions {
  maxSteps?: number
  /** Records up to this many events for the step-through view. */
  trace?: TraceEvent[]
  traceLimit?: number
}

interface Ctx {
  input: number[]
  flags: Regex['flags']
  steps: number
  max: number
  trace?: TraceEvent[]
  traceLimit: number
}

class GiveUp extends Error {}

const isWord = (c: number | undefined) => c !== undefined && WORD.has(c)
const isLine = (c: number | undefined) => c === 10 || c === 13 || c === 0x2028 || c === 0x2029

/** Runs prog from pos. Returns the end position of a match, or -1. caps is updated on success. */
function exec(prog: Program, ctx: Ctx, start: number, caps: number[], endAt = -1): number {
  const regs = new Array<number>(prog.regs).fill(-1)
  // Backtrack stack: [kind, a, b]. kind 0 = resume at pc a, pos b; 1 = restore cap a to b; 2 = restore reg a to b.
  const stack: number[] = []
  let pc = 0
  let pos = start
  const { input, flags } = ctx
  const rec = (kind: TraceEvent['kind'], span: Span, p: number) => {
    if (ctx.trace && ctx.trace.length < ctx.traceLimit) ctx.trace.push({ span, pos: p, kind })
  }
  for (;;) {
    if (++ctx.steps > ctx.max) throw new GiveUp()
    const inst = prog.code[pc]!
    let ok = true
    switch (inst.op) {
      case 'char': {
        const c = input[pos]
        if (c !== undefined && inst.set.has(c)) {
          rec('try', inst.span, pos)
          pos++
          pc++
        } else {
          rec('fail', inst.span, pos)
          ok = false
        }
        break
      }
      case 'split':
        stack.push(0, inst.second, pos)
        pc = inst.first
        break
      case 'jmp':
        pc = inst.to
        break
      case 'save':
        stack.push(1, inst.slot, caps[inst.slot]!)
        caps[inst.slot] = pos
        pc++
        break
      case 'mark':
        stack.push(2, inst.reg, regs[inst.reg]!)
        regs[inst.reg] = pos
        pc++
        break
      case 'progress':
        // An iteration that matched nothing ends the loop, as ECMAScript requires.
        if (regs[inst.reg] === pos) ok = false
        else pc++
        break
      case 'assert': {
        const before = input[pos - 1]
        const here = input[pos]
        if (inst.kind === 'start') ok = pos === 0 || (flags.multiline && isLine(before))
        else if (inst.kind === 'end') ok = pos === input.length || (flags.multiline && isLine(here))
        else {
          const boundary = isWord(before) !== isWord(here)
          ok = inst.kind === 'word' ? boundary : !boundary
        }
        if (ok) pc++
        break
      }
      case 'look': {
        let found = false
        if (inst.behind) {
          for (let k = pos; k >= 0 && !found; k--) found = exec(inst.prog, ctx, k, caps.slice(), pos) === pos
        } else found = exec(inst.prog, ctx, pos, caps.slice()) >= 0
        ok = found !== inst.negate
        if (ok) pc++
        break
      }
      case 'backref': {
        const a = caps[inst.group * 2]!
        const b = caps[inst.group * 2 + 1]!
        if (a < 0 || b < 0) {
          pc++
          break
        }
        const len = b - a
        for (let k = 0; k < len; k++) {
          const x = input[a + k]
          const y = input[pos + k]
          if (x !== y && !(flags.ignoreCase && y !== undefined && String.fromCodePoint(x!).toLowerCase() === String.fromCodePoint(y).toLowerCase())) {
            ok = false
            break
          }
        }
        if (ok) {
          pos += len
          pc++
        }
        break
      }
      case 'match':
        if (endAt >= 0 && pos !== endAt) {
          ok = false
          break
        }
        rec('match', inst.span, pos)
        caps[0] = start
        caps[1] = pos
        return pos
    }
    if (ok) continue
    // Back up to the most recent choice, undoing captures on the way.
    for (;;) {
      if (!stack.length) return -1
      const b = stack.pop()!
      const a = stack.pop()!
      const kind = stack.pop()!
      if (kind === 1) caps[a] = b
      else if (kind === 2) regs[a] = b
      else {
        pc = a
        pos = b
        rec('back', prog.code[pc]!.span, pos)
        break
      }
    }
  }
}

export function codePoints(s: string, unicode: boolean): number[] {
  if (unicode) return [...s].map((c) => c.codePointAt(0)!)
  const out: number[] = []
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i))
  return out
}

/** Whether a match must start at 0: a leading ^ without the m flag. Engines skip the other start positions then. */
export function anchoredAtStart(re: Regex): boolean {
  if (re.flags.multiline) return false
  let n = re.ast
  for (;;) {
    if (n.type === 'assert') return n.kind === 'start'
    if (n.type === 'seq' && n.items.length) n = n.items[0]!
    else if (n.type === 'group') n = n.body
    else if (n.type === 'alt') return n.options.every((o) => anchoredAtStart({ ...re, ast: o }))
    else return false
  }
}

/** Converts a code point index to the UTF-16 offset JavaScript reports. */
function utf16(input: number[], index: number, re: Regex): number {
  if (!re.flags.unicode) return index
  let off = 0
  for (let k = 0; k < index; k++) off += input[k]! > 0xffff ? 2 : 1
  return off
}

/** RegExp.prototype.test semantics: try each start position in turn, counting every step. */
export function run(prog: Program, re: Regex, text: string, opts: RunOptions = {}): RunResult {
  const ctx: Ctx = { input: codePoints(text, re.flags.unicode), flags: re.flags, steps: 0, max: opts.maxSteps ?? 5_000_000, trace: opts.trace, traceLimit: opts.traceLimit ?? 4000 }
  const last = anchoredAtStart(re) ? 0 : ctx.input.length
  try {
    for (let start = 0; start <= last; start++) {
      const caps = new Array<number>(prog.slots).fill(-1)
      const end = exec(prog, ctx, start, caps)
      if (end >= 0) return { matched: true, match: [utf16(ctx.input, start, re), utf16(ctx.input, end, re)], steps: ctx.steps, gaveUp: false }
    }
    return { matched: false, match: null, steps: ctx.steps, gaveUp: false }
  } catch (e) {
    if (e instanceof GiveUp) return { matched: false, match: null, steps: ctx.max, gaveUp: true }
    throw e
  }
}
