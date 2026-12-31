import assert from 'node:assert/strict'
import test from 'node:test'
import { project } from '../shared/game'
import { isMob, nights, roles } from '../shared/model'
import {
  chapter,
  chapters,
  example,
  interact,
  perspective,
  step,
  type Chapter,
} from '../client/src/demoGame'

test('each demo chapter is reachable without sharing state or opening cameras', () => {
  for (const key of Object.keys(chapters) as Chapter[]) {
    const room = example(key)
    assert.equal(chapter(room.game), key)
    for (const seat of [0, 1, -1]) {
      const table = perspective(room, seat)
      assert.ok(table.players.every((p) => !p.camera))
      assert.equal(table.user, seat === -1 ? 'broadcast' : seat ? 'play' : 'host')
    }
  }
  const room = example('day')
  assert.equal(perspective(room, 1).players.find((p) => p.seat === 4)?.role, undefined)
  assert.equal(perspective(room, 0).players.find((p) => p.seat === 4)?.role, 'don')
  room.game.players[0].name = 'Test'
  assert.notEqual(example('day').game.players[0].name, 'Test')
})

test('demo follows a visitor’s nomination, night check and ballot', () => {
  const speech = example('speech')
  interact(speech, 1, { type: 'nominate', target: 5 })
  step(speech)
  assert.deepEqual(speech.game.nominees, [5])
  const night = example('sheriff')
  interact(night, 1, { type: 'pick', target: 3 })
  step(night)
  assert.equal(night.game.inspection?.target, 3)
  const vote = example('vote')
  interact(vote, 1, { type: 'pick', target: 7 })
  step(vote)
  assert.equal(vote.game.phase, 'RESULTS')
  assert.equal(vote.game.ballots?.[0].votes[1], 7)
})

test('demo reaches discussion and counts real and simulated MVP votes', () => {
  const room = example('lobby')
  for (let i = 0; i < 150 && !room.game.mvp; i++) step(room)
  assert.ok(room.game.winner)
  assert.equal(room.game.mvpResult?.total, 9)
  const visitor = example('end')
  interact(visitor, 0, { type: 'discussion' })
  interact(visitor, 2, { type: 'mvp', value: 1, target: 3 })
  assert.equal(visitor.game.mvp, 1)
  assert.equal(visitor.game.mvpResult?.count, 7)
})

test('all table sizes reach every demo chapter with matching seats and simulated voters', () => {
  for (let n = 4; n <= 15; n++) {
    const room = example('lobby', n)
    const reached = new Set<Chapter>()
    for (let i = 0; i < 200 && !room.game.mvp; i++) {
      reached.add(chapter(room.game))
      assert.equal(room.game.players.length, n)
      assert.equal(room.settings.seats, n)
      step(room)
    }
    assert.deepEqual([...reached].sort(), Object.keys(chapters).sort())
    assert.equal(room.game.mvpResult?.total, n + 1)
    assert.equal(Object.keys(room.game.ballots![0].votes).length, n)
  }
  const lobby = example('lobby', 4)
  interact(lobby, 0, { type: 'addSeat' })
  assert.equal(lobby.game.players.length, 5)
  interact(lobby, 0, { type: 'remove', seat: 2 })
  assert.deepEqual(
    lobby.game.players.map((p) => p.seat),
    [1, 2, 3, 4],
  )
  assert.equal(lobby.settings.seats, 4)
  assert.throws(() => interact(lobby, 0, { type: 'remove', seat: 2 }))
  step(lobby)
  assert.equal(lobby.game.phase, 'DEAL')
})

// Compare the actual wire view (including CSS inputs, camera and mic permissions)
// before and after exchanging two hidden roles. The viewer's own actions,
// partners, blocked contacts and history are deliberately kept unchanged.
test('private roles do not change other seats in player or spoiler-free OBS views', () => {
  const room = example('speech', 12)
  room.settings.spoilers = false
  room.settings.obsNight = false
  room.settings.reveal = false
  const g = room.game
  const wire = (seat: number) => {
    const user = seat < 0 ? 'broadcast' : 'play'
    const view = project(g, room.settings, user, seat, [-1, 0, ...g.players.map((p) => p.seat)])
    return JSON.parse(JSON.stringify({ ...view, serverTime: 0 }))
  }
  assert.deepEqual(new Set(g.players.map((p) => p.role)), new Set(Object.keys(roles)))
  for (const phase of [
    'SPEECH',
    'DEFENSE',
    'MAFIA',
    'DON',
    'SHERIFF',
    'DOCTOR',
    'DOCTOR_CHECK',
    'ESCORT',
    'MANIAC',
    'WAKE',
  ] as const) {
    g.phase = phase
    for (const seat of [-1, ...g.players.map((p) => p.seat)]) {
      const viewer = g.players.find((p) => p.seat === seat)
      const hidden = g.players.filter((p) => p !== viewer && !(isMob(viewer?.role) && isMob(p.role)))
      const before = wire(seat)
      for (const player of hidden) {
        const other = before.players.find((p: { seat: number }) => p.seat === player.seat)
        assert.ok(!('role' in other) && !('portrait' in other))
        assert.ok(!before.blockedActors.includes(player.seat))
      }
      for (const other of hidden.slice(1)) {
        const first = hidden[0]
        if (first.role === other.role) continue
        ;[first.role, other.role] = [other.role, first.role]
        ;[first.portrait, other.portrait] = [other.portrait, first.portrait]
        assert.deepEqual(
          wire(seat),
          before,
          phase + ' viewer ' + seat + ' swap ' + first.seat + ' / ' + other.seat,
        )
        ;[first.role, other.role] = [other.role, first.role]
        ;[first.portrait, other.portrait] = [other.portrait, first.portrait]
      }
    }
  }
})

test('every step keeps role art and night effects within the viewer’s permissions', () => {
  const room = example('lobby', 12)
  const g = room.game
  room.settings.reveal = false
  for (let i = 0; i < 200; i++) {
    step(room)
    if (g.phase === 'GAME_OVER') break
    const s = room.settings
    const host = project(g, s, 'host', 0, [])
    const blind = project(g, { ...s, spoilers: false, obsNight: false }, 'broadcast', -1, [])
    assert.ok(blind.players.every((p) => !p.role && p.portrait === undefined))
    assert.ok(!blind.confirmed && !blind.inspection && !blind.dealCards && !blind.nightMarks.length)
    if (nights.includes(g.phase)) {
      assert.deepEqual(blind.actors, [])
      assert.deepEqual(blind.pending, {})
      assert.deepEqual(blind.actions, {})
      const obs = project(g, { ...s, obsNight: true }, 'broadcast', -1, [])
      assert.deepEqual(obs.confirmed, host.confirmed)
      assert.deepEqual(obs.nightMarks, host.nightMarks)
      assert.deepEqual(
        obs.players.map((p) => p.role),
        host.players.map((p) => p.role),
      )
    }
    for (const viewer of g.players) {
      const v = project(g, s, 'play', viewer.seat, [])
      for (const p of v.players) {
        if (!p.role) {
          assert.equal(p.portrait, undefined)
          continue
        }
        assert.ok(
          p.seat === viewer.seat ||
            (isMob(viewer.role) && isMob(p.role)) ||
            v.history.some((x) => x.target === p.seat && ['Шериф', 'Маніяк'].includes(x.result)),
        )
      }
      assert.ok(v.nightMarks.every((m) => m.actors.every((n) => n === viewer.seat)))
      assert.ok(!v.confirmed || v.confirmed.actors.includes(viewer.seat))
      assert.ok(!v.inspection || v.inspection.actor === viewer.seat)
    }
  }
  assert.equal(g.phase, 'GAME_OVER')
})
