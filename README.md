# Snag

Catch slow regular expressions before they reach production.

Paste a JavaScript regex. Snag says whether an input can make it slow (safe, polynomial with its degree, or exponential), gives the attack string, marks the parts of the pattern to blame and the characters they share, and shows the cost measured on a backtracking engine that counts its steps. A search maze steps through the engine doubling back. Where a standard fix applies, Snag suggests a rewrite and checks it: the same analysis must call it safe, and an equivalence check must agree, as a proof when both patterns are anchored at both ends and as a test over a few thousand strings otherwise. A rewrite that looks right but is not, like `^\w+(\s\w+)*\s?$` for `^(\w+\s?)*$`, is caught with the string where it differs.

**Live:** https://snag-regex.vercel.app (open an example or paste your own; patterns stay in the tab)

![Snag on the textbook exponential pattern](docs/media/snag-demo.gif)

## Examples

| Pattern | Verdict | Rewrite |
| --- | --- | --- |
| `^(\w+\s?)*$` | exponential | `^(?:\w+(?:\s\w+)*\s?)?$`, proven equal |
| `^(\d+)*\.\d+$` | exponential | `^\d*\.\d+$`, proven equal |
| `\s+$` (the shape behind Stack Overflow's 2016 outage) | quadratic | `(?<!\s)\s+$`, tested equal |
| `.*.*=.*` (the core of Cloudflare's 2019 rule) | cubic | none offered; nothing standard is both safe and equal |
| `^\d{4}-\d{2}-\d{2}$` | safe | |

## Use it

In the browser: type a pattern and flags. The verdict, maze, curve and fix update as you type. Test inputs show match and step count together. Share makes a 30-day link; Explain asks Gemini with your own key.

In CI:

```sh
node core/src/cli.ts check '^(\w+\s?)*$'                     # exit 1 if polynomial or worse
node core/src/cli.ts scan src/ --fail-on exponential         # regex literals and RegExp calls in JS/TS
node core/src/cli.ts check '/\s+$/' --format json
```

## Run it locally

```sh
npm install
npm test                       # core and web tests
cd server && go test ./...     # share server
cd server && go run ./cmd/snag-api     # in-memory store on :8797
cd web && npm run dev          # http://localhost:5187
```

## How it is built

- `core/`: TypeScript, no dependencies. A regex parser, a backtracking matcher that counts steps and agrees with V8 on match positions, a search of the pattern's automaton for exponential and polynomial ambiguity, measured verdicts, rewrites with an equivalence check, a source scanner and the CLI.
- `web/`: React and Vite, analysis in a Web Worker. The design is a puzzle magazine in four process inks: yellow shell, magenta for the solver's pencil, cyan for the way through.
- `server/`: Go and Neon Postgres. Stores shared results for 30 days behind an origin check, body limit, rate limits and a hashed delete key.

[Architecture](docs/ARCHITECTURE.md), [decision records](docs/adr/), [deploying](docs/DEPLOY.md).

Verdicts model JavaScript's engine. Other backtracking engines are slow on the same shapes, but details differ; see the architecture notes.
