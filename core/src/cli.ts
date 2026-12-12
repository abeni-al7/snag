#!/usr/bin/env node
// snag check '<pattern>' [--flags u] [--format text|json] [--fail-on exponential|polynomial|never]
// snag scan <path...> [--format text|json] [--fail-on exponential|polynomial|never]
// Exit codes: 0 nothing at or above --fail-on, 1 something was, 2 usage or input error.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { RegexError, splitLiteral } from './parse.ts'
import { report, textReport, type Report } from './report.ts'
import { scanSource } from './scan.ts'
import { toShared } from './share.ts'

const USAGE = `usage:
  snag check '<pattern>' [--flags imsu] [--format text|json] [--fail-on exponential|polynomial|never]
  snag scan <file-or-dir...> [--format text|json] [--fail-on exponential|polynomial|never]

  A pattern may also be written as a literal: snag check '/^(a+)+$/i'`

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', 'vendor'])
const EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx'])
const MAX_FILE = 2 * 1024 * 1024

type FailOn = 'exponential' | 'polynomial' | 'never'

function usage(message: string): never {
  process.stderr.write(`snag: ${message}\n\n${USAGE}\n`)
  process.exit(2)
}

function options(args: string[]) {
  const rest: string[] = []
  const opts = { flags: '', format: 'text', failOn: 'polynomial' as FailOn }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    const value = () => args[++i] ?? usage(`${a} needs a value`)
    if (a === '--flags') opts.flags = value()
    else if (a === '--format') opts.format = value()
    else if (a === '--fail-on') opts.failOn = value() as FailOn
    else if (a === '-h' || a === '--help') {
      process.stdout.write(USAGE + '\n')
      process.exit(0)
    } else if (a.startsWith('--')) usage(`unknown option ${a}`)
    else rest.push(a)
  }
  if (!['text', 'json'].includes(opts.format)) usage('--format is text or json')
  if (!['exponential', 'polynomial', 'never'].includes(opts.failOn)) usage('--fail-on is exponential, polynomial or never')
  return { rest, opts }
}

const fails = (r: Report, failOn: FailOn) =>
  failOn !== 'never' && (r.analysis.verdict === 'exponential' || (failOn === 'polynomial' && r.analysis.verdict === 'polynomial'))

/** Relative to the working directory when the file is under it. */
function shortPath(file: string): string {
  const rel = relative(process.cwd(), file)
  return rel && !rel.startsWith('..') ? rel : file
}

function files(paths: string[]): string[] {
  const out: string[] = []
  const visit = (p: string) => {
    const st = statSync(p, { throwIfNoEntry: false })
    if (!st) usage(`no such file or directory: ${p}`)
    if (st.isDirectory()) {
      for (const e of readdirSync(p).sort()) if (!SKIP_DIRS.has(e)) visit(join(p, e))
    } else if (st.isFile() && EXTENSIONS.has(extname(p)) && st.size <= MAX_FILE) out.push(p)
  }
  for (const p of paths) visit(p)
  return out
}

function main(argv: string[]) {
  const [command, ...args] = argv
  const { rest, opts } = options(args)
  if (command === 'check') {
    if (rest.length !== 1) usage('check takes one pattern')
    const { source, flags } = splitLiteral(rest[0]!, opts.flags)
    let r: Report
    try {
      r = report(source, flags)
    } catch (e) {
      if (e instanceof RegexError) usage(`not a valid regular expression: ${e.message}`)
      throw e
    }
    process.stdout.write((opts.format === 'json' ? JSON.stringify(toShared(r, ''), null, 2) : textReport(r)) + '\n')
    process.exit(fails(r, opts.failOn) ? 1 : 0)
  }
  if (command === 'scan') {
    if (!rest.length) usage('scan needs a file or directory')
    const results: { file: string; line: number; column: number; report: Report }[] = []
    let failed = false
    for (const file of files(rest)) {
      for (const found of scanSource(readFileSync(file, 'utf8'))) {
        let r: Report
        try {
          r = report(found.source, found.flags)
        } catch {
          continue
        }
        if (r.analysis.verdict === 'safe') continue
        failed ||= fails(r, opts.failOn)
        results.push({ file: shortPath(file), line: found.line, column: found.column, report: r })
      }
    }
    if (opts.format === 'json') {
      process.stdout.write(JSON.stringify(results.map((x) => ({ file: x.file, line: x.line, column: x.column, ...toShared(x.report, '') })), null, 2) + '\n')
    } else if (!results.length) process.stdout.write('No slow patterns found.\n')
    else process.stdout.write(results.map((x) => textReport(x.report, `${x.file}:${x.line}:${x.column}`)).join('\n\n') + '\n')
    process.exit(failed ? 1 : 0)
  }
  usage(command ? `unknown command ${command}` : 'no command')
}

main(process.argv.slice(2))
