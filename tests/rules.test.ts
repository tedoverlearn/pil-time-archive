import { expect, test } from 'vitest'
import { chapter } from '../src/content/model'
import { countSolved, createProgress, evaluate, flattenSlots, gameReducer, getDraft } from '../src/game/rules'

function atPuzzle() {
  let progress = gameReducer(createProgress('青石', 'test-game'), { type: 'open-chapter' })
  for (const choiceId of ['enter', 'hearing-first', 'unfold', 'study']) {
    progress = gameReducer(progress, { type: 'reply', choiceId })
  }
  expect(progress.trail).toEqual(['window', 'scribe', 'hearing', 'desk'])
  return gameReducer(progress, { type: 'open-puzzle' })
}

test('checks slot associations, including two valid uses of Modena', () => {
  const question = chapter.questions[1]
  const answers = Object.fromEntries(flattenSlots(question).map((slot) => [slot.key, slot.answer]))
  expect(evaluate(question, answers).complete).toBe(true)
  answers['delay:reason'] = 'forum'
  expect(evaluate(question, answers).issues).toEqual(['delay:reason'])
})

test('preserves correct lines after a partial answer, then completes with the same assisted rewards', () => {
  let progress = atPuzzle()
  const first = chapter.questions[0]
  const slot = flattenSlots(first)[0]
  progress = gameReducer(progress, { type: 'place', slot: slot.key, option: slot.answer })
  progress = gameReducer(progress, { type: 'check' })
  expect(getDraft(progress, first.id).confirmed).toEqual([slot.key])
  expect(getDraft(progress, first.id).issues).toEqual(['contract:fragment'])
  expect(gameReducer(progress, { type: 'advance' })).toBe(progress)
  expect(gameReducer(progress, { type: 'place', slot: slot.key, option: 'delay-paper' })).toBe(progress)

  for (const question of chapter.questions) {
    progress = gameReducer(progress, { type: 'use-example' })
    expect(getDraft(progress, question.id).result).toBe('guided')
    progress = gameReducer(progress, { type: 'advance' })
  }

  expect(countSolved(progress)).toBe(3)
  expect(progress.stage).toBe('report')
  expect(progress.rewards).toEqual(chapter.rewardIds)
  expect(gameReducer(progress, { type: 'advance' })).toBe(progress)
})
