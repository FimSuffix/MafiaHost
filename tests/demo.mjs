import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const base = process.env.BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(60000)
  const unexpected = []
  page.on('pageerror', (e) => unexpected.push(e.message))
  page.on('websocket', () => unexpected.push('websocket'))
  page.on('request', (r) => {
    if (/^\/(api|socket.io|rtc)\//.test(new URL(r.url()).pathname))
      unexpected.push('network: ' + r.method())
  })
  await page.addInitScript(() => {
    window.captureAttempts = 0
    navigator.mediaDevices.getUserMedia = async () => {
      window.captureAttempts++
      throw Error('Unexpected capture request')
    }
  })
  await page.goto(base + '/setup?demo=1&lang=uk')
  const chapter = page.getByLabel('Етап демо')
  const seat = page.getByLabel('Дивитися як')
  await page.locator('.demo-table .tile[data-seat="1"]').waitFor()
  assert.equal(await chapter.locator('option').count(), 16)
  for (const select of [chapter, seat]) {
    await select.focus()
    assert.deepEqual(
      await select.evaluate((el) => [
        getComputedStyle(el).outlineStyle,
        getComputedStyle(el.parentElement).outlineStyle,
      ]),
      ['none', 'solid'],
    )
  }
  const nav = page.locator('.demo-nav')
  const theme = nav.getByLabel('Тема', { exact: true })
  const seats = nav.getByLabel('Кількість місць')
  const layout = nav.getByLabel('Картки за загальним столом')
  assert.equal(await layout.inputValue(), 'wide')
  assert.equal(await theme.locator('option').count(), 7)
  await seats.selectOption('12')
  await theme.selectOption('newyear')
  await page.locator('.table[data-theme=newyear] .snowfall').waitFor()
  await chapter.selectOption('mafia')
  await seat.selectOption('5')
  const skipped = page.locator('[data-seat="3"] .seduced-partner')
  await skipped.waitFor()
  assert.equal(await page.locator('[data-seat="3"] video').count(), 0)
  assert.match(
    await skipped.locator('.art').evaluate((el) => el.style.backgroundImage),
    /newyear\/wide.webp/,
  )
  await theme.selectOption('midnight')
  await skipped.waitFor()
  assert.equal(await page.locator('.snowfall').count(), 0)
  assert.equal(await chapter.inputValue(), 'mafia')
  await seat.selectOption('1')
  assert.equal(await page.locator('.seduced-partner').count(), 0)
  await seat.selectOption('0')
  await chapter.selectOption('lobby')
  await page.locator('.tile[data-seat="3"]').click({ button: 'right' })
  await page.getByRole('button', { name: 'Прибрати місце №3', exact: true }).click()
  assert.equal(await seats.inputValue(), '11')
  await chapter.selectOption('day')
  assert.equal(await page.locator('.tile[data-seat]').count(), 12)
  await seats.selectOption('8')
  await theme.selectOption('noir')
  await chapter.selectOption('wake')
  await page.locator('.demo-next').click()
  const shot = page.locator('.tile[data-impact="shot"]')
  await shot.locator('.sitter').waitFor({ timeout: 12000 })
  assert.equal(await shot.locator('.farewell').count(), 0)
  await page
    .locator('.tile[data-impact="loss"] .farewell[data-cause="ELIMINATED_NIGHT"]')
    .waitFor({ timeout: 12000 })
  await chapter.selectOption('speech')
  await page.locator('.tile[data-seat="2"]').click()
  await page.locator('.confirm-choice:enabled').click()
  await page.locator('[data-seat="2"] .suspicion').waitFor()
  await seat.selectOption('1')
  await page.locator('[data-seat="2"] .suspicion').waitFor()
  await chapter.selectOption('sheriff')
  await page.locator('.tile[data-seat="4"]').click()
  await page.locator('.tile[data-seat="4"].targeted').waitFor()
  await layout.selectOption('standard')
  await page.waitForFunction(() => {
    const card = document.querySelector('.tile[data-seat="4"].targeted')
    return card && Math.abs(card.clientWidth / card.clientHeight - 4 / 3) < 0.03
  })
  await nav.getByTitle('На крок назад').click()
  assert.equal(await layout.inputValue(), 'standard')
  assert.equal(await page.locator('.tile[data-seat="4"].targeted').count(), 0)
  await page.locator('.tile[data-seat="4"]').click()
  await seat.selectOption('-1')
  await page.locator('.obs [data-seat="4"] .visits').waitFor()
  await layout.selectOption('auto')
  await page.locator('.obs .matrix.flexible [data-seat="4"] .visits').waitFor()
  await layout.selectOption('wide')
  assert.equal(await chapter.inputValue(), 'sheriff')
  await chapter.selectOption('wake')
  await seat.selectOption('0')
  const marks = page.locator('.tile[data-seat="1"] .visits')
  await marks.waitFor()
  assert.ok(
    await marks.evaluate((element) => {
      const tile = element.closest('.tile')
      const number = tile.querySelector('.seat-name').getBoundingClientRect()
      const actions = element.getBoundingClientRect()
      const media = tile.querySelector('.quick-media').getBoundingClientRect()
      return actions.left >= number.right && actions.top < number.bottom && actions.right <= media.left
    }),
  )
  await chapter.selectOption('end')
  await page.getByText('До обговорення', { exact: true }).click()
  for (const [width, height, view] of [
    [1280, 800, '0'],
    [320, 568, '0'],
    [390, 844, '1'],
    [667, 375, '1'],
  ]) {
    await page.setViewportSize({ width, height })
    await seat.selectOption(view)
    assert.ok(
      await nav.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          [...el.querySelectorAll('select, button')].every((item) => {
            const r = item.getBoundingClientRect()
            return (
              r.width >= 27 &&
              r.left >= 0 &&
              r.right <= innerWidth &&
              item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            )
          }),
      ),
      'Demo controls fit at ' + width,
    )
    await page.locator('.vote-mvp').waitFor()
    await page.locator('.presenter .seat-portrait .art').waitFor()
    await page.waitForFunction(() => {
      const portraits = [...document.querySelectorAll('.final-seat .seat-portrait')]
      return (
        portraits.length === 9 &&
        portraits.every((el) => {
          const tile = el.closest('.tile')
          const image = el.querySelector('.art')
          return (
            Math.abs(tile.clientWidth / tile.clientHeight - 16 / 9) < 0.06 &&
            el.clientWidth === tile.clientWidth &&
            el.clientHeight === tile.clientHeight &&
            image.offsetHeight > 0 &&
            image.offsetHeight <= el.clientHeight + 1
          )
        })
      )
    })
    assert.ok(
      await page.locator('.final-line').evaluate((menu) =>
        [...menu.children].every((item) => {
          const r = item.getBoundingClientRect()
          return (
            r.y >= 0 &&
            r.x >= 0 &&
            r.right <= innerWidth &&
            r.bottom <= innerHeight &&
            item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        }),
      ),
      'Visible discussion menu at ' + width,
    )
  }
  await page.locator('.vote-mvp').click()
  await page.getByLabel('MVP · №3', { exact: true }).click()
  await page.getByText('Проголосувати за №3', { exact: true }).click()
  await page.locator('.mvp-winner').waitFor()
  assert.equal(await page.evaluate(() => window.captureAttempts), 0)
  await page.goto(base + '/setup?demo=1&lang=uk&layout=standard&seats=4&theme=lebiga')
  const classic = page.locator('.tile[data-seat="1"] .seat-portrait .art')
  await classic.waitFor()
  assert.equal(await layout.inputValue(), 'standard')
  assert.match(await classic.evaluate((el) => el.style.backgroundImage), /lebiga\/roles.png/)
  assert.equal(await page.locator('.tile[data-seat]').count(), 5)
  await page.goto(base + '/setup?demo=1&lang=en')
  await page.locator('.demo-nav').getByLabel('Table cards').selectOption('standard')
  await page.locator('.demo-nav').getByLabel('Table cards').selectOption('wide')
  await page.getByLabel('Demo chapter').selectOption('results')
  assert.match(await page.locator('.vote-sheet h2').innerText(), /Lev/i)
  await page.locator('.result-dismiss').click()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByLabel('View as').selectOption('0')
  await page.locator('.bar .reopen-result').waitFor()
  await page.waitForFunction(() => {
    const voters = [...document.querySelectorAll('.tile-voters')]
    return (
      document.querySelectorAll('.voter-seats b').length === 8 &&
      voters.every((el) => {
        const tile = el.closest('.tile')
        const rect = el.getBoundingClientRect()
        const controls = tile.querySelector('.quick-media')
        return (
          tile.clientWidth < 120 &&
          controls &&
          rect.top >= controls.getBoundingClientRect().bottom - 1 &&
          rect.bottom <= tile.querySelector('.caption').getBoundingClientRect().top + 1 &&
          [...el.querySelectorAll('b')].every(
            (num) => num.getBoundingClientRect().right <= rect.right + 1,
          )
        )
      })
    )
  })
  assert.equal(await page.evaluate(() => window.captureAttempts), 0)
  assert.deepEqual(unexpected, [])
  console.log('Offline demo, player and OBS perspectives, compact actions and MVP OK')
} finally {
  await browser.close()
}
