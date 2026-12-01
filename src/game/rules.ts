import { z } from 'zod'
import { chapter, type Chapter, type Puzzle } from '../content/model'

export const stages = ['ready', 'dialogue', 'study', 'puzzle', 'report'] as const

export const draftSchema = z.object({
  answers: z.record(z.string(), z.string()),
  confirmed: z.array(z.string()),
  issues: z.array(z.string()),
  attempts: z.number().int().nonnegative(),
  hintLevel: z.number().int().min(0).max(2),
  result: z.enum(['verified', 'guided']).nullable(),
})

export const chapterProgressSchema = z.object({
  runId: z.string().min(1),
  name: z.string().min(1).max(20),
  stage: z.enum(stages),
  dialogueId: z.string(),
  trail: z.array(z.string()),
  questionIndex: z.number().int().nonnegative(),
  drafts: z.record(z.string(), draftSchema),
  rewards: z.array(z.string()),
})

export function validChapterProgress(value: Progress, content: Chapter) {
  const knownScenes = new Set(content.dialogue.map((scene) => scene.id))
  const pastQuestions = content.questions.slice(0, value.questionIndex)
  return value.questionIndex < content.questions.length &&
    knownScenes.has(value.dialogueId) &&
    value.trail.every((id) => knownScenes.has(id)) &&
    pastQuestions.every(({ id }) => !!value.drafts[id]?.result) &&
    (value.stage !== 'report' || content.questions.every(({ id }) => !!value.drafts[id]?.result))
}

export const progressSchema = chapterProgressSchema.refine((value) => validChapterProgress(value, chapter), '章节记录不完整')

export type Progress = z.infer<typeof chapterProgressSchema>
export type Draft = z.infer<typeof draftSchema>

export type GameAction =
  | { type: 'open-chapter' }
  | { type: 'reply'; choiceId: string }
  | { type: 'open-puzzle' }
  | { type: 'place'; slot: string; option: string }
  | { type: 'remove'; slot: string }
  | { type: 'arrange'; order: string[] }
  | { type: 'clear-unconfirmed' }
  | { type: 'check' }
  | { type: 'hint' }
  | { type: 'use-example' }
  | { type: 'advance' }

const emptyDraft: Draft = {
  answers: {},
  confirmed: [],
  issues: [],
  attempts: 0,
  hintLevel: 0,
  result: null,
}

export function createProgress(name: string, runId: string, content = chapter): Progress {
  return {
    runId,
    name: name.trim().slice(0, 20) || '调查员',
    stage: 'ready',
    dialogueId: content.firstScene,
    trail: [content.firstScene],
    questionIndex: 0,
    drafts: {},
    rewards: [],
  }
}

export function flattenSlots(question: Puzzle) {
  return question.rows.flatMap((row) => row.slots.map((slot) => ({
    ...slot,
    key: slotKey(row.id, slot.groupId),
    label: row.label,
  })))
}

export function slotKey(rowId: string, groupId: string) {
  return rowId + ':' + groupId
}

export function evaluate(question: Puzzle, answers: Draft['answers']) {
  const confirmed: string[] = []
  const issues: string[] = []
  for (const slot of flattenSlots(question)) {
    if ((slot.optional && !answers[slot.key]) || [slot.answer, ...slot.alternatives].includes(answers[slot.key])) confirmed.push(slot.key)
    else issues.push(slot.key)
  }
  return { confirmed, issues, complete: issues.length === 0 }
}

export function getDraft(progress: { drafts: Record<string, Draft> }, questionId: string) {
  return progress.drafts[questionId] ?? emptyDraft
}

export function countSolved(progress: Progress) {
  return chapter.questions.filter((question) => getDraft(progress, question.id).result).length
}

export function routesFor(content: Chapter) {
  return {
    intro: `/chapters/${content.id}`,
    dialogue: `/chapters/${content.id}/dialogue`,
    study: `/chapters/${content.id}/study`,
    receipt: `/chapters/${content.id}/receipt`,
    task: (index: number) => `/play/${content.id}/${content.questions[index].id}`,
  }
}

export function resumePath(progress: Progress, content = chapter) {
  const pathsForChapter = routesFor(content)
  const paths: Record<Progress['stage'], string> = {
    ready: pathsForChapter.intro,
    dialogue: pathsForChapter.dialogue,
    study: pathsForChapter.study,
    puzzle: pathsForChapter.task(progress.questionIndex),
    report: pathsForChapter.receipt,
  }
  return paths[progress.stage]
}

export function gameReducer(progress: Progress, action: GameAction, content = chapter): Progress {
  if (action.type === 'open-chapter' && progress.stage === 'ready') return { ...progress, stage: 'dialogue' }
  if (action.type === 'open-puzzle' && progress.stage === 'study') return { ...progress, stage: 'puzzle' }
  if (action.type === 'reply' && progress.stage === 'dialogue') {
    const scene = content.dialogue.find((item) => item.id === progress.dialogueId)
    const choice = scene?.choices.find((item) => item.id === action.choiceId)
    if (!choice) return progress
    if (choice.next === null) return { ...progress, stage: 'study' }
    return { ...progress, dialogueId: choice.next, trail: [...progress.trail, choice.next] }
  }
  if (progress.stage !== 'puzzle') return progress

  const question = content.questions[progress.questionIndex]
  const draft = getDraft(progress, question.id)
  const setDraft = (next: Draft): Progress => ({
    ...progress,
    drafts: { ...progress.drafts, [question.id]: next },
  })

  if (action.type === 'advance' && draft.result) {
    if (progress.questionIndex + 1 < content.questions.length) {
      return { ...progress, questionIndex: progress.questionIndex + 1 }
    }
    return { ...progress, stage: 'report', rewards: [...content.rewardIds] }
  }
  const next = reviseDraft(question, draft, action)
  return next === draft ? progress : setDraft(next)
}

export function getOrder(question: Puzzle, draft: Draft) {
  const slots = flattenSlots(question).filter((slot) => slot.groupId === question.sortGroup)
  const group = question.groups.find(({ id }) => id === question.sortGroup)
  const supplied = slots.map((slot) => draft.answers[slot.key])
  const available = group?.options.map(({ id }) => id) ?? []
  const unplaced = available.filter((id) => !supplied.includes(id))
  return supplied.map((id, index) => available.includes(id) && supplied.indexOf(id) === index ? id : unplaced.shift() ?? available[index])
}

export function reviseDraft(question: Puzzle, draft: Draft, action: GameAction): Draft {
  if (draft.result) return draft
  switch (action.type) {
    case 'place': {
      const target = flattenSlots(question).find((slot) => slot.key === action.slot)
      const matches = question.groups.find((group) => group.id === target?.groupId)
      if (!target || draft.confirmed.includes(target.key) || !matches?.options.some((option) => option.id === action.option)) {
        return draft
      }
      return {
        ...draft,
        answers: { ...draft.answers, [target.key]: action.option },
        issues: draft.issues.filter((key) => key !== target.key),
      }
    }
    case 'remove': {
      if (!draft.answers[action.slot] || draft.confirmed.includes(action.slot)) return draft
      const answers = { ...draft.answers }
      delete answers[action.slot]
      return { ...draft, answers, issues: draft.issues.filter((key) => key !== action.slot) }
    }
    case 'arrange': {
      const slots = flattenSlots(question).filter((slot) => slot.groupId === question.sortGroup)
      const available = getOrder(question, draft)
      if (!slots.length || action.order.length !== slots.length || new Set(action.order).size !== slots.length ||
          action.order.some((option) => !available.includes(option)) ||
          slots.some((slot, index) => draft.confirmed.includes(slot.key) && draft.answers[slot.key] !== action.order[index])) return draft
      const answers = { ...draft.answers, ...Object.fromEntries(slots.map((slot, i) => [slot.key, action.order[i]])) }
      return { ...draft, answers, issues: draft.issues.filter((key) => draft.answers[key] === answers[key]) }
    }
    case 'check': {
      const sorted = flattenSlots(question).filter((slot) => slot.groupId === question.sortGroup)
      const answers = { ...draft.answers, ...Object.fromEntries(sorted.map((slot, index) => [slot.key, getOrder(question, draft)[index]])) }
      const result = evaluate(question, answers)
      const firstRowWithIssue = question.rows.find((row) =>
        row.slots.some((slot) => result.issues.includes(slotKey(row.id, slot.groupId))),
      )
      const issues = firstRowWithIssue?.slots
        .map((slot) => slotKey(firstRowWithIssue.id, slot.groupId))
        .filter((key) => result.issues.includes(key)) ?? []
      return {
        ...draft,
        answers,
        confirmed: result.confirmed,
        issues,
        attempts: draft.attempts + 1,
        hintLevel: result.complete ? draft.hintLevel : Math.min(2, Math.max(draft.hintLevel, draft.attempts + 1)),
        result: result.complete ? 'verified' : null,
      }
    }
    case 'hint':
      return { ...draft, hintLevel: Math.min(2, draft.hintLevel + 1) }
    case 'clear-unconfirmed':
      return {
        ...draft,
        answers: Object.fromEntries(Object.entries(draft.answers).filter(([key]) => draft.confirmed.includes(key))),
        issues: [],
      }
    case 'use-example': {
      const slots = flattenSlots(question)
      return {
        ...draft,
        answers: { ...Object.fromEntries(slots.map((slot) => [slot.key, slot.answer])), ...Object.fromEntries(
          Object.entries(draft.answers).filter(([key]) => draft.confirmed.includes(key)),
        ) },
        confirmed: slots.map((slot) => slot.key),
        issues: [],
        result: 'guided',
      }
    }
    default:
      return draft
  }
}
