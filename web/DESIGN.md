---
name: Snag
description: Catch slow regular expressions before they reach production.
colors:
  process-yellow: "#ffe500"
  yellow-tint: "#fff7b3"
  key-black: "#231f20"
  key-70: "#5c5856"
  key-60: "#6e6a68"
  rule: "#d9d7d6"
  rule-light: "#ecebea"
  paper: "#ffffff"
  process-magenta: "#e6007e"
  magenta-ink: "#b8006a"
  magenta-tint: "#fde6f2"
  process-cyan: "#009fe3"
  cyan-ink: "#006c9c"
  cyan-tint: "#e3f4fc"
  verdict-exponential: "#e30613"
  verdict-polynomial: "#f39200"
  verdict-safe: "#00843d"
typography:
  display:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 3.6vw, 3.25rem)"
    fontWeight: 900
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  pattern:
    fontFamily: "ui-monospace, SFMono-Regular, Cascadia Mono, Menlo, Consolas, monospace"
    fontSize: "1.625rem"
    fontWeight: 500
    lineHeight: 2.1
    letterSpacing: "0em"
  headline:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-small:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
  note:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  cell:
    fontFamily: "ui-monospace, SFMono-Regular, Cascadia Mono, Menlo, Consolas, monospace"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1
  stamp:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 800
rounded:
  none: "0px"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  s-7: "48px"
  cell: "1.5rem"
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.key-black}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "40px"
  button-hover:
    backgroundColor: "{colors.yellow-tint}"
  button-bar:
    backgroundColor: "transparent"
    textColor: "{colors.key-black}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "40px"
  button-bar-hover:
    backgroundColor: "{colors.paper}"
  button-ink:
    backgroundColor: "{colors.key-black}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "40px"
  button-ink-hover:
    backgroundColor: "{colors.key-70}"
  button-cyan:
    backgroundColor: "{colors.cyan-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "40px"
  button-cyan-hover:
    backgroundColor: "{colors.key-black}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.key-black}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
    height: "40px"
  panel:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "{spacing.s-5}"
  verdict-exponential:
    backgroundColor: "{colors.verdict-exponential}"
    textColor: "{colors.paper}"
    typography: "{typography.display}"
    padding: "16px 24px"
  verdict-polynomial:
    backgroundColor: "{colors.verdict-polynomial}"
    textColor: "{colors.key-black}"
    typography: "{typography.display}"
    padding: "16px 24px"
  verdict-safe:
    backgroundColor: "{colors.verdict-safe}"
    textColor: "{colors.paper}"
    typography: "{typography.display}"
    padding: "16px 24px"
  stamp-proven:
    backgroundColor: "{colors.cyan-ink}"
    textColor: "{colors.paper}"
    typography: "{typography.stamp}"
    padding: "3px 8px"
  stamp-tested:
    backgroundColor: "{colors.key-black}"
    textColor: "{colors.paper}"
    typography: "{typography.stamp}"
    padding: "3px 8px"
  stamp-differs:
    backgroundColor: "{colors.verdict-exponential}"
    textColor: "{colors.paper}"
    typography: "{typography.stamp}"
    padding: "3px 8px"
  stamp-slow:
    backgroundColor: "{colors.magenta-ink}"
    textColor: "{colors.paper}"
    typography: "{typography.stamp}"
    padding: "3px 8px"
  stamp-unknown:
    backgroundColor: "{colors.key-70}"
    textColor: "{colors.paper}"
    typography: "{typography.stamp}"
    padding: "3px 8px"
  rewrite-code:
    backgroundColor: "{colors.cyan-tint}"
    textColor: "{colors.key-black}"
    padding: "8px 12px"
  tab-active:
    backgroundColor: "{colors.yellow-tint}"
    textColor: "{colors.key-black}"
    typography: "{typography.label}"
    height: "46px"
---

# Design System: Snag

## Overview

**Creative North Star: "The Puzzle Book in Four Inks"**

Snag is printed like a puzzle magazine: a process-yellow masthead, a bright white page, black line work at one pixel, and the remaining process inks given jobs. Magenta is the solver's pencil. It marks the attack, the blamed parts of the pattern, the route through the search maze and the measured curve. Cyan is the way through. It marks the rewrite, its route and its proof. The verdict inks are process mixes (red, orange, green) and appear only where a verdict or a check result is being stated.

The page is dense and working. Everything sits in square, ruled boxes on white, separated by 24px gutters, and the content inside each box is the evidence itself: characters in fixed cells, a maze drawn from the engine's actual moves, a curve from counted runs, and stamps on checked rewrites. Nothing floats, glows or fades in. Depth comes from rules and ink fills, never from shadow.

Libre Franklin carries every word, with its black weight kept for the verdict and the wordmark. Anything the user typed or the engine reads (the pattern, inputs, attack strings, rewrites) is set in the system monospace with ligatures off.

**Key Characteristics:**
- Process-yellow shell bar, white page, 1px key-black rules around every container.
- Magenta for the attempt, cyan for the way through; the two never swap roles.
- The verdict is a full slab of its ink with paper type.
- Characters are held in fixed, bordered cells wherever a string is evidence.
- Square corners and flat surfaces throughout.

## Colors

Four process inks on white paper, with key black doing the line work and the type.

### Primary
- **Process Yellow** (process-yellow): the shell. Fills the sticky top bar, the maze's current-position head, and the pattern character the maze is currently reading. Never used as a text color.
- **Yellow Tint** (yellow-tint): the soft yellow of hover states, the scrubber caption, the selected tab, the shared-link note and the capture-groups warning.

### Secondary
- **Process Magenta** (process-magenta): the solver's pencil. Blame bands under the pattern's characters, the pump bracket under the attack string, the drawn maze route for the original pattern, the curve line and dots, the selected "Original" segment.
- **Magenta Ink** (magenta-ink): the text-safe magenta. Blamed characters, mark numbers (P1, P2), pump characters and their label, attack text in the specimen table, the "Still slow" stamp.
- **Magenta Tint** (magenta-tint): text selection and the citation chip fill in Explain.

### Tertiary
- **Process Cyan** (process-cyan): the way through. The rewrite's maze route and the border of the rewrite code box.
- **Cyan Ink** (cyan-ink): the text-safe cyan. The "Copy rewrite" button, the "Proven equal" stamp, the selected "Rewrite" segment and the scrubber accent while tracing the rewrite.
- **Cyan Tint** (cyan-tint): the fill of the rewrite code box.

### Verdict inks
- **Exponential Red** (verdict-exponential): the exponential verdict slab, the "Differs" stamp, the strike through a differing rewrite, error text, the error border on the pattern field, heavy step counts in the test table.
- **Polynomial Orange** (verdict-polynomial): the polynomial verdict slab only. Carries key-black type, not white.
- **Safe Green** (verdict-safe): the safe verdict slab and "Match" results in the test table.

### Neutral
- **Key Black** (key-black): all body type, every 1px rule, control borders, the attack string's suffix cell fill, the ink button, the "Tested equal" stamp, the maze cells and walls, the focus ring.
- **Key 70** (key-70): secondary text: status lines, notes, ledes, legends, captions in the specimen table.
- **Key 60** (key-60): placeholders, disabled text, muted "(empty)" markers, the scrollbar thumb.
- **Rule** (rule): quiet dividers inside a container (menu items, table rows, the check form's top edge, tab separators) and disabled control borders.
- **Rule Light** (rule-light): maze lanes, curve gridlines, inline code fill in ledes, the scrollbar track.
- **Paper** (paper): the page and every container fill; the type color on ink fills.

### Named Rules

**The Two Pencils Rule.** Magenta is always the engine's attempt or the thing to blame; cyan is always the fix or its route. A new surface that shows an attack uses magenta, one that shows a remedy uses cyan, and neither borrows the other.

**The Verdict Ink Rule.** Red, orange and green appear only where a verdict or check outcome is being stated (the verdict slab, stamps, results, errors). They are never decoration.

**The Ink Pairs Rule.** Process inks that cannot carry small text on white (process magenta, process cyan) have an ink partner (magenta-ink, cyan-ink) for text and small fills. Use the process ink for lines, bands and large fills; use the ink partner for type and labels.

## Typography

**Display Font:** Libre Franklin (with system-ui, sans-serif), self-hosted at 400, 500, 600, 800 and 900.
**Body Font:** Libre Franklin.
**Label/Mono Font:** the system monospace stack (ui-monospace, SFMono-Regular, Cascadia Mono, Menlo, Consolas), ligatures off.

**Character:** a sturdy American grotesque with a true black weight, the kind used for puzzle titles and answers, beside a plain monospace that makes every character of a pattern countable. Numbers are tabular everywhere.

### Hierarchy
- **Display** (900, clamp 2.25rem to 3.25rem, 0.95, -0.035em): the verdict word only, set on its ink slab, balanced wrap.
- **Pattern** (mono 500, 1.625rem, line-height 2.1; 1.25rem under 760px): the pattern field. The tall line-height leaves room for stacked blame bands below and mark numbers above each line.
- **Headline** (900, 1.5rem, -0.02em): the wordmark in the top bar.
- **Title** (800, 1.25rem, -0.01em): panel headings (Search maze, Measured cost, Fix).
- **Body** (400, 1rem, 1.5): running text; ledes cap at 68ch, the verdict sentence at 34ch (500, 1.0625rem).
- **Body Small** (400, 0.9375rem): rewrite reasoning, the mark key, tab body text, inputs.
- **Label** (700, 0.9375rem): field labels, "Attack string", tab names, menu titles. Sentence case, no tracking.
- **Note** (400, 0.875rem): status lines, panel notes, the move counter, tables, footer.
- **Cell** (mono 500, 1.0625rem, line-height 1): characters inside attack-string cells.
- **Stamp** (800, 0.8125rem): stamp labels. Mark numbers on the pattern use 800 at 0.6875rem.

### Named Rules

**The Black Weight Rule.** Weight 900 belongs to the verdict word and the wordmark. Panel titles stop at 800.

**The Countable Characters Rule.** Any string that is evidence (pattern, attack, rewrite, test input, maze header) is monospace with ligatures off, and where its length matters it is held in fixed bordered cells.

## Layout

A single page with a sticky top bar (min 60px) over a centered column that caps at 1360px, padded 24px on the sides and 48px at the bottom. The order is fixed: pattern field full width, then the verdict row, then the work area.

The verdict row is one bordered box split 5 to 7: the ink slab on the left, the attack string and its cost on the right, divided by a 1px rule. The work area is a 7 to 5 grid with a 24px gap: the search maze, curve and notes in the wider column; Fix and the Test inputs / Share / Explain tabs in the narrower one. Panels inside each column stack with 24px between them.

Spacing follows a 4px base scale (4, 8, 12, 16, 24, 32, 48). Panels pad 24px; controls sit 8px apart; stacked content inside a panel is 12px apart.

At 980px and below the work area becomes one column and the top bar tagline is hidden. At 760px and below the verdict row stacks (slab on top, attack below a top rule), panel and page padding drop to 16px, top-bar button icons are hidden, the pattern drops to 1.25rem, the scrubber slider takes its own full-width row, and the time column of the specimen table is hidden.

## Elevation & Depth

Snag is flat. There are no drop shadows, no glows and no blurred surfaces. Depth is told by line and ink: a 1px key-black rule around every container, a full ink fill for the verdict and stamps, and the yellow bar over white. The sticky top bar is separated by its bottom rule alone. The one inset shadow in the build (1px exponential red inside the pattern field on a parse error) is used to double the border weight, not to lift anything.

### Named Rules

**The Printed Page Rule.** If a surface needs to read as separate, give it a rule or an ink fill. Never a shadow.

## Shapes

Every container, control, cell and stamp has square corners (0px radius). Rules are 1px key black for structure and 1px rule grey for subdivisions; heavier strokes are reserved for drawing: the 3px active-tab underline, the 2px pump bracket, 2px maze walls, the 3px drawn route. The only round forms are data marks inside figures: the maze head (a yellow dot with a 2px black ring) and the curve's measurement dots, hollow when a run hit the step limit. Adjacent character cells share borders (each overlaps the previous by 1px) so a string reads as one ruled strip.

## Components

### Buttons
Flat, ruled and plain, like the answer box on a puzzle page.
- **Shape:** square (0px), 1px key-black border, 40px tall, 16px side padding, Libre Franklin 600 at 0.9375rem. A small variant is 32px at 0.875rem; icon buttons are 36px square.
- **Default:** paper fill, key-black text. Hover fills yellow-tint.
- **Bar:** the top-bar variant, transparent on yellow; hover fills paper.
- **Ink:** key-black fill, paper text, for Share and Explain actions; hover lightens to key-70.
- **Cyan:** cyan-ink fill, for copying the rewrite only; hover turns key black.
- **Quiet:** borderless underlined text, for secondary actions (copy the attack, delete a share).
- **Focus:** a 2px key-black outline offset 2px, shared by every focusable element.
- **Disabled:** key-60 text and rule-grey border; the ink variant drops to a rule-light fill.
- **Icons:** 14 to 16px Lucide line icons, always beside a text label except on the maze's play and step buttons, which carry aria labels.

### Pattern field (signature)
The pattern at display size with the blame drawn on its own characters. A transparent textarea sits over a mirror that lays text out identically. The mirror paints one solid magenta band (4px high) per blamed span under the characters it covers, stacking each further mark 6px lower, and sets a numbered mark (P1, P2, in magenta-ink at 800) above the first character of each span. Blamed characters also turn magenta-ink at 700, so the blame does not rely on color alone. The character the maze is currently reading is backed in process yellow. A parse error turns the border exponential red. Under the field, a one-line key repeats each mark with its source text and the characters both parts can match.

### Verdict slab (signature)
The verdict word (Display) and one sentence on a full flood of the verdict ink: red with paper type for exponential, orange with key-black type for polynomial, green with paper type for safe. Beside it, separated by a 1px rule, the attack string sits in fixed bordered cells: prefix cells plain, the pumped part in magenta-ink with a 2px magenta bracket underneath and a mono label ("aa × n"), the suffix cell filled key black. The cost line names "about one second of CPU at N characters" in bold.

### Search maze (signature)
The engine's search drawn as a maze. The scrubber row (play, previous, range slider, next, move counter) sits above the figure, followed by a yellow-tint caption that narrates the current move. Inside a ruled, scrollable box (max 460px tall), the input characters run across the top in bordered cells; below them, one row per move descends. The route steps right across a cell for each character taken, runs back left on each back-up, and a 2px black wall stands at each position where the engine hit a dead end, one vertical bar per dead-end position spanning the rows where it happened. The traversed route is 3px in magenta (cyan when tracing the rewrite); the untraversed remainder is a 1px black line; the head is a yellow dot. A two-part segmented control switches between Original and Rewrite, each showing its step count; the selected half fills magenta or cyan-ink.

### Stamps
Square, solid-ink labels with paper type (Stamp style, 3px by 8px padding), set beside the rewrite they judge, never rotated. Proven equal is cyan-ink, Tested equal is key black, Differs is exponential red, Still slow is magenta-ink, Not compared is key-70. Results stay on the page; a rewrite stamped Differs or Still slow keeps its code struck through in 2px exponential red on a plain paper box, with the counterexample beneath.

### Rewrite code box
The rewrite in mono 600 at 1.0625rem on cyan-tint with a 1px process-cyan border, stamp to its right (stacked above on phones), followed by the proof sentence in 600 and the reasoning in key-70.

### Panels
- **Corner Style:** square.
- **Background:** paper.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px key black.
- **Internal Padding:** 24px (16px on phones); contents stacked 12px apart. The panel head pairs a Title with a right-aligned control or note.

### Inputs / Fields
- **Style:** paper fill, 1px key-black border, square, 40px minimum height, 8px by 12px padding, 0.9375rem. Pattern-like inputs are mono; titles and keys are sans.
- **Focus:** the shared 2px key-black outline.
- **Error:** an exponential-red message in 600 below the field.

### Tabs
An equal-width row under a 1px key-black rule, 46px tall, labels in Label style. The selected tab fills yellow-tint and carries a 3px key-black underline; siblings are split by 1px rule-grey lines.

### Navigation
The top bar is the only navigation: the wordmark (a square maze glyph drawn in SVG beside "Snag" in Headline style), a key-70 tagline on wide screens, and Examples, Share and Explain as bar buttons on the right. Examples opens a ruled paper menu (max 30rem) where each item lists a title, its pattern in magenta-ink mono and its story; items hover to yellow-tint.

### Tables
The specimen table (attack at each measured length beside its steps) and the test-input table share one style: 0.875rem, 700 headers over a 1px key-black rule, 1px rule-grey row lines, 4px by 8px cell padding, numbers right-aligned and unwrapped.

### Motion
Transitions are limited to background and color on controls and the verdict's dim while analysis reruns (opacity 0.6), at 140ms on cubic-bezier(0.16, 1, 0.3, 1). The maze plays by stepping the scrubber (8 to 60ms per move, 160ms per move under reduced motion). Reduced motion cuts all transitions.

## Do's and Don'ts

### Do:
- **Do** put a 1px key-black rule around every container and control, and keep corners square.
- **Do** use magenta for the attack, the blame and the original route, and cyan for the rewrite, its route and its proof.
- **Do** set the verdict as a full ink slab: paper type on red and green, key-black type on orange.
- **Do** hold evidence strings in monospace with ligatures off, in fixed bordered cells when their length matters.
- **Do** pair every color signal with a second cue: weight and numbered marks for blame, words on every stamp, a strike for a differing rewrite.
- **Do** use the 4px spacing scale (4, 8, 12, 16, 24, 32, 48) and 24px between panels.
- **Do** keep check results on the page as stamps once they are made.

### Don't:
- **Don't** use drop shadows, glows or elevation of any kind; separate with rules and ink fills.
- **Don't** round containers, controls, cells or stamps. Round shapes are for data marks in figures only.
- **Don't** use visible gradients. The blame bands are drawn with single-color gradient layers as a drawing technique; they read as solid bars.
- **Don't** use red, orange or green outside a verdict, a check result or an error.
- **Don't** set small text in process magenta or process cyan; use magenta-ink and cyan-ink.
- **Don't** use weight 900 outside the verdict word and the wordmark.
- **Don't** rotate stamps or style them as rubber-stamp textures; they are square solid labels.
