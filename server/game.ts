import { randomInt } from 'node:crypto'
import { applyWithDraw } from '../shared/game'

export { actors, check, closeVote, exclude, lobby, project, winners } from '../shared/game'

// Live deals always draw on the server. The offline tutorial can replay a fixed deck.
export const apply = applyWithDraw.bind(null, randomInt)
