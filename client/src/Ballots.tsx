import { tr, gameText } from './i18n'
import { useEffect, useLayoutEffect, useState } from 'react'
import { ArrowRight, Vote, X } from 'lucide-react'
import type { Act, Ballot, View } from '../../shared/model'

function Round({ v, round, details }: { v: View; round: Ballot; details: boolean }) {
  const { candidates, voters, votes } = round
  const cast = Object.keys(votes).length
  const rows = candidates
    .map((target) => ({
      target,
      from: voters.filter((n) => votes[n] === target),
    }))
    .sort((a, b) => b.from.length - a.from.length)
  const absent = voters.filter((n) => !votes[n])
  const name = (n: number) => v.players.find((p) => p.seat === n)?.name
  const seats = (list: number[], voters = false) =>
    list.map((n) => (
      <span key={n} className={n === v.me ? 'own-vote' : ''}>
        №{n}
        {details && <span data-private> {name(n)}</span>}
        {voters && round.automatic?.includes(n) && <small>{tr('авто')}</small>}
      </span>
    ))
  return (
    <div
      data-dense={
        (details && (candidates.length > 7 || (voters.length > 10 && candidates.length > 4))) ||
        undefined
      }
      className={details ? 'ballot details' : 'ballot'}
    >
      <strong>
        {round.revote ? tr('Переголосували') : tr('Проголосували')} {cast}/{voters.length}
      </strong>
      {details && (
        <div className="vote-key">
          <span>{tr('Хто голосував')}</span>
          <span>{tr('За кого')}</span>
          <span>{tr('Голоси')}</span>
        </div>
      )}
      {rows.map(
        ({ target, from }) =>
          (details || v.phase === 'RESULTS' || !!from.length) && (
            <div
              key={target}
              className={
                'ballot-pair' +
                (from.length > 0 && from.length === rows[0].from.length ? ' leading' : '')
              }
            >
              <div>{from.length ? seats(from, true) : '—'}</div>
              <ArrowRight aria-label={tr('за')} />
              <div>{seats([target])}</div>
              <b aria-label={tr('Голосів · ') + from.length}>{from.length}</b>
            </div>
          ),
      )}
      {!!absent.length && (
        <div className="absent">
          {tr('Без голосу ')}
          {seats(absent)}
          {candidates.length > 0 && (
            <span>
              {tr('→ авто за №')}
              {candidates.at(-1)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function liveRound(v: View): Ballot {
  return {
    day: v.day,
    revote: !!v.duel.length,
    voters: v.actors,
    votes: v.votes,
    candidates: v.nominees,
  }
}

// Players dismiss their own results. The host controls the shared OBS sheet.
export function useResults(v: View | undefined, act: Act) {
  const [local, setLocal] = useState(false)
  // Snapshot visibility on entering a result or farewell only. Toggling the
  // panel on OBS must not dismiss or reopen a player's copy mid-read.
  useLayoutEffect(
    () => setLocal(!v?.resultsHidden),
    [v?.user, v?.phase, v?.speaker, v?.outcome?.ballot, v?.outcome?.message],
  )
  if (!v || (v.phase !== 'RESULTS' && v.phase !== 'FAREWELL') || v.outcome?.ballot === undefined) return
  const open = v.user === 'play' ? local : !v.resultsHidden
  const toggle = () => {
    if (v.user === 'host') act('resultsVisible', { value: !open })
    if (v.user === 'play') setLocal(!open)
  }
  return { open, toggle }
}

export function LiveVotes({ v, seconds }: { v: View; seconds: number }) {
  if (v.user === 'broadcast')
    return v.phase === 'VOTE' && v.timer.end && seconds > 0 ? (
      <div className="air-countdown" role="timer" aria-label={tr('Залишилось секунд')}>
        <span key={v.timer.end + ':' + seconds}>{seconds}</span>
      </div>
    ) : null
  if (v.phase === 'DECIDE')
    return (
      <section className="verdict" role="status">
        {v.nominees.length > 1 ? (
          <>
            <b>{v.nominees.map((n) => '№' + n).join(' · ')}</b>
            <span>
              {v.settings.sequential
                ? tr('Голосуємо по черзі, по ') +
                  v.settings.candidateSeconds +
                  tr(' с на кожного. У вас один голос.')
                : tr('Визначтеся перед стартом. Ведучий запустить голосування на ') +
                  v.settings.voteSeconds +
                  tr(' с.')}
            </span>
            <span>
              {tr('Без вибору → №')}
              {v.nominees.at(-1)}
            </span>
          </>
        ) : (
          tr('Для голосування потрібно щонайменше двоє підозрюваних.')
        )}
      </section>
    )
  if (v.phase !== 'VOTE') return null
  const round = liveRound(v)
  return (
    <section aria-live="polite" aria-label={tr('Хто за кого голосує')}>
      {v.voteQueue?.length ? (
        <div className="vote-current">
          <b>
            {tr('Голосуємо за №')}
            {v.voteQueue[0]}
          </b>
          <span>
            {v.nominees.indexOf(v.voteQueue[0]) + 1}
            {tr(' з ')}
            {v.nominees.length}
          </span>
          {v.voteQueue.length > 1 && (
            <span>
              {tr('Далі №')}
              {v.voteQueue[1]}
            </span>
          )}
        </div>
      ) : null}
      <progress
        className="vote-time"
        aria-label={tr('Залишилось секунд')}
        value={seconds}
        max={v.timer.seconds}
      />
      <Round v={v} round={round} details={false} />
    </section>
  )
}

export function BallotHistory({ v }: { v: View }) {
  const rounds = [...(v.ballots ?? [])]
  const live = v.phase === 'VOTE'
  if (live) rounds.push(liveRound(v))
  return (
    <div className="ballot-history">
      <small>{tr('Виборці → підозрюваний · кількість голосів')}</small>
      {rounds
        .map((round, i) => (
          <section key={i}>
            <h3>
              {tr('День ')}
              {round.day} · {round.revote ? tr('Переголосування') : tr('Голосування')}{' '}
              {live && i === rounds.length - 1 && tr('· триває')}
            </h3>
            <Round v={v} round={round} details />
          </section>
        ))
        .reverse()}
    </div>
  )
}

export function Results({ v, close }: { v: View; close: () => void }) {
  const obs = v.user === 'broadcast'
  const index = v.outcome?.ballot
  const result = index === undefined ? undefined : v.ballots?.[index]
  const title = result?.revote ? tr('Результати переголосування') : tr('Результати голосування')
  useEffect(() => {
    if (obs) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [obs, close])
  return (
    <div className="cover result-cover" onClick={obs ? undefined : close}>
      <section
        className={'vote-sheet results ' + (v.settings.effects ? 'animate' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-private
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <small>
            <Vote />
            {tr(' День ')}
            {v.day} · {title}
          </small>
          <h2>{gameText(v.outcome?.message ?? '')}</h2>
          {!obs && (
            <button aria-label={tr('Закрити результати')} onClick={close} autoFocus>
              <X />
            </button>
          )}
        </header>
        {result && <Round v={v} round={result} details />}
        {!obs && (
          <button className="result-dismiss" onClick={close}>
            {tr('Повернутись до столу')}
          </button>
        )}
      </section>
    </div>
  )
}
