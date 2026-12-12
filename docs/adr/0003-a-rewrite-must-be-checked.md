# 0003: A rewrite must be checked

## Context

The standard fixes for slow patterns (collapse a repeat inside a repeat, unroll a loop, merge neighbouring loops) are easy to get subtly wrong. The obvious rewrite of `^(\w+\s?)*$` as `^\w+(\s\w+)*\s?$` is fast, and it also stops matching the empty string. A tool that hands out a rewrite without checking it moves the bug from performance to correctness.

## Decision

A suggested rewrite is offered only when two checks agree (`core/src/rewrite.ts`, `core/src/equiv.ts`):

1. The same analysis as the original calls it safe.
2. An equivalence check finds no input where the two disagree.

The equivalence check is a proof when both patterns are anchored at both ends and use no other assertion: Snag builds both automata, splits the alphabet into classes no transition distinguishes, and searches the product of the two subset automata for a state where one accepts and the other does not. It either finds the shortest such string or shows there is none.

When a pattern uses lookaround, backreferences or is not anchored at both ends, where the match position matters as well, the check compares the two on about 4,000 generated strings and the page says "tested", not "proven". The same applies to rewrites the user types.

The page also says when a rewrite removes or renumbers capture groups, because code that reads `match[1]` would break even when the matched strings are the same.

## Consequences

- Some slow patterns get no suggestion. For `a*a*b` the merged `a*b` is still quadratic when unanchored, so nothing is offered rather than something only less bad.
- Rules can be eager because the checks gate them; adding a rule cannot make Snag suggest a wrong rewrite, only an unhelpful one.
