# 0005: Sharing and Explain

## Context

A link is the way to put a finding in an issue or a security report. An explanation in plain words helps someone who has never heard of ReDoS. Both send data out of the tab, which 0004 avoids by default.

## Decision

Sharing stores the pattern, its flags, the verdict, the attack parts, the highlighted spans, the measured samples and the rewrite with its check result, plus an optional title. It does not store the user's test inputs. The server checks the document against the same limits as `core/src/share.ts` (`server/internal/api/result.go`), rejects unknown fields and stores its own encoding. A fixture written by core and read by the Go tests keeps the two in step. Links last 30 days; the creator gets a delete key once and the server stores its SHA-256 hash.

Explain sends the pattern, the verdict, the attack and the cause to Gemini with the user's own key, from the browser. The key stays in the tab's storage. The prompt asks for an explanation that cites the highlighted parts, and the page shows which parts it cited.

## Consequences

- A shared link shows the pattern. The share panel says so before the user confirms.
- Snag runs no model and holds no key, so it has no model bill and no key to leak.
