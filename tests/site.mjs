// Exercise the static project subdirectory including the standalone demo.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const base = process.env.BASE_URL || 'http://127.0.0.1:4247/MafiaHost/'
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
const issues = []
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(60000)
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url())
  })
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(base))
      issues.push('External request ' + r.url())
  })
  page.on('websocket', () => issues.push('Unexpected socket'))
  await page.addInitScript(() => {
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = () => {
        throw Error('Unexpected device request')
      }
  })
  const at = (selector) => page.locator(selector)
  for (const lang of ['uk', 'en']) {
    await page.goto(base + (lang === 'uk' ? '' : 'en/'))
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await at('html').getAttribute('lang'), lang)
    assert.equal(await at('.platforms a').count(), 4)
    for (const width of [320, 360, 390, 430, 600, 640, 768, 820, 1024, 1031, 1100, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 850 })
      const result = await page.evaluate(() => {
        const errors = []
        if (document.documentElement.scrollWidth > innerWidth) errors.push('Horizontal overflow')
        for (const e of document.querySelectorAll(
          'button, a, h1, h2, h3, .bar, .meta, .headline, form',
        )) {
          if (
            e.offsetWidth &&
            e.scrollWidth > e.clientWidth + 2 &&
            !e.matches('.skip,.visually-hidden,.card,.zoom')
          )
            errors.push(e.className || e.textContent.slice(0, 32))
        }
        const rect = (s) => document.querySelector(s).getBoundingClientRect()
        for (const [a, b] of [
          ['.brand', '.lang'],
          ['.hero .btn.primary', '.hero .btn.dark'],
          ['.trailer', '.hero .actions a:last-child'],
          ['.trailer', '.meta'],
          ['.headline h2', '#draw'],
        ]) {
          const x = rect(a),
            y = rect(b)
          if (x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top)
            errors.push(a + ' intersects ' + b)
        }
        return errors
      })
      assert.deepEqual(result, [], lang + ' width ' + width + ' ' + result.join(', '))
    }
    console.log(lang + ' layout OK')
    await at('.card').first().hover()
    assert.notEqual(
      await at('.card')
        .first()
        .evaluate((el) => getComputedStyle(el).transform),
      'none',
    )
    await at('#draw').click()
    const role = await at('.bio h3').innerText()
    await at('.bio button').click()
    assert.notEqual(await at('.bio h3').innerText(), role)
    await page.keyboard.press('Escape')
    await at('dialog').waitFor({ state: 'hidden' })
    for (const btn of await at('.card').all()) {
      await btn.click()
      assert.equal(await at('.bio h3').innerText(), await btn.locator('b').innerText())
      await at('.close').click()
    }
    await at('.trailer').click()
    await at('video').waitFor()
    await page.waitForFunction(() => document.querySelector('video').readyState > 0)
    const seconds = await at('video').evaluate((v) => v.duration)
    assert(Math.abs(seconds - 30) < 0.2, 'Trailer duration ' + seconds)
    await at('.close').click()
    for (const btn of await at('.chapters button').all()) {
      await btn.click()
      assert.equal(await at('#rules .screens .zoom:visible').count(), 1)
    }
    await at('.chapters button').nth(2).click()
    await at('.chapters a:visible').click()
    await at('.demo-nav').waitFor()
    assert.equal(await at('.demo-chapter select').inputValue(), 'vote')
    await at('.demo-close').click()
    await at('.themes').waitFor()
    for (const button of await at('.themes button').all()) {
      await button.click()
      assert.equal(await at('#theme').textContent(), await button.textContent())
      assert.equal(await at('[name=theme]').inputValue(), await button.getAttribute('data-theme'))
    }
    for (const btn of await at('.platform-switch button').all()) await btn.click()
    await at('.platform-switch button').first().click()
    for (const btn of await at('.zoom:visible').all()) {
      await btn.click()
      await at('dialog > img').evaluate((img) => img.decode())
      await page.keyboard.press('Escape')
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await at('#toggle').click()
    await at('nav a[href="#themes"]').click()
    assert.equal(await at('nav').isVisible(), false)
    await at('button[data-theme="midnight"]').click()
    await at('select[name=seats]').selectOption('10')
    await at('select[name=layout]').selectOption('standard')
    await at('form button').click()
    await at('.demo-nav').waitFor()
    for (const [id, val] of Object.entries({ size: '10', layout: 'standard', theme: 'midnight' })) {
      assert.equal(await at('.demo-' + id + ' select').inputValue(), val)
    }
    assert.equal(await at('.demo-chapter select').inputValue(), 'lobby')
    await at('.demo-next').click()
    assert.equal(await at('.demo-chapter select').inputValue(), 'deal')
    await at('.demo-close').click()
    await at('h1').waitFor()
    assert.equal(await at('html').getAttribute('lang'), lang)
    console.log(lang + ' interactions OK')
  }
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
