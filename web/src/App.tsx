import { BookOpenText, ChevronDown, Link2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EXAMPLES, splitLiteral, toSharedView, type SharedResult } from './lib/core.ts'
import { analyzePattern, PatternError, Superseded } from './lib/analyzer.ts'
import { expiry, num } from './lib/format.ts'
import { load, sharedIdFromPath } from './lib/share.ts'
import type { View } from './lib/view.ts'
import { Curve } from './components/Curve.tsx'
import { Fix } from './components/Fix.tsx'
import { Maze } from './components/Maze.tsx'
import { ExplainPanel, SharePanel, TryPanel } from './components/Panels.tsx'
import { MarkKey, PatternField, type Mark } from './components/Pattern.tsx'
import { Verdict } from './components/Verdict.tsx'

type Tab = 'try' | 'share' | 'explain'

function initial(): { source: string; flags: string } {
  const q = new URLSearchParams(location.search)
  const ex = EXAMPLES.find((e) => e.id === q.get('example'))
  if (ex) return { source: ex.source, flags: ex.flags }
  if (q.has('p')) return { source: q.get('p') ?? '', flags: q.get('f') ?? '' }
  return { source: EXAMPLES[0]!.source, flags: EXAMPLES[0]!.flags }
}

export function App() {
  const start = useMemo(initial, [])
  const [source, setSource] = useState(start.source)
  const [flags, setFlags] = useState(start.flags)
  const [view, setView] = useState<View | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; at?: number } | null>(null)
  const [active, setActive] = useState<[number, number] | null>(null)
  const [tab, setTab] = useState<Tab>('try')
  const [menu, setMenu] = useState(false)
  const [shared, setShared] = useState<{ id: string; doc: SharedResult; expiresAt: string } | null>(null)
  const [sharedError, setSharedError] = useState('')
  const tabsRef = useRef<HTMLElement>(null)
  const sharedId = useMemo(() => sharedIdFromPath(location.pathname), [])

  // A shared link loads its pattern and analyses it again here.
  useEffect(() => {
    if (!sharedId) return
    load(sharedId)
      .then(({ result, expiresAt }) => {
        setShared({ id: sharedId, doc: result, expiresAt })
        setSource(result.source)
        setFlags(result.flags)
      })
      .catch((e: Error) => setSharedError(e.message))
  }, [sharedId])

  useEffect(() => {
    if (!source) {
      setView(null)
      setError(null)
      return
    }
    setBusy(true)
    const t = window.setTimeout(() => {
      const { source: s, flags: f } = splitLiteral(source, flags)
      analyzePattern(s, f)
        .then((v) => {
          setView(v)
          setError(null)
          setBusy(false)
        })
        .catch((e: Error) => {
          if (e instanceof Superseded) return
          setError({ message: e.message, at: e instanceof PatternError ? e.at : undefined })
          setBusy(false)
        })
    }, 220)
    return () => clearTimeout(t)
  }, [source, flags])

  // Keep the address shareable without a server: ?p=pattern&f=flags.
  useEffect(() => {
    if (sharedId) return
    const q = new URLSearchParams()
    if (source) q.set('p', source)
    if (flags) q.set('f', flags)
    history.replaceState(null, '', q.size ? `/?${q}` : '/')
  }, [source, flags, sharedId])

  const finding = view?.findings[0]
  const marks: Mark[] = useMemo(() => (finding ? finding.spans.map((span, i) => ({ span, label: `P${i + 1}` })) : []), [finding])

  // Marks are drawn on the text being edited; hide them while it differs from what was analysed.
  const visibleMarks = view && view.source === splitLiteral(source, flags).source ? marks : []

  const onMazeActive = useCallback((span: readonly [number, number] | null, which: 'original' | 'rewrite') => setActive(which === 'original' && span ? [span[0], span[1]] : null), [])

  const openTab = (t: Tab) => {
    setTab(t)
    requestAnimationFrame(() => {
      tabsRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      tabsRef.current?.querySelector<HTMLElement>(`#tab-${t}`)?.focus()
    })
  }

  const pickExample = (id: string) => {
    const ex = EXAMPLES.find((e) => e.id === id)!
    setSource(ex.source)
    setFlags(ex.flags)
    setMenu(false)
  }

  const example = EXAMPLES.find((e) => e.source === source && e.flags === flags)
  const status = busy ? 'Analysing…' : view ? `Analysed in ${num(view.ms)} ms, in this tab.${view.approximate ? ' Lookaround or backreferences are modelled approximately.' : ''}` : 'Type or paste a JavaScript pattern.'

  return (
    <div className="app">
      <header className="topbar">
        <a className="wordmark" href="/" aria-label="Snag, home">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
            <path d="M3 3h20v20H3z" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M3 9h8v8H7M17 3v6h-4M23 15h-8v8" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </svg>
          <span>Snag</span>
        </a>
        <span className="topbar-tag">Catch slow regular expressions before they reach production</span>
        <nav className="topbar-actions" aria-label="Page actions">
          <div className="menu-wrap">
            <button type="button" className="btn btn-bar" aria-expanded={menu} aria-controls="examples" onClick={() => setMenu((m) => !m)}>
              Examples
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {menu && (
              <ul id="examples" className="menu">
                {EXAMPLES.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => pickExample(e.id)}>
                      <b>{e.title}</b>
                      <code>{e.source.length > 44 ? `${e.source.slice(0, 44)}…` : e.source}</code>
                      <span>{e.story}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="btn btn-bar" onClick={() => openTab('share')} disabled={!view}>
            <Link2 size={16} aria-hidden="true" />
            Share
          </button>
          <button type="button" className="btn btn-bar" onClick={() => openTab('explain')} disabled={!view}>
            <BookOpenText size={16} aria-hidden="true" />
            Explain
          </button>
        </nav>
      </header>

      <main className="page">
        {(shared || sharedError) && (
          <p className={`shared-note${sharedError ? ' is-error' : ''}`}>
            {sharedError
              ? sharedError
              : `Shared result${shared!.doc.title ? `: ${shared!.doc.title}` : ''}. The link expires on ${expiry(shared!.expiresAt)}. Analysed again in your browser${view && view.verdict !== shared!.doc.verdict && view.source === shared!.doc.source ? `; this version of Snag says ${view.verdict}, the link said ${shared!.doc.verdict}` : ''}.`}
          </p>
        )}

        <section className="pattern-block" aria-label="Pattern">
          <PatternField source={source} flags={flags} onSource={setSource} onFlags={setFlags} status={status} error={error} marks={error ? [] : visibleMarks} active={error ? null : active} />
          {view && !error && <MarkKey source={view.source} marks={marks} overlap={finding?.overlap ?? null} search={finding?.search ?? false} />}
          {example && <p className="example-story">Example: {example.story}</p>}
        </section>

        {view && !error && (
          <>
            <Verdict verdict={view.verdict} finding={finding} busy={busy} />
            <div className="work">
              <div className="work-main">
                {view.trace && <Maze source={view.source} rewriteSource={view.rewrite?.source ?? null} trace={view.trace} rewriteTrace={view.rewriteTrace} onActive={onMazeActive} />}
                {finding && <Curve f={finding} />}
                {view.notes.length > 0 && (
                  <ul className="notes">
                    {view.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>
              <aside className="work-side">
                <Fix source={view.source} flags={view.flags} rewrite={view.rewrite} verdict={view.verdict} />
                <section className="panel tabs-panel" ref={tabsRef} aria-label="Test, share and explain">
                  <div className="tabs" role="tablist">
                    {(['try', 'share', 'explain'] as const).map((t) => (
                      <button key={t} id={`tab-${t}`} role="tab" aria-selected={tab === t} aria-controls={`pane-${t}`} className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>
                        {t === 'try' ? 'Test inputs' : t === 'share' ? 'Share' : 'Explain'}
                      </button>
                    ))}
                  </div>
                  <div id={`pane-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
                    {tab === 'try' && <TryPanel source={view.source} flags={view.flags} valid={!error} />}
                    {tab === 'share' && <SharePanel sharedId={shared?.id ?? null} makeDoc={(title) => toSharedView(view, title)} />}
                    {tab === 'explain' && <ExplainPanel view={view} onMark={(n) => flashMark(marks[n - 1], setActive)} />}
                  </div>
                </section>
              </aside>
            </div>
          </>
        )}
      </main>
      <footer className="foot">
        <p>
          Snag counts the steps a backtracking engine such as V8, PCRE, Java or Python takes. Patterns stay in this tab unless you share or explain them.
        </p>
      </footer>
    </div>
  )
}

function flashMark(mark: Mark | undefined, set: (s: [number, number] | null) => void) {
  if (!mark) return
  set(mark.span)
  window.setTimeout(() => set(null), 1400)
}
