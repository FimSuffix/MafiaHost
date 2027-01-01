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
    await at('#another-card').click()
    assert.equal(await at('.bio h3').innerText(), role)
    await at('#next-role').click()
    assert.notEqual(await at('.bio h3').innerText(), role)
    await page.keyboard.press('Escape')
    await at('dialog').waitFor({ state: 'hidden' })
    const expected = { mafia: 16, sheriff: 14, don: 15, doctor: 14, escort: 14, maniac: 13, civil: 23 }
    const names = await at('.deck .card b').allTextContents()
    const allCards = new Set()
    for (const btn of await at('.card').all()) {
      await btn.click()
      const id = await btn.getAttribute('data-role')
      const count = expected[id]
      assert.equal(await at('.bio h3').innerText(), await btn.locator('b').innerText())
      const seen = await at('.bio').evaluate((modal, count) => {
        const card = () => {
          const { theme, cell } = modal.querySelector('.portrait').dataset
          return [
            theme,
            cell,
            modal.querySelector('h3').textContent,
            modal.querySelector('.variants b').textContent,
          ]
        }
        const list = [card()]
        for (let n = 0; n < count; n++) {
          modal.querySelector('#another-card').click()
          list.push(card())
        }
        return list
      }, count)
      assert.deepEqual(seen.pop(), seen[0])
      assert.equal(new Set(seen.map((c) => c[0])).size, 7)
      for (const [i, [theme, cell, name, position]] of seen.entries()) {
        assert.equal(name, seen[0][2])
        assert.equal(position, i + 1 + ' / ' + count)
        assert.ok(!allCards.has(theme + '-' + cell))
        allCards.add(theme + '-' + cell)
      }
      await at('.close').click()
    }
    assert.equal(allCards.size, 109)
    await at('.card').first().click()
    for (const width of [320, 390, 620, 821, 1150]) {
      await page.setViewportSize({ width, height: 790 })
      for (const name of names) {
        assert.equal(await at('.bio h3').textContent(), name)
        assert.ok(
          await at('.browse').evaluate((row) =>
            [...row.children].every((b) => {
              const r = b.getBoundingClientRect()
              return (
                b.clientWidth >= b.scrollWidth - 1 &&
                r.left >= 0 &&
                r.right <= innerWidth &&
                r.bottom <= innerHeight &&
                b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
              )
            }),
          ),
          width + 'px ' + name,
        )
        await at('#next-role').click()
      }
      assert.equal(await at('.bio h3').textContent(), names[0])
    }
    await at('.bio').evaluate((m) => {
      for (let k = 0; k < 12; k++) m.querySelector('#another-card').click()
    })
    await at('#next-role').click()
    assert.equal(await at('.photo .portrait').getAttribute('data-theme'), 'lebiga')
    await at('.close').click()
    await page.setViewportSize({ width: 1440, height: 900 })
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
