import { publicPath, demoSite } from './publicPath'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  Clapperboard,
  Eye,
  Pause,
  Play,
  Proportions,
  RotateCcw,
  Settings,
  Check,
  UsersRound,
  X,
} from 'lucide-react'
import { themes, type Act } from '../../shared/model'
import {
  chapter,
  chapters,
  demoSizes,
  example,
  interact,
  perspective,
  step,
  type Chapter,
  type Practice,
} from './demoGame'
import { gameText, tr, useLanguage } from './i18n'
import Table from './Table'
import { Modal } from './main'
import { SceneSettings } from './Scene'
import { rules } from './rules'
import { useLite } from './Noir'
import './demo.css'

const query = new URLSearchParams(location.search)
function initial() {
  const phase = query.get('chapter')
  const room = example(
    phase && Object.hasOwn(chapters, phase) ? (phase as Chapter) : 'lobby',
    Number(query.get('seats')),
  )
  const theme = query.get('theme'),
    layout = query.get('layout')
  if (theme && Object.hasOwn(themes, theme)) room.settings.theme = theme
  if (layout === 'auto' || layout === 'standard') room.settings.cardLayout = layout
  return room
}

const help: Record<Chapter, string> = {
  lobby: 'Перетягніть картку на інше місце або роздайте ролі.',
  deal: 'Спробуйте поміняти ролі місцями, а потім підтвердьте роздачу.',
  meet: 'Перемкніться на OBS, щоб побачити представлення ролей.',
  day: 'Спробуйте кнопки ведучого або виберіть місце гравця. «Далі» зробить один хід за вас.',
  speech: 'Клацніть картку, щоб виставити підозрюваного. Ведучий підтверджує вибір.',
  defense: 'Підозрювані захищаються по черзі. Ведучий може передати слово раніше.',
  vote: 'Оберіть підозрюваного до завершення відліку. Інші учасники проголосують автоматично.',
  results: 'У підсумках видно кожен голос. Перейдіть до прощальної промови.',
  farewell: 'Останнє слово перед вибуттям. Натисніть «Далі», щоб побачити вирок.',
  night: 'Ведучий відкриває ходи по черзі. Спокусниця може заблокувати чужу дію.',
  mafia: 'Оберіть ціль із місця Дона. Якщо мафіозі кілька, усі мають погодитися.',
  sheriff: 'Перевірте підозрюваного з місця шерифа. «Далі» підтвердить хід.',
  doctor: 'Лікар спочатку лікує, потім шукає маніяка. Вибір можна змінити до підтвердження.',
  wake: 'Ведучий звіряє нічні рішення та будить місто.',
  end: 'Перегляньте ролі та перейдіть до обговорення.',
  discussion: 'Проголосуйте за MVP або перегляньте підсумки партії.',
}

function displayOptions({
  theme,
  cardLayout,
  obsHeight,
  obsBar,
  effects,
  spoilers,
  obsNight,
  reveal,
}: Practice['settings']) {
  return { theme, cardLayout, obsHeight, obsBar, effects, spoilers, obsNight, reveal }
}

export default function Demo() {
  const language = useLanguage()
  const [room, setRoom] = useState(initial)
  const [seat, watch] = useState(0)
  const [config, configure] = useState(false)
  const graphics = useLite(room.settings.effects, 'demo-lite')
  const [generation, restart] = useState(0)
  const [auto, run] = useState(false)
  const [error, warn] = useState('')
  const [past, remember] = useState<Practice[]>([])
  const [future, ahead] = useState<Practice[]>([])
  const view = perspective(room, seat)
  view.undo = !!past.length
  view.redo = !!future.length
  const at = chapter(room.game)
  const done = !!room.game.mvp
  const phase = room.game.phase
  const hint = done
    ? 'Гру завершено. Спробуйте інший етап або почніть з лобі.'
    : !room.game.meeting && phase === 'MANIAC'
      ? 'Маніяк може напасти або пропустити хід.'
      : !room.game.meeting && phase === 'DON'
        ? 'Дон шукає шерифа. Оберіть гравця для перевірки.'
        : phase === 'CHECK'
          ? 'Перевірку завершено. Натисніть «Далі», щоб продовжити.'
          : phase === 'DECIDE'
            ? 'Ведучий запускає відлік для голосування.'
            : at === 'doctor' && !room.settings.roles.maniac
              ? 'Лікар обирає, кого лікувати. Вибір можна змінити до підтвердження.'
              : help[at]
  function jump(to: Chapter, count = room.settings.seats) {
    run(false)
    const next = example(to, count)
    Object.assign(next.settings, displayOptions(room.settings))
    setRoom(next)
    if (seat > 0 && !next.game.players.some((p) => p.seat === seat)) watch(0)
    restart((i) => i + 1)
    remember([])
    ahead([])
    warn('')
  }
  function travel(back: boolean) {
    const source = back ? past : future
    const previous = source.at(-1)
    if (!previous) return
    run(false)
    warn('')
    if (back) {
      remember(source.slice(0, -1))
      ahead([...future, room])
    } else {
      ahead(source.slice(0, -1))
      remember([...past, room])
    }
    const copy = structuredClone(previous)
    Object.assign(copy.settings, displayOptions(room.settings))
    if (copy.game.timer.end) copy.game.timer.end = Date.now() + 1000 * copy.game.timer.seconds
    setRoom(copy)
  }
  function change(apply: (draft: Practice) => void) {
    const draft = structuredClone(room)
    try {
      apply(draft)
      if (seat > 0 && !draft.game.players.some((p) => p.seat === seat)) watch(0)
      remember([...past.slice(-98), room])
      ahead([])
      setRoom(draft)
      warn('')
      if (draft.game.mvp) run(false)
    } catch (e) {
      run(false)
      warn((e as Error).message)
    }
  }
  const act: Act = (type, extra) => {
    run(false)
    if (type === 'undo' || type === 'redo') return travel(type === 'undo')
    if (type === 'newGame') return jump('lobby')
    if (type === 'effects') return graphics.change(!graphics.simplified)
    if (type === 'spoilers' || type === 'obsNight' || type === 'reveal') {
      setRoom((old) => ({ ...old, settings: { ...old.settings, [type]: !old.settings[type] } }))
      return
    }
    if (['theme', 'cardLayout', 'obsBar', 'obsHeight'].includes(type)) {
      setRoom((old) => ({ ...old, settings: { ...old.settings, [type]: extra?.value } }))
      return
    }
    change((draft) => interact(draft, seat, { type, ...extra }))
  }
  useEffect(() => {
    const g = room.game
    if (!auto && g.phase !== 'VOTE') return
    const delay =
      g.phase === 'VOTE'
        ? Math.max(0, g.timer.end - Date.now())
        : g.phase === 'CHECK'
          ? 7600
          : g.phase === 'DAWN'
            ? 10000
            : g.phase === 'SPEECH' && !g.turnDone
              ? 2400
              : 4300
    const timer = window.setTimeout(() => change(step), delay)
    return () => clearTimeout(timer)
  }, [room, auto])
  function exit() {
    if (demoSite) return location.assign(publicPath + (language === 'en' ? 'en/' : ''))
    window.close()
    if (!window.closed) location.assign('/setup?lang=' + language)
  }
  return (
    <main className="demo">
      <section className="demo-nav" aria-label={tr('Демо гри')}>
        <div className="demo-row">
          <strong>
            <Clapperboard />
            {tr('Демо')}
          </strong>
          <label className="demo-view">
            <Eye />
            <select
              value={seat}
              aria-label={tr('Дивитися як')}
              onChange={(e) => {
                watch(+e.target.value)
                warn('')
              }}
            >
              <option value={0}>{tr('Ведучий')}</option>
              <option value={-1}>OBS</option>
              {view.players
                .filter((p) => p.seat)
                .map((p) => (
                  <option key={p.seat} value={p.seat}>
                    №{p.seat} · {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="demo-chapter">
            <select
              value={at}
              aria-label={tr('Етап демо')}
              onChange={(e) => jump(e.target.value as Chapter)}
            >
              {Object.entries(chapters).map(([k, v]) => (
                <option key={k} value={k}>
                  {tr(v)}
                </option>
              ))}
            </select>
          </label>
          <label className="demo-theme">
            <select
              aria-label={tr('Тема')}
              value={room.settings.theme}
              onChange={(e) => act('theme', { value: e.target.value })}
            >
              {Object.entries(themes).map(([id, name]) => (
                <option key={id} value={id}>
                  {tr(name)}
                </option>
              ))}
            </select>
          </label>
          <label className="demo-layout" title={tr('Картки за загальним столом')}>
            <Proportions />
            <select
              aria-label={tr('Картки за загальним столом')}
              value={room.settings.cardLayout}
              onChange={(e) => act('cardLayout', { value: e.target.value })}
            >
              <option value="wide">16:9</option>
              <option value="standard">4:3</option>
              <option value="auto">{tr('Авто')}</option>
            </select>
          </label>
          <label className="demo-size" title={tr('Кількість місць')}>
            <UsersRound />
            <select
              aria-label={tr('Кількість місць')}
              value={room.settings.seats}
              onChange={(e) => jump(at, +e.target.value)}
            >
              {demoSizes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="demo-tools">
            <button title={tr('Почати з лобі')} onClick={() => jump('lobby')}>
              <RotateCcw />
            </button>
            <button title={tr('На крок назад')} disabled={!past.length} onClick={() => travel(true)}>
              <ChevronLeft />
            </button>
            <button
              aria-pressed={auto}
              title={tr('Автопоказ')}
              onClick={() => {
                if (done) jump('lobby')
                run(!auto)
              }}
            >
              {auto ? <Pause /> : <Play />}
              <span>{auto ? tr('Пауза') : tr('Автопоказ')}</span>
            </button>
            <button
              className="demo-next"
              title={done ? tr('Нова гра') : tr('Далі')}
              onClick={() => {
                run(false)
                if (done) jump('lobby')
                else change(step)
              }}
            >
              <span>{done ? tr('Нова гра') : tr('Далі')}</span>
              <ArrowRight />
            </button>
          </div>
          <button
            className="demo-settings"
            title={tr('Налаштування демо')}
            aria-haspopup="dialog"
            onClick={() => {
              run(false)
              configure(true)
            }}
          >
            <Settings />
          </button>
          <button className="demo-close" title={tr('Вийти з демо')} onClick={exit}>
            <X />
          </button>
        </div>
        <p role="status" className={error ? 'warn' : ''}>
          {error ? gameText(error) : tr(hint)}
        </p>
      </section>
      <div className="demo-table" inert={config} onPointerDown={() => run(false)}>
        <Table
          key={generation + ':' + seat}
          user={view.user}
          id="demo"
          demo={{ view, act, graphics, config }}
        />
      </div>
      {config && (
        <Modal title={tr('Налаштування демо')} close={() => configure(false)}>
          <div className="editor demo-options">
            <SceneSettings
              settings={room.settings}
              obsOnly
              change={(type, value) => act(type, { value })}
            />
            {(['spoilers', 'obsNight', 'reveal', 'effects'] as const).map((key) => {
              const checked = key === 'effects' ? !graphics.simplified : room.settings[key]
              return (
                <button
                  key={key}
                  className="rule-toggle"
                  aria-pressed={checked}
                  title={tr(rules[key][1])}
                  disabled={key === 'effects' && graphics.forced}
                  onClick={() => act(key)}
                >
                  {checked && <Check />}
                  <span>{tr(rules[key][0])}</span>
                </button>
              )
            })}
            {graphics.prefers && <small>{tr('Зменшення руху увімкнено в системі.')}</small>}
            <button className="primary" onClick={() => configure(false)}>
              {tr('Готово')}
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
