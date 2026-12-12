// Records the demo video from a running site:
//   node scripts/record-demo.mjs [url] [out-dir]
// Writes a .webm; docs/media holds the mp4 and gif made from it with ffmpeg.

import { chromium } from 'playwright'

const url = (process.argv[2] ?? 'https://snag-regex.vercel.app/').replace(/\/$/, '')
const out = process.argv[3] ?? 'demo-out'
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
  recordVideo: { dir: out, size: { width: 1440, height: 900 } },
})
const page = await context.newPage()
await page.goto(url + '/?p=' + encodeURIComponent('^[a-z]+$'))
await page.evaluate(() => document.fonts.ready)
await page.locator('.verdict:not(.is-busy)').waitFor({ timeout: 20000 })
await pause(1500)

// Type the textbook pattern, one character at a time, the way a developer would.
const field = page.getByRole('textbox', { name: 'Pattern' })
await field.fill('')
await field.pressSequentially('^(\\w+\\s?)*$', { delay: 110 })
await page.locator('.ink-exp').waitFor({ timeout: 20000 })
await pause(3400)

// Watch the engine double back in the maze.
await page.evaluate(() => window.scrollTo({ top: 560, behavior: 'smooth' }))
await pause(1200)
await page.getByRole('button', { name: 'Play the search' }).click()
await pause(5200)
await page.getByRole('tab', { name: /Rewrite/ }).click()
await pause(2400)

// The measured curve.
await page.evaluate(() => window.scrollTo({ top: 1080, behavior: 'smooth' }))
await pause(3000)

// A plausible hand-written fix is caught on the empty string.
await page.evaluate(() => window.scrollTo({ top: 560, behavior: 'smooth' }))
await pause(1000)
await page.locator('.check-form input').pressSequentially('^\\w+(\\s\\w+)*\\s?$', { delay: 50 })
await page.getByRole('button', { name: 'Check', exact: true }).click()
await page.locator('.checks li').waitFor()
await pause(3200)

// The Stack Overflow shape: quadratic, fixed with a lookbehind.
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
await page.getByRole('button', { name: 'Examples' }).click()
await pause(1600)
await page.getByRole('button', { name: /Trailing whitespace/ }).click()
await page.locator('.ink-poly').waitFor({ timeout: 20000 })
await pause(3600)

await context.close()
await browser.close()
console.log(`video written to ${out}`)
