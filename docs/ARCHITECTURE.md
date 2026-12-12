# Architecture

Snag tells you whether a regular expression can be made slow, shows the input that does it and the part of the pattern to blame, and checks a fix. Analysis runs in the browser or in the CLI. A small server stores shared results so a link can go in an issue.

```
pattern ─► parse.ts ─┬─► nfa.ts ──► analyze.ts ──► candidates (prefix, pump, suffix)
 + flags   tree with │   position    pair / triple            │
           spans     │   automaton   automaton search         ▼
                     └─► vm.ts ◄──────────────────── measured on the counting matcher
                         counting                             │
                         matcher                              ▼
                                       verdict, attack, spans, curve ─► rewrite.ts ─► equiv.ts
                                                                         rules        proof or test
                                       report.ts ─► page / CLI / share.ts ─► POST /api/results (Go, Neon)
```

## Parts

**core** (TypeScript, no dependencies). The page and the CLI run the same code.

- `parse.ts` reads JavaScript regex syntax and flags, keeping each node's source span for highlighting. The engine's own `RegExp` constructor is asked first, so syntax errors carry the engine's message.
- `charset.ts` holds character sets as sorted ranges, with case folding for `i` and the `\d \w \s` classes.
- `vm.ts` compiles the tree to a program and runs it with backtracking, counting every instruction as a step (adr/0001). It follows `RegExp.prototype.exec`: start positions in order, captures, lookaround, backreferences, lazy loops and the rule that ends a loop pass that matched nothing. It can record a trace for the step-through view.
- `nfa.ts` builds the position automaton with parallel edges kept, and holds Tarjan's algorithm for strongly connected components.
- `analyze.ts` searches the automaton for exponential and polynomial ambiguity, turns each hit into an attack, measures it on `vm.ts` at growing sizes and classifies the curve (adr/0002).
- `rewrite.ts` proposes standard rewrites and keeps one only if it is safe and `equiv.ts` finds no input where it differs (adr/0003).
- `report.ts` puts it together and writes the text report; `share.ts` builds and checks the shared document; `scan.ts` finds regex literals and `RegExp` calls in JavaScript and TypeScript files.
- `cli.ts` is `snag check` and `snag scan`, with `--fail-on` for CI.

**web** (React, Vite). Analysis runs in a Web Worker. Explain calls Gemini with the user's key.

**server** (Go, standard library plus pgx). Three routes: create, read and delete a shared result. Same design as the other projects in this repository: a delete key returned once and stored hashed, an origin allow-list, a body limit, per-address rate limits and a 30-day expiry.

## Decisions

1. [Count steps, do not time](adr/0001-count-steps-do-not-time.md)
2. [Find with automata, prove by running](adr/0002-find-with-automata-prove-by-running.md)
3. [A rewrite must be checked](adr/0003-a-rewrite-must-be-checked.md)
4. [Analysis in the browser](adr/0004-analysis-in-the-browser.md)
5. [Sharing and Explain](adr/0005-sharing-and-explain.md)
6. [Schema owner and app role](adr/0006-schema-owner-and-app-role.md)

## Limits

- Patterns: 2,000 characters. Counted repeats above 1,000 are not expanded.
- Automata: 1,500 positions; 120,000 pairs for the exponential search; 30,000 triples per polynomial search; 40,000 subset pairs for the equivalence proof.
- Runs: 3,000,000 steps per measurement. At most 6 candidates are measured per pattern.
- Shared results: 64 KB body, 6 findings, 40 samples per finding, 30 days.

## What it does not do

- It models JavaScript. Other engines differ in places (possessive quantifiers, atomic groups, memoisation in some versions of Ruby and .NET). The shapes it reports are slow in all the common backtracking engines, but a verdict is about JavaScript.
- `v`-flag set operations are read as `u`.
- A pattern built at run time is invisible to `snag scan`.
