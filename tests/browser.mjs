import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const base = process.env.BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
  ],
})
let errors = 0
async function page(url, n) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 860 } })
  p.on('pageerror', (e) => {
    errors++
    console.error(n, e.message)
  })
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type()))
      console.log(
        n,
        m
          .text()
          .slice(0, 140)
          .replace(/access_token=\S+/g, '…'),
      )
  })
  p.setDefaultTimeout(90000)
  await p.goto(url)
  return p
}
const dump = async (p, name) => {
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + '/' + name + '.png', fullPage: true })
}
const count = (p) =>
  p.evaluate(
    () =>
      Array.from(document.querySelectorAll('[data-seat] video')).filter(
        (x) => x.videoWidth > 0 && !x.hidden,
      ).length,
  )
try {
  const setup = await page(base + '/setup', 'setup')
  await setup.getByText('Підключено', { exact: true }).waitFor()
  assert.match(await setup.title(), /Майстер запуску/)
  await dump(setup, 'setup')
  await setup.getByText('Далі').click()
  await setup.getByText('Шоу-гра').click()
  await setup.getByLabel('Кількість місць').fill('4')
  await setup.getByLabel('Мафія', { exact: true }).fill('0')
  await dump(setup, 'config')
  await setup.getByText('Створити кімнату').click()
  await setup.getByText('Для гостей', { exact: true }).waitFor()
  const [play, host, obs] = await setup.locator('.service a').evaluateAll((el) => el.map((a) => a.href))
  const panel = await page(host, 'host')
  await panel.getByRole('button', { name: 'Застосувати' }).click()
  const clients = []
  for (const name of ['Аліса', 'Олег', 'Марта', 'Василь']) {
    const guest = await page(play, name)
    await guest.getByPlaceholder('Введіть ім’я').fill(name)
    if (!clients.length) await dump(guest, 'guest')
    if (clients.length) {
      await guest.getByRole('button', { name: 'Камера' }).click()
      await guest.getByRole('button', { name: 'Мікрофон' }).click()
    }
    await guest.getByText('Сісти за стіл').click()
    await guest.locator('.tile').first().waitFor()
    clients.push(guest)
  }
  const broadcast = await page(obs, 'obs')
  await broadcast.locator('.tile').first().waitFor()
  assert.match(await broadcast.title(), /ОБС стрім/)
  for (const view of [panel, clients[0]]) {
    const link = view.getByRole('link', { name: /GitHub Issues/ })
    assert.equal(await link.getAttribute('href'), 'https://github.com/FimSuffix/MafiaHost/issues')
    assert.equal(await link.getAttribute('target'), '_blank')
  }
  assert.equal(await broadcast.getByRole('link', { name: /GitHub Issues/ }).count(), 0)
  await panel.waitForTimeout(4000)
  console.log('Cameras in lobby', await Promise.all([panel, ...clients, broadcast].map(count)))
  await dump(panel, 'host')
  await dump(clients[0], 'play')
  assert.equal(await panel.locator('.tile').last().getAttribute('data-seat'), '0')
  assert.equal(await clients[0].locator('.my-mark').count(), 0)
  assert.equal(await clients[0].getByTitle('Заявити').count(), 0)
  await panel.getByText('Роздати ролі по черзі').click()
  await panel.getByLabel('Видати роль').selectOption('don')
  await panel.getByText('Роздати решту · 3').click()
  await panel.getByText('Перша ніч').waitFor()
  await panel.waitForFunction(() => document.querySelector('[data-seat="1"] video')?.videoWidth > 0)
  await clients[1].locator('.phase').getByText('Роздача ролей').waitFor()
  assert.equal(await clients[1].locator('.tile:not([data-seat="0"]) video').count(), 0)
  assert.equal(await clients[1].locator('.role-badge').count(), 0)
  assert.equal(await broadcast.locator('.bar,.ticker,.lower').count(), 0)
  await panel.getByText('Перша ніч').click()
  await panel.locator('.phase').getByText('Місто засинає').waitFor()
  assert.equal(await panel.locator('.active-turn,.options').count(), 0)
  await panel.getByText('Почати знайомство', { exact: true }).click()
  await Promise.all(
    clients.map((c, i) =>
      c.waitForFunction(
        (n) =>
          Array.from(document.querySelectorAll('[data-seat] video')).filter(
            (x) => x.videoWidth > 0 && !x.hidden,
          ).length === n,
        i === 0 ? 2 : 0,
      ),
    ),
  )
  await dump(clients[0], 'night')
  console.log('Night', await Promise.all([panel, ...clients, broadcast].map(count)))
  await broadcast.locator('.introduction .role-portrait[data-role="don"]').waitFor()
  for (const [i, c] of clients.entries()) {
    assert.equal(await c.locator('.tile').count(), 5)
    // Only the Don has a camera on. Only the Don may see the host at this point.
    assert.equal(await c.locator('.presenter video').count(), i === 0 ? 1 : 0)
    assert.equal(await count(c), i === 0 ? 2 : 0)
  }
  assert.equal(await clients[0].getByTitle('Заявити').count(), 1)
  assert.equal(await clients[1].getByTitle('Заявити').count(), 0)
  await panel.getByText(/Далі → Знайомство з шерифом/).click()
  // The Don loses access when the sheriff takes over, while OBS retains the host.
  await clients[0].locator('.presenter video').waitFor({ state: 'detached' })
  await broadcast.waitForFunction(() => document.querySelector('.presenter video')?.videoWidth > 0)
  await panel.getByText('Почати день').click()
  // The Don also has a private night menu. Wait for this client to receive the public phase.
  await clients[0].locator('.phase').getByText('Обговорення', { exact: true }).waitFor()
  await clients[0].getByTitle('Заявити').click()
  await clients[0]
    .locator('.claims:not([data-private])')
    .getByRole('button', { name: 'Дон', exact: true })
    .click()
  await panel.locator('.bubble').filter({ hasText: 'Дон' }).waitFor()
  await panel.getByText('Надати слово гравцю №1').click()
  // The day grid can already have two cameras. Wait for the speaker state on each client.
  const viewers = [panel, ...clients, broadcast]
  await Promise.all(
    viewers.map((c) =>
      c.waitForFunction(() => {
        const video = document.querySelector('.stage .matrix [data-seat="1"].speaker video')
        const host = document.querySelector('.stage [data-seat="0"] video')
        return [video, host].every((v) => v && !v.hidden && v.videoWidth && v.readyState >= 2)
      }),
    ),
  )
  assert.equal(await panel.locator('.stage.focus').count(), 0)
  assert.equal(
    await panel.locator('.tile').evaluateAll((tiles) => new Set(tiles.map((t) => t.offsetWidth)).size),
    1,
  )
  for (const viewer of [...clients, broadcast])
    assert.equal(await viewer.locator('.stage.focus').count(), 1)
  await dump(panel, 'speech')
  const day = await Promise.all(viewers.map(count))
  console.log('Day', day)
  assert.deepEqual(
    day,
    viewers.map(() => 2),
  )
  assert.equal(await clients[0].getByTitle('Мікрофон').isEnabled(), true)
  assert.equal(await clients[1].getByTitle('Мікрофон').isEnabled(), false)
  await panel.getByTitle('Скасувати', { exact: true }).click()
  await panel.getByText('Надати слово гравцю №1').waitFor()
  await panel.getByTitle('Повторити крок').click()
  await panel.getByText('Підтвердити без виставлення', { exact: true }).waitFor()
  assert.ok(await panel.getByText('Підтвердити без виставлення', { exact: true }).isDisabled())
  await clients[0].locator('.stage [data-seat="3"]').click()
  await panel.getByText('Підтвердити виставлення №3').click()
  await Promise.all(
    viewers.map((c) =>
      c
        .locator('.nomination-flash')
        .getByText(/Виставлено №3/)
        .waitFor(),
    ),
  )
  await panel.locator('.nomination-flash').waitFor({ state: 'hidden' })
  for (const c of viewers) {
    await c.locator('.nomination-flash').waitFor({ state: 'hidden' })
    assert.equal(await c.locator('.announcement').count(), 0)
  }
  // A speaker change should move the rectangles, never reinsert the players
  // or restart playback (including the remote video on seat 1).
  await Promise.all(
    viewers.map((page) =>
      page.evaluate(() => {
        const matrix = document.querySelector('.matrix')
        const video = matrix.querySelector('[data-seat="1"] video')
        const source = video.srcObject
        const changes = []
        const watch = new MutationObserver((records) => {
          for (const record of records)
            for (const node of record.removedNodes)
              if (node.matches?.('.tile, video, .seat-portrait, .farewell, .placeholder'))
                changes.push(node.className || node.tagName)
        })
        watch.observe(matrix, { childList: true, subtree: true })
        const onStart = (e) => {
          if (['seat-fade', 'portrait-in'].includes(e.animationName)) changes.push(e.animationName)
        }
        matrix.addEventListener('animationstart', onStart)
        window.seatChanges = () => {
          watch.disconnect()
          matrix.removeEventListener('animationstart', onStart)
          if (
            !video.isConnected ||
            source !== video.srcObject ||
            video.paused ||
            !video.hasAttribute('data-playing')
          )
            changes.push('stream interrupted')
          return changes
        }
      }),
    ),
  )
  await panel.getByText('Надати слово гравцю №2').click()
  await panel.locator('.announcement').getByText('Промова гравця №2').waitFor()
  await clients[1].locator('.options').getByText('4', { exact: true }).click()
  await panel.locator('.options button.chosen').getByText('4', { exact: true }).waitFor()
  await panel.getByText('Підтвердити виставлення №4').click()
  await panel.getByText('Надати слово гравцю №3').click()
  await panel.getByText('Нагадати №3').click()
  await clients[2].getByText('Не виставляти').click()
  await panel.getByText('№3 нікого не виставляє.').waitFor()
  await panel.getByText('Підтвердити без виставлення').click()
  await panel.getByText('Надати слово гравцю №4').click()
  await panel.getByText('Підтвердити без виставлення').click()
  await panel.getByRole('button', { name: 'Завершити промови' }).click()
  // A uniform host grid never has .focus, even while a speech is active.
  await panel.locator('.phase').getByText('Промови завершено').waitFor()
  for (const c of viewers) {
    await c.locator('.stage:not(.focus)').waitFor()
    assert.equal(await c.locator('.tile.speaker').count(), 0)
  }
  await panel.getByRole('button', { name: 'Самозахист гравця №3' }).click()
  await panel.locator('.phase').getByText('Самозахист').waitFor()
  await clients[2].locator('.phase').getByText('Самозахист').waitFor()
  assert.ok(await clients[2].getByTitle('Мікрофон').isEnabled())
  await panel.getByRole('button', { name: 'Самозахист гравця №4' }).click()
  await Promise.all(
    viewers.map(async (page) => {
      await page.locator('.tile.speaker[data-seat="4"]').waitFor()
      assert.deepEqual(await page.evaluate(() => window.seatChanges()), [])
    }),
  )
  await panel.getByText('Перейти до рішення').click()
  await panel.getByText(/Почати голосування ·/).click()
  await panel.locator('.phase').getByText('Голосування').waitFor()
  await clients[0].reload()
  await clients[0].getByText('№1 · Аліса').waitFor()
  assert.equal(errors, 0)
  console.log('Browser smoke OK')
} finally {
  await browser.close()
}
