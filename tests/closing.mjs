// Exercise the full media path. The player, host and OBS have separate browser contexts.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { io } from 'socket.io-client'
import { once } from 'node:events'

const base = process.env.BASE_URL || 'http://127.0.0.1:3000'
const headers = { 'x-mafia': 'setup', 'content-type': 'application/json' }
async function api(path, body, status = 200) {
  const response = await fetch(base + '/api/' + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
  })
  assert.equal(response.status, status)
  return response.json()
}
const { settings } = await api('setup')
const links = await api('create', {
  ...settings,
  seats: 5,
  restore: true,
  effects: true,
  obsNight: true,
  nightMode: 'AUTO',
  roles: { mafia: 1, sheriff: 0, don: 0, doctor: 0, escort: 0, maniac: 0 },
})
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const sockets = []
const errors = []
async function join(name) {
  const socket = io(base, { transports: ['websocket'], forceNew: true, reconnection: false })
  sockets.push(socket)
  const ack = await socket.timeout(12000).emitWithAck('join', {
    id: links.id,
    user: name ? 'play' : 'host',
    name,
    token: name ? '' : new URL(links.host).hash.slice(1),
  })
  assert.ok(ack.ticket, ack.error)
  return socket
}
async function open(url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(45000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.inputs = []
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await get(constraints)
      window.inputs.push(...stream.getTracks())
      return stream
    }
  })
  await page.goto(url)
  return page
}
try {
  const guest = await open(links.play)
  await guest.getByPlaceholder('Введіть ім’я').fill('Марія')
  await guest.getByText('Сісти за стіл', { exact: true }).click()
  const video = '[data-seat="1"] video[data-playing]'
  await guest.locator(video).waitFor()
  const control = await join('')
  const actor = await join('Василь')
  for (const name of ['Аліна', 'Олег', 'Марина']) await join(name)
  const denied = once(actor, 'warning')
  actor.emit('act', { type: 'closeGame', value: true })
  await denied
  const act = (type, extra) => control.emit('act', { type, ...extra })
  const wake = new Promise((resolve, reject) => {
    control.on('warning', (e) => reject(Error(e)))
    control.on('state', (s) => {
      if (s.phase === 'WAKE') resolve()
    })
    setTimeout(() => reject(Error('No night recap')), 12000).unref()
  })
  for (const seat of [1, 2, 3, 4, 5]) act('restoreRole', { seat, value: seat === 2 ? 'mafia' : 'civil' })
  act('restoreStart', { value: 'MAFIA' })
  act('next')
  act('pick', { seat: 2, target: 1 })
  act('accept', { seat: 2, target: 1 })
  act('confirmTurn')
  act('next')
  await wake
  control.disconnect()
  const panel = await open(links.host)
  await panel.getByText('Застосувати', { exact: true }).click()
  const obs = await open(links.broadcast)
  const pages = [panel, guest, obs]
  await Promise.all(
    pages.map(async (page) => {
      await page.locator(video).waitFor()
      await page.locator('[data-seat="1"] .last-frame[data-ready]').waitFor({ state: 'attached' })
      await page.locator('[data-seat="1"]').evaluate((card) => {
        window.effects = []
        new MutationObserver((records) => {
          for (const record of records)
            for (const el of record.addedNodes) {
              if (!el.dataset?.effect) continue
              const still = card.querySelector('.last-frame:not([hidden])')
              const frame =
                still && still.getContext('2d').getImageData(0, 0, still.width, still.height).data
              window.effects.push([
                el.dataset.effect,
                !!frame?.some((x, i) => i % 4 !== 3 && x > 20),
                !!card.querySelector('.farewell'),
              ])
            }
        }).observe(card, { childList: true })
      })
    }),
  )
  // Force a media cutoff before the game event reaches OBS.
  const wakeButton = panel.getByText('Розбудити місто', { exact: true })
  await wakeButton.waitFor()
  await obs.locator(video).evaluate((el) => {
    el.srcObject = null
  })
  await wakeButton.click()
  await Promise.all(
    pages.map(async (page, i) => {
      await page.waitForFunction(() => window.effects.length >= 2)
      assert.deepEqual(
        await page.evaluate(() => window.effects),
        [
          ['shot', true, false],
          ['loss', false, true],
        ],
        ['host', 'player', 'OBS'][i],
      )
    }),
  )
  console.log('Dawn shot used the last visible video frame on host, player and OBS')
  await panel.getByTitle('Налаштування', { exact: true }).click()
  const close = panel.locator('.game-links .end-game')
  panel.once('dialog', (d) => d.dismiss())
  await close.click()
  assert.ok(await close.isVisible())
  panel.once('dialog', (d) => d.accept())
  await close.click()
  await Promise.all(
    pages.map(async (page) => {
      await page.getByText('Партію завершено. Кімнату закрито.').waitFor()
      await page.waitForFunction(() => window.inputs.every((track) => track.readyState === 'ended'))
      assert.equal(new URL(page.url()).hash, '')
    }),
  )
  await panel.getByText('Повернутися до майстра').click()
  assert.ok(!(await api('setup')).saved.some((saved) => saved.id === links.id))
  const extra = await api('create', settings)
  await api('delete-game', { id: extra.id }, 400)
  await guest.goto(extra.play)
  await guest.getByPlaceholder('Введіть ім’я').waitFor()
  await guest.waitForFunction(() => window.inputs.length > 0)
  await panel.reload()
  await panel.locator('.saved-games summary').click()
  const remove = panel.getByRole('button', { name: 'Видалити збережену партію ' + extra.id })
  panel.once('dialog', (d) => d.dismiss())
  await remove.click()
  assert.ok(await remove.isVisible())
  panel.once('dialog', (d) => d.accept())
  await remove.click()
  await remove.waitFor({ state: 'detached' })
  await guest.getByText('Партію завершено. Кімнату закрито.').waitFor()
  await guest.waitForFunction(() => window.inputs.every((track) => track.readyState === 'ended'))
  await guest.reload()
  await guest.getByText('Партію завершено. Кімнату закрито.').waitFor()
  assert.ok(!(await api('setup')).saved.some((saved) => saved.id === extra.id))
  assert.deepEqual(errors, [])
  console.log('Players cannot close games. Host and wizard confirmations, shutdown and deletion OK')
} finally {
  for (const socket of sockets) socket.disconnect()
  await browser.close()
}
