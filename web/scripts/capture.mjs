// Captures the states the finish review looks at:
//   node scripts/capture.mjs [url] [out-dir]

import { chromium } from 'playwright'

const url = (process.argv[2] ?? 'http://localhost:5187/').replace(/\/$/, '')
const out = process.argv[3] ?? '../.impeccable/review'
const errors = []
const browser = await chromium.launch()

async function page(width, height, path = '/') {
  const p = await browser.newPage({ viewport: { width, height } })
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await p.goto(url + path)
  await p.evaluate(() => document.fonts.ready)
  await p.locator('.verdict:not(.is-busy)').waitFor({ timeout: 20000 })
  await p.locator('.try-table:not(.is-running) tbody tr').first().waitFor({ timeout: 20000 }).catch(() => {})
  await p.waitForTimeout(300)
  return p
}

const d = await page(1440, 900, '/?example=words')
await d.screenshot({ path: `${out}/desktop.png` })
await d.screenshot({ path: `${out}/desktop-full.png`, fullPage: true })
// Scrub to a back-up step so the active part of the pattern shows.
const slider = d.locator('.scrub input[type=range]')
const max = Number(await slider.getAttribute('max'))
await slider.fill(String(Math.round(max * 0.45)))
await d.waitForTimeout(150)
await d.locator('.maze-panel').screenshot({ path: `${out}/desktop-maze-scrub.png` })
await d.evaluate(() => window.scrollTo(0, 0)); await d.locator('.pattern-block').screenshot({ path: `${out}/desktop-pattern-active.png` })
await d.getByRole('tab', { name: /Rewrite/ }).click()
await d.waitForTimeout(150)
await d.locator('.maze-panel').screenshot({ path: `${out}/desktop-maze-rewrite.png` })
await d.locator('.check-form input').fill('^\\w+(\\s\\w+)*\\s?$')
await d.getByRole('button', { name: 'Check', exact: true }).click()
await d.locator('.checks li').waitFor()
await d.locator('.fix-panel').screenshot({ path: `${out}/desktop-fix-check.png` })
await d.getByRole('button', { name: 'Share' }).first().click()
await d.waitForTimeout(400)
await d.screenshot({ path: `${out}/desktop-share.png` })
await d.getByRole('tab', { name: 'Explain' }).click()
await d.waitForTimeout(150)
await d.locator('.tabs-panel').screenshot({ path: `${out}/desktop-explain.png` })
await d.evaluate(() => window.scrollTo(0, 0))
await d.getByRole('button', { name: 'Examples' }).click()
await d.waitForTimeout(100)
await d.screenshot({ path: `${out}/desktop-examples.png` })

const t = await page(1440, 900, '/?example=trim')
await t.screenshot({ path: `${out}/desktop-quadratic.png` })
const s = await page(1440, 900, '/?example=date')
await s.screenshot({ path: `${out}/desktop-safe.png`, fullPage: true })
const n = await page(1440, 900, '/?example=waf')
await n.screenshot({ path: `${out}/desktop-nofix.png`, fullPage: true })

const e = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await e.goto(url + '/?p=' + encodeURIComponent('(a+'))
await e.locator('.pattern-status.is-error').waitFor({ timeout: 10000 })
await e.screenshot({ path: `${out}/desktop-error.png` })

const tab = await page(1024, 800, '/?example=words')
await tab.screenshot({ path: `${out}/tablet.png`, fullPage: true })

const m = await page(390, 844, '/?example=words')
await m.screenshot({ path: `${out}/mobile.png` })
await m.screenshot({ path: `${out}/mobile-full.png`, fullPage: true })
const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const me = await page(390, 844, '/?example=email')
await me.screenshot({ path: `${out}/mobile-email.png` })

await browser.close()
console.log(JSON.stringify({ errors, mobileOverflow: overflow }))
