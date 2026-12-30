// Run against a local Pages build to refresh the real game stills in both guides.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.BASE_URL || 'http://127.0.0.1:4247/MafiaHost/'
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined })
const errors = []
mkdirSync('docs/themes', { recursive: true })
mkdirSync('docs/guide', { recursive: true })
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 810 }, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  page.on('request', (r) => {
    if (!r.url().startsWith(base) && r.url().startsWith('http')) errors.push(r.url())
  })
  page.on('websocket', () => errors.push('Unexpected socket'))
  await page.goto(base + 'demo/?lang=uk')
  const nav = page.locator('.demo-nav')
  await nav.waitFor()
  const set = (field, value) =>
    nav.locator('.demo-' + field + ' select').selectOption(String(value), { force: true })
  const next = () => nav.locator('.demo-next').evaluate((e) => e.click())
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({
    content: '.demo-nav{display:none!important}.demo{grid-template-rows:100%!important}',
  })
  async function go(chapter, view = 0, theme = 'noir') {
    await set('view', view)
    await set('theme', theme)
    await set('chapter', chapter)
  }
  async function shot(name) {
    await page.waitForTimeout(1400)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((i) => i.decode()))
    })
    await page.screenshot({ path: 'docs/' + name + '.jpg', quality: 90, animations: 'disabled' })
    console.log(name)
  }
  await go('day')
  await shot('guide/day')
  await go('speech', 1)
  await page.locator('.tile[data-seat="2"]').evaluate((e) => e.click())
  await shot('demo-player')
  await go('wake')
  await shot('demo-host')
  await go('results', -1)
  await shot('guide/vote')
  await go('sheriff', 1, 'midnight')
  await page.locator('.tile[data-seat="4"]').evaluate((e) => e.click())
  await shot('guide/check')
  await go('meet', -1, 'club')
  await next()
  await next()
  await shot('guide/intro')
  await go('discussion', -1)
  for (const t of ['noir', 'newyear', 'halloween', 'midnight', 'deco', 'club', 'lebiga']) {
    await set('theme', t)
    await page.locator('.table[data-theme="' + t + '"]').waitFor()
    await shot('themes/' + t)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
