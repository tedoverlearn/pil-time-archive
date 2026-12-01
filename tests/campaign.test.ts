import { expect, test } from 'vitest'
import { chapter, chapters, counterfactuals } from '../src/content/model'
import {
  campaignReducer, campaignSchema, collected, createCampaign, earnedAchievements, endingDecision,
  migrateChapterSave, nextChapter, unlocked, type Campaign, type Signing,
} from '../src/game/campaign'
import { createProgress, evaluate, flattenSlots, getDraft, getOrder, reviseDraft, type GameAction } from '../src/game/rules'

function finishChapter(progress: Campaign, id: string) {
  const model = chapters.find((item) => item.id === id)!
  const send = (action: GameAction) => { progress = campaignReducer(progress, { type: 'chapter', id, action }) }
  send({ type: 'open-chapter' })
  let scene: string | null = model.firstScene
  while (scene) {
    const choice: { id: string; next: string | null } = model.dialogue.find((item) => item.id === scene)!.choices[0]
    send({ type: 'reply', choiceId: choice.id })
    scene = choice.next
  }
  send({ type: 'open-puzzle' })
  for (const _question of model.questions) {
    send({ type: 'use-example' })
    send({ type: 'advance' })
  }
  return progress
}

test('unlocks chapters in order and never grants a locked chapter rewards', () => {
  let progress = createCampaign('校勘员', 'test-campaign')
  expect(unlocked(progress, 'CH00')).toBe(true)
  expect(unlocked(progress, 'CH01')).toBe(false)
  expect(campaignReducer(progress, { type: 'chapter', id: 'CH05', action: { type: 'open-chapter' } })).toBe(progress)
  for (const { id } of chapters) {
    expect(nextChapter(progress)?.id).toBe(id)
    progress = finishChapter(progress, id)
  }
  expect(nextChapter(progress)).toBeUndefined()
  expect(collected(progress).size).toBe(46)
  expect(campaignSchema.safeParse(progress).success).toBe(true)
  expect(earnedAchievements(progress)).toEqual(['two-links'])
  expect(earnedAchievements(campaignReducer(progress, { type: 'read-court-source' }))).toEqual(['two-links', 'disposition'])
})

test('legacy CH01 stays resumable and CH02 stays locked until the prologue is archived', () => {
  const initial = createProgress('旧档', 'legacy-reader', chapter)
  const archived = finishChapter(migrateChapterSave(initial), 'CH01').records.CH01
  const progress = migrateChapterSave(archived)
  expect(progress.records.CH01).toEqual(archived)
  expect(unlocked(progress, 'CH00')).toBe(true)
  expect(unlocked(progress, 'CH01')).toBe(true)
  expect(unlocked(progress, 'CH02')).toBe(false)
  expect(unlocked(finishChapter(progress, 'CH00'), 'CH02')).toBe(true)
})

test('signature checks evidence, both optional routes and explicit conflict consent', () => {
  const completed = chapters.reduce((result, item) => finishChapter(result, item.id), createCampaign('复核人', 'finale'))
  const opened = campaignReducer(completed, { type: 'open-finale' })
  const evidence: Signing = { release: 'parallel', known: 'no-judgment', pending: 'third-party', conflictAccepted: false }
  const parallel = campaignReducer(opened, { type: 'edit-signature', signing: evidence })
  expect(endingDecision(parallel).missing).toEqual(['任选一份反事实副本并核对。'])
  for (const question of counterfactuals) {
    let progress = campaignReducer(parallel, { type: 'choose-variant', id: question.id })
    progress = campaignReducer(progress, { type: 'counterfactual', id: question.id, action: { type: 'use-example' } })
    expect(endingDecision(progress).ending).toBe('A')
    const signed = campaignReducer(progress, { type: 'sign' })
    expect(signed.finale.history.at(-1)?.ending).toBe('A')
    expect(earnedAchievements(signed)).toContain('one-change')
    expect(campaignReducer(signed, { type: 'sign' })).toBe(signed)
    expect(campaignReducer(signed, { type: 'revise-signature' }).records).toBe(signed.records)
  }
  const conditional = campaignReducer(opened, { type: 'edit-signature', signing: { ...evidence, release: 'conditional' } })
  expect(endingDecision(conditional).ending).toBe('B')
  const unconfirmed = campaignReducer(opened, { type: 'edit-signature', signing: { ...evidence, release: 'merged' } })
  expect(campaignReducer(unconfirmed, { type: 'sign' })).toBe(unconfirmed)
  const merged = campaignReducer(unconfirmed, { type: 'edit-signature', signing: { ...unconfirmed.finale.signing, conflictAccepted: true } })
  expect(endingDecision(merged).ending).toBe('C')
})

test('sorting and alternative evidence are validated through the shared worksheet rules', () => {
  const sort = chapters[4].questions[1]
  const empty = getDraft({ drafts: {} }, sort.id)
  expect(getOrder(sort, empty)).toEqual(['o0', 'o1', 'o2'])
  let draft = reviseDraft(sort, empty, { type: 'arrange', order: ['o1', 'o2', 'o0'] })
  draft = reviseDraft(sort, draft, { type: 'check' })
  expect(draft.confirmed).toContain('r0:g0')
  expect(reviseDraft(sort, draft, { type: 'arrange', order: ['o2', 'o1', 'o0'] })).toBe(draft)
  const audit = chapters[5].questions[2]
  const withAlternatives = Object.fromEntries(flattenSlots(audit).map((slot) => [slot.key, slot.alternatives[0] ?? slot.answer]))
  expect(evaluate(audit, withAlternatives).complete).toBe(true)
})
