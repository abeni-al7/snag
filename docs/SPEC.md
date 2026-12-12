# Snag spec

## The problem

A regular expression like `^(\w+\s?)*$` looks harmless and passes every test, then a 40-character input with a bad last character takes a backtracking engine (JavaScript, Python, Java, .NET, Ruby, PCRE) seconds or years. That is ReDoS: Cloudflare's 2019 outage, Stack Overflow's 2016 outage and a long list of npm advisories came from one regex each. Linters flag "nested quantifiers" by pattern, which misses many real cases and flags safe ones. The academic checkers that prove it (rescue, recheck, regexploit) are libraries or CLIs that print an attack string and stop; none shows a developer why it blows up or whether their fix worked.

## What Snag does

Paste a regex (JavaScript syntax and flags). Everything runs in the browser.

1. **Verdict:** safe, polynomial (with degree, for example quadratic) or exponential, with the attack string that proves it.
2. **Proof, measured:** Snag runs the regex on its own instrumented backtracking matcher, which counts steps instead of timing, on attack strings of growing length, and plots steps against length. Exponential curves double per pumped character; polynomial ones fit a power. No timeouts and no guessing.
3. **Where:** the part of the pattern responsible is highlighted (the two quantifiers that can match the same text, or the quantifier inside a quantifier), with the character both can take.
4. **Why, step by step:** a scrubber over the matcher's trace for a short attack string, showing which branch it tries and where it backs up.
5. **Fix:** a suggested rewrite where a standard one applies (collapse a quantifier inside a quantifier, unroll a loop whose parts overlap, merge adjacent overlapping quantifiers). Every rewrite, suggested or typed by the user, is checked twice: the same analysis must call it safe, and an equivalence check must agree. When both patterns are anchored at both ends and use no other assertions, the check is a proof over the two automata: it shows they match exactly the same strings or gives a string where they differ. Otherwise (lookaround, backreferences, unanchored patterns, where the match position matters too) it compares the two on a few thousand generated strings and says that is what it did.
6. **Test inputs:** the user's own strings run through the instrumented matcher with step counts, so a match/no-match check and a cost check happen together.
7. **Explain** (optional, user's Gemini key) and **share** (the pattern and verdict, 30 days).

## CLI

`snag check '<pattern>' --flags u` and `snag scan src/` (finds regex literals in JS/TS files) with `--fail-on exponential|polynomial` for CI.

## Done means

A developer pastes `^(\w+\s?)*$`, sees "exponential" within a second, the attack string, a curve that doubles per character, the `\w+` and the outer `*` highlighted as the cause, a rewrite like `^(?:\w+(?:\s\w+)*\s?)?$` proven safe and proven to match the same strings, and can paste that into their code.
