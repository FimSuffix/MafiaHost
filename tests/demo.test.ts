import assert from 'node:assert/strict'
import test from 'node:test'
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
