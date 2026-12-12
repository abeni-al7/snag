# 0001: Count steps, do not time

## Context

The usual way to show that a regex is slow is to run it with a timeout and report how long it took. Timings depend on the machine, the engine version and whatever else the machine is doing, and a timeout says only "more than this". A verdict built on timings cannot say whether a curve is quadratic or exponential, and a test built on them is flaky.

## Decision

Snag runs patterns on its own backtracking matcher (`core/src/vm.ts`). It compiles the pattern to a small program and executes it the way V8's irregexp, PCRE, Java and Python do: take the preferred branch, remember the alternative, back up on failure. Each instruction executed is one step. Runs stop at a step limit, and a run that stops says so.

The matcher must agree with the engine it models, so the tests run a set of patterns through both and compare match positions. That set covers lookaround, backreferences, lazy loops, the `i`, `m` and `u` flags, and empty loop iterations (ECMAScript ends a loop pass that matched nothing).

## Consequences

- Step counts are the same on every machine and in CI, so a curve can be fitted and a test can assert a ratio.
- "About one second" in the report converts steps at 10^8 per second. That is a rough figure and the page says so; the curve's shape is the evidence, not the seconds.
- Engine optimisations that skip work (V8 skips start positions after a leading `^` and so does Snag; some engines memoise) are not all modelled. Where Snag over-counts, the verdict can say a pattern is slow on an engine that has a fix for that shape. V8, which runs Node and Chrome, backtracks on these shapes by default; its linear-time engine is behind a flag.
