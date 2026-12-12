# 0004: Analysis in the browser

## Context

Patterns come from code, sometimes private code, and from validation rules that reveal what a system accepts. A worst-case analysis can take a second or two of CPU. Running it on a server means sending patterns away and paying for CPU that an attacker could burn on purpose with patterns designed to be slow to analyse.

## Decision

Analysis runs in the page, in a Web Worker so the tab stays responsive, and in the CLI. Both use `core`. Every search has a bound: a 2,000 character pattern limit, state limits for each automaton, a step limit for each run and a limit on how many candidates are measured. The worker can be stopped and restarted when the user edits the pattern mid-analysis.

The server stores only what a user chooses to share (0005).

## Consequences

- A pattern never leaves the browser unless the user shares it or asks for an explanation.
- A pathological pattern costs the user's own tab, bounded by the limits, and nobody else's.
- The CLI gives CI the same verdicts as the page, because it is the same code.
