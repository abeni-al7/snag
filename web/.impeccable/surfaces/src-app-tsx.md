---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Snag web app

Scope: the single page at web/src/App.tsx. Mode: Operate. Audience: developers writing or reviewing a regex, security engineers triaging a ReDoS report, maintainers with an advisory. Job: know in under a minute whether a pattern can be made slow, why, and get a fix that is checked. Content: the pattern with its blame marked, the verdict and attack string, the measured curve, the step-through trace, the checked rewrite, the user's own test inputs, share and explain. Constraints: the pattern never leaves the tab unless shared or explained; examples labelled with their story; "proven" and "tested" never blurred.

Owner away ("continue without stopping"); direction taken from the roll unattended, no decision page served.

## Direction contract

THESIS: A backtracking engine is a solver in a maze, and a slow pattern is a maze full of identical dead ends. Snag draws the engine's search as a puzzle-book maze and marks the fix as the maze with one way through. Refuses the category default: a dark regex tester with coloured match highlighting.

OWN-WORLD: A puzzle magazine printed in four process inks. Process-yellow shell bar with black type; bright white page; black line work at one device pixel; process magenta as the solver's pencil (the attack, the blame marks on the pattern, the route); process cyan as the way through (the rewrite and its route). Verdict inks are process mixes: red (M+Y) exponential, orange polynomial, green (C+Y) safe. Libre Franklin throughout, its black weight for verdicts and figures; system monospace for patterns and inputs. Square corners, no shadows, no gradients.

STORY: The developer pastes a pattern (or opens an example), reads the verdict and the attack string, sees the blamed parts marked on the pattern, scrubs the maze to watch the engine double back, checks the curve, copies the rewrite stamped PROVEN or TESTED, tries their own inputs, and shares or explains.

FIRST VIEWPORT: Yellow top bar: wordmark, Examples, Share, Explain. Under it, full width, the pattern field at display size in mono with flags, blamed spans underlined in magenta with numbered marks. Verdict row: verdict word in its ink, one sentence, the attack string in fixed character cells with the pumped part bracketed, "about one second at N characters". Below, left 7 of 12 columns: the search maze (signature) with its scrubber, then the curve. Right 5: Fix (rewrite, stamp, copy), Try inputs, Share/Explain tabs. Primary action: edit the pattern; analysis reruns as you type.

FORM: Maze puzzle book, candidate 7 of 7, seed:5b0ccd00b40743cf. Signature move: the search maze, the backtracking trace drawn as a maze route with input characters across the top in fixed cells, the route stepping right on each match and doubling back on each backtrack, scrubbed with a slider. Raises: characters held in fixed cells (from the split-flap concourse); check results stamp onto the fix and never vanish, a differing rewrite stays struck with its counterexample (from the ticket wallet); one form at many sizes, the attack set at each measured length beside its steps (from the bitmap specimen); every rule a one-pixel hairline (from the centre-rail setting). Transit diagram stays a competitive alternate.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
