# 0002: Find with automata, prove by running

## Context

There are two ways to decide whether a regex can blow up. Static analysis of its automaton finds the ambiguity that causes it, but approximates lookaround and backreferences and can report a blowup that the engine's search order never reaches. Fuzzing finds real slow inputs but misses the narrow ones and cannot say why they are slow.

## Decision

Snag does both, in order. It builds a position automaton from the pattern, keeping parallel edges, because two loops that can read the same character are two edges and that multiplicity is what a backtracking engine pays for (`core/src/nfa.ts`). For patterns without a leading `^`, it adds a loop in front that stands for the engine retrying at every start position: that loop is what makes `\s+$` quadratic.

From the automaton it looks for:

- exponential ambiguity: a state that returns to itself along two different paths reading the same string, found as a cycle through a diagonal and an off-diagonal pair in the pair automaton;
- polynomial ambiguity: two loops p and q with a string that loops on p, leads from p to q and loops on q, found in the triple automaton.

Each candidate gives an attack: a prefix that reaches the loop, the pump string and a suffix chosen to make the match fail late. The candidate becomes a finding only if the counting matcher (0001) measures growth on that attack. Growth is read from the runs that finished: a run stopped at the limit reports the limit, not its cost.

## Consequences

- No finding without a measured curve, so false positives from the approximation stay out of the verdict.
- A pattern whose blowup the search does not reach is reported safe. The search is bounded (pair and triple automata have state limits) and the page notes when a limit was hit.
- Lookaround, backreferences and Unicode property classes are approximated in the automaton. The page says so when a pattern uses them.
