import { actors, applyWithDraw, closeVote, lobby, project } from '../../shared/game'
import {
  alive,
  inDiscussion,
  nightTurns,
  nominationRequired,
  preset,
  tieChoices,
  type Action,
  type Game,
  type Settings,
  type View,
} from '../../shared/model'
import { tr } from './i18n'

const cast = [
  'Олеся',
  'Лев',
  'Віра',
  'Мирон',
  'Адель',
  'Максим',
  'Софія',
  'Данило',
  'Катерина',
  'Роман',
  'Анна',
  'Богдан',
  'Дарина',
  'Тарас',
  'Марта',
]
export const demoSizes = Array.from({ length: cast.length - 3 }, (_, i) => i + 4)
function demoRoles(seats: number) {
  // Keep a sheriff, doctor and Don even at the smallest table. On larger
  // tables let the team continue playing after one mobster is voted out.
  return {
    sheriff: 1,
    mafia: seats === 4 ? 0 : seats >= 9 ? 2 : 1,
    doctor: 1,
    don: 1,
    escort: Number(seats >= 5),
    maniac: Number(seats >= 6),
  }
}
function guest(name: string, seat: number) {
  return { name: tr(name), seat, status: 'ALIVE' as const, fouls: 0 }
}
export const chapters = {
  lobby: 'Лобі',
  deal: 'Роздача ролей',
  meet: 'Знайомство',
  day: 'День',
  speech: 'Промови',
  defense: 'Самозахист',
  vote: 'Голосування',
  results: 'Результати голосування',
  farewell: 'Прощальна промова',
  night: 'Ніч',
  mafia: 'Хід мафії',
  sheriff: 'Перевірка шерифа',
  doctor: 'Лікування',
  wake: 'Пробудження міста',
  end: 'Кінець гри',
  discussion: 'Обговорення та MVP',
}
export type Chapter = keyof typeof chapters
export interface Practice {
  game: Game
  settings: Settings
  locked?: boolean
}

function create(count: number): Practice {
  const seats = demoSizes.includes(count) ? count : 8
  const settings: Settings = {
    ...preset(1),
    seats,
    peaceful: true,
    spoilers: true,
    sfx: false,
    roles: demoRoles(seats),
  }
  const game = lobby(settings)
  // Localize the fictional cast before the rules record names in verdicts and the history.
  game.players = cast.slice(0, seats).map((name, i) => guest(name, i + 1))
  return { game, settings }
}

export function perspective({ game, settings, locked }: Practice, seat: number): View {
  const v = project(game, settings, seat < 0 ? 'broadcast' : seat ? 'play' : 'host', seat, [
    -1,
    0,
    ...game.players.map((p) => p.seat),
  ])
  return {
    ...v,
    locked,
    id: 'demo',
    codec: 'h264',
    undo: false,
    redo: false,
    players: v.players.map((p) => ({ ...p, camera: false })),
  }
}

function play(room: Practice, seat: number, action: Action) {
  applyWithDraw((n) => Math.floor(Math.random() * n), room.game, room.settings, seat, action)
}

// Only the visitor casts their own vote. Fill in the other chairs locally.
function ballot(room: Practice) {
  const g = room.game
  const voters = actors(g)
  for (const [index, seat] of voters.entries()) {
    if (g.votes[seat]) continue
    const target = g.nominees[index % 4 === 3 && g.nominees.length > 1 ? 1 : 0]
    g.votes[seat] = target
  }
  closeVote(g, room.settings, g.timer.end)
}

function mvp(room: Practice) {
  const g = room.game
  const poll = perspective(room, 0).mvpBallot
  if (!poll) return
  for (const voter of [0, ...g.players.filter((p) => p.status !== 'LEFT').map((p) => p.seat)]) {
    if (g.mvp || g.mvpPoll?.votes[voter] || (g.mvpPoll && g.mvpPoll.round !== poll.round)) continue
    const target = poll.candidates.find((n) => n !== voter)
    if (target) play(room, voter, { type: 'mvp', value: poll.round, target })
  }
}

export function interact(room: Practice, seat: number, a: Action) {
  const { game: g, settings: s } = room
  switch (a.type) {
    case 'theme':
    case 'obsHeight':
    case 'obsBar':
    case 'cardLayout':
      Object.assign(s, { [a.type]: a.value })
      return
    case 'composition':
      if (a.roles) s.roles = a.roles
      return
    case 'addSeat': {
      if (seat || g.phase !== 'LOBBY' || s.seats >= cast.length) return
      const name = cast.find((name) => !g.players.some((p) => p.name === tr(name)))!
      g.players.push(guest(name, ++s.seats))
      return
    }
    case 'remove':
    case 'removeSeat': {
      if (seat || g.phase !== 'LOBBY') throw Error('Склад демо можна змінювати в лобі.')
      if (s.seats <= 4) throw Error('Потрібно щонайменше 4 гравці')
      if (!a.seat || !g.players.some((p) => p.seat === a.seat)) return
      g.players = g.players.filter((p) => p.seat !== a.seat)
      g.players.forEach((p, i) => (p.seat = i + 1))
      s.seats--
      if (
        Object.values(s.roles).reduce((a, b) => a + b, 0) > s.seats ||
        2 * (s.roles.mafia + s.roles.don) >= s.seats
      )
        s.roles = demoRoles(s.seats)
      return
    }
    case 'swap': {
      const p = g.players.find((p) => p.seat === a.seat)
      const q = g.players.find((p) => p.seat === a.target)
      if (!p || !a.target) return
      if (q) q.seat = p.seat
      p.seat = a.target
      g.players.sort((a, b) => a.seat - b.seat)
      return
    }
    case 'lock':
      room.locked = !!a.value
      return
    case 'newGame':
      Object.assign(room, create(s.seats), { settings: s, locked: false })
      return
    case 'leave':
      throw Error('Склад демо можна змінювати в лобі.')
    case 'mvp':
      play(room, seat, a)
      mvp(room)
      return
  }
  play(room, seat, a)
}

// Complete a single decision or transition with the same rules as the live table.
// A choice already made by the visitor takes precedence over the example move.
export function step(room: Practice) {
  const { game: g, settings: s } = room
  const host = (type: string) => play(room, 0, { type })
  if (g.phase === 'LOBBY') {
    // A repeatable first deal for the chapter picker. Live games use the server's draw.
    applyWithDraw(() => 0, g, s, 0, { type: 'next' })
    return
  }
  if (g.phase === 'GAME_OVER') {
    if (!inDiscussion(g)) host('discussion')
    else if (!g.mvp) mvp(room)
    else interact(room, 0, { type: 'newGame' })
    return
  }
  if (g.phase === 'VOTE') return ballot(room)
  if (g.phase === 'DEAL' && g.players.some((p) => !p.role)) return host('dealRest')
  if (g.phase === 'SPEECH' && !g.turnDone) {
    const targets =
      g.day === 1
        ? s.seats === 4
          ? [4, 2]
          : [2, 7]
        : g.players
            .filter((p) => p.role === 'maniac' || p.role === 'don' || p.role === 'mafia')
            .map((p) => p.seat)
    const available = g.players.filter(
      (p) => alive(p) && p.seat !== g.speaker && !g.nominees.includes(p.seat),
    )
    const target = targets.find((n) => available.some((p) => p.seat === n)) ?? available[0]?.seat
    if (!g.nominated && !g.passed && target && (g.nominees.length < 2 || nominationRequired(g, s)))
      play(room, g.speaker, { type: 'nominate', target })
    host('confirmTurn')
    if (!g.notice || g.notice.actor !== g.speaker) host('next')
    return
  }
  if (!g.meeting && !g.turnDone && nightTurns.includes(g.phase) && actors(g).length) {
    const view = perspective(room, 0)
    const moves: Record<string, number> = {
      ESCORT: g.day === 1 ? (s.seats >= 9 ? 3 : 7) : 4,
      MAFIA: 8,
      DON: 1,
      SHERIFF: g.players.find((p) => p.role === 'don')?.seat ?? 4,
      DOCTOR: 1,
      DOCTOR_CHECK: 6,
      MANIAC: 0,
    }
    const preferred = Object.values(g.pending)[0] ?? Object.values(view.actions)[0] ?? moves[g.phase]
    for (const seat of actors(g)) {
      const list = view.targetsByActor?.[seat] ?? []
      const target = list.includes(preferred) ? preferred : list[0]
      if (target === undefined) continue
      if (g.pending[seat] !== target) play(room, 0, { type: 'pick', seat, target })
      play(room, 0, { type: 'accept', seat, target })
    }
    return host('confirmTurn')
  }
  if (g.outcome?.decide && !g.outcome.selected && tieChoices(g).length)
    play(room, 0, { type: 'tieBreak', target: tieChoices(g)[0] })
  host('next')
}

export function chapter(g: Game): Chapter {
  if (g.phase === 'GAME_OVER') return g.obsFinale ? 'end' : 'discussion'
  if (g.intro || g.meeting) return 'meet'
  switch (g.phase) {
    case 'LOBBY':
      return 'lobby'
    case 'DEAL':
      return 'deal'
    case 'SPEECH':
      return 'speech'
    case 'BEFORE_DEFENSE':
    case 'DEFENSE':
      return 'defense'
    case 'DECIDE':
    case 'VOTE':
      return 'vote'
    case 'RESULTS':
    case 'EXCLUSION':
    case 'DUEL':
      return 'results'
    case 'FAREWELL':
      return 'farewell'
    case 'NIGHT_START':
    case 'ESCORT':
      return 'night'
    case 'MAFIA':
    case 'DON':
      return 'mafia'
    case 'SHERIFF':
      return 'sheriff'
    case 'CHECK':
      return g.inspection?.phase === 'DON'
        ? 'mafia'
        : g.inspection?.phase === 'SHERIFF'
          ? 'sheriff'
          : 'doctor'
    case 'DOCTOR':
    case 'DOCTOR_CHECK':
    case 'MANIAC':
      return 'doctor'
    case 'WAKE':
    case 'DAWN':
      return 'wake'
    default:
      return 'day'
  }
}

export function example(at: Chapter, count = 8) {
  const room = create(count)
  const g = room.game
  for (let i = 0; i < 400; i++) {
    if (
      chapter(g) === at &&
      g.phase !== 'BEFORE_DEFENSE' &&
      g.phase !== 'DECIDE' &&
      !(at === 'meet' && !g.meeting)
    ) {
      // Jump without replaying announcements from earlier chapters.
      delete g.notice
      delete g.sunrise
      delete g.dealt
      return room
    }
    step(room)
  }
  throw Error('Не вдалося відкрити етап демо.')
}
