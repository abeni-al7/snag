# Product

<!-- impeccable:product-schema 1 -->

> Inferred from the owner's brief ("use the default choices"; the owner is away and asked for the work to continue without them); no interview was run. Facts marked (inferred) are open to correction.

## Platform

web

## Stack

delegated: a TypeScript core package (regex parser, counting backtracking matcher, automaton ambiguity search, measured verdicts, checked rewrites, source scanner) that runs in the browser (in a Web Worker), in a Node CLI and in tests. React + Vite frontend, static. A small Go API stores shared results for 30 days in Neon Postgres. Gemini is called from the browser with the user's own key.

## Users

Developers who write or review a regular expression in a pull request, security engineers triaging a ReDoS report or a scanner finding, and maintainers who received an advisory against their package. They know what a regex is; most have heard of catastrophic backtracking but could not say why a given pattern has it. (inferred)

## Product Purpose

Snag decides whether a regex can be made slow (safe, polynomial with its degree, or exponential), gives the input that does it, highlights the part of the pattern to blame and the characters both parts can take, shows the measured curve of steps against input length, steps through the backtracking, and offers a rewrite that is checked to be safe and to match the same strings. Success: in under a minute a developer knows whether their pattern is a risk, why, and has a replacement they can trust.

## Positioning

Linters flag "nested quantifiers" by shape and miss or over-report. Research checkers (rescue, recheck, regexploit) print an attack string and stop. Online regex testers show matches, not cost. Snag measures the cost, explains it on the pattern itself, and checks the fix.

## Operating Context

A browser tab beside a pull request or an advisory on a laptop. The pattern is pasted from code. A shared link goes into an issue or a security report. In CI the same check runs as `snag scan src/ --fail-on exponential`.

## Capabilities and Constraints

- Patterns up to 2,000 characters in JavaScript syntax, analysed in the page in about a second.
- The pattern never leaves the tab unless the user shares it or asks for an explanation.
- Verdicts come with measured evidence; "proven" and "tested" are distinguished for rewrites.
- Built-in examples are real incident shapes, labelled with their story.
- AI is optional and uses the user's own Gemini key.

## Evidence on Hand

No users or testimonials. Behaviour is fixed by tests: the counting matcher agrees with V8 on match positions; `^(\w+\s?)*$` is exponential with the rewrite `^(?:\w+(?:\s\w+)*\s?)?$` proven equal; `\s+$` is quadratic; the plausible rewrite `^\w+(\s\w+)*\s?$` is caught differing on the empty string.

## Product Principles

1. The verdict leads, with its evidence beside it, never alone.
2. Blame lands on the pattern's own characters.
3. Measured, not guessed: every number comes from a counted run.
4. Never hand out an unchecked fix, and say how it was checked.

## Accessibility & Inclusion

WCAG 2.2 AA. Charts have text equivalents (a table of samples). Highlights in the pattern do not rely on colour alone (underline and marks). Reduced motion respected. Keyboard reachable, including the trace scrubber.
