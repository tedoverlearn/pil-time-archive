import { z } from 'zod'
import italy from './chapters/italy.json'
import prologue from './chapters/prologue.json'
import port from './chapters/port.json'
import schools from './chapters/schools.json'
import modern from './chapters/modern.json'
import digital from './chapters/digital.json'
import libraryData from './library.json'
import entries from './archive-entries.json'
import sourceData from './bibliography.json'
import casesData from './cases.json'
import timelineData from './timeline.json'
import counterfactualData from './counterfactuals.json'

const sourceSchema = z.object({
  id: z.string(), title: z.string(), credit: z.string(), locator: z.string(), url: z.url(),
  links: z.array(z.object({ label: z.string(), url: z.url() })).nonempty(),
})
const libraryEntry = z.object({
  id: z.string(), title: z.string(), label: z.string(), body: z.string(),
  sourceIds: z.array(z.string()), relatedIds: z.array(z.string()).default([]),
})
const groupSchema = z.object({
  id: z.string(), title: z.string(),
  options: z.array(z.object({ id: z.string(), label: z.string() })).nonempty(),
})
const puzzleSchema = z.object({
  id: z.string(), title: z.string(), prompt: z.string(),
  groups: z.array(groupSchema).nonempty(),
  rows: z.array(z.object({
    id: z.string(), label: z.string(),
    slots: z.array(z.object({
      groupId: z.string(), answer: z.string(), alternatives: z.array(z.string()).default([]),
      optional: z.boolean().default(false), hint: z.string(),
    })).nonempty(),
  })).nonempty(),
  hint: z.string(), explanation: z.string(), sourceIds: z.array(z.string()),
  mode: z.enum(['slots', 'choice', 'compare', 'tag', 'order']).default('slots'),
  sortGroup: z.string().optional(),
  comparison: z.array(z.string()).optional(),
  caseId: z.string().optional(),
})
const chapterSchema = z.object({
  id: z.string(), number: z.string(), title: z.string(), period: z.string(), objective: z.string(),
  location: z.string().default('博洛尼亚 · 摩德纳'),
  caseId: z.string(), caseIds: z.array(z.string()).optional(),
  knowledgeIds: z.array(z.string()), rewardIds: z.array(z.string()).nonempty(),
  firstScene: z.string(),
  dialogue: z.array(z.object({
    id: z.string(), speaker: z.string(), text: z.string(),
    choices: z.array(z.object({ id: z.string(), label: z.string(), next: z.string().nullable() })).nonempty(),
  })).nonempty(),
  questions: z.array(puzzleSchema).nonempty(), closing: z.string(),
}).transform((item) => ({ ...item, caseIds: item.caseIds ?? [item.caseId] }))
const caseSchema = z.object({
  id: z.string(), title: z.string(), category: z.string(), facts: z.array(z.string()).nonempty(),
  issue: z.string(), analysis: z.string(), takeaway: z.string(), sourceIds: z.array(z.string()).nonempty(),
})
const timelineSchema = z.object({
  id: z.string(), date: z.string(), kind: z.string(), body: z.string(), chapter: z.string(),
  sourceIds: z.array(z.string()).nonempty(),
})

export type Chapter = z.infer<typeof chapterSchema>
export type Puzzle = z.infer<typeof puzzleSchema>
export type LibraryEntry = z.infer<typeof libraryEntry>
export type CaseFile = z.infer<typeof caseSchema>

export const chapters = z.array(chapterSchema).parse([prologue, italy, port, schools, modern, digital])
export const chapter = chapters[1]
export const chapterById = new Map(chapters.map((item) => [item.id, item]))
const legacyRelations: Record<string, string[]> = {
  accursius: ['K04'], bartolus: ['K04', 'K05'], K04: ['C01A', 'K01', 'K05'], K05: ['C01A', 'K11', 'K18'],
}
const caseFiles = z.array(caseSchema).parse(casesData)
export const library = {
  case: caseFiles[1],
  cases: caseFiles,
  people: z.array(libraryEntry).parse([...libraryData.people, ...entries.people]
    .map((item) => ({ relatedIds: legacyRelations[item.id], ...item }))),
  knowledge: z.array(libraryEntry).parse([...libraryData.knowledge, ...entries.knowledge]
    .map((item) => ({ relatedIds: legacyRelations[item.id], ...item }))),
}
export const caseById = new Map(library.cases.map((item) => [item.id, item]))
export const entryById = new Map([...library.people, ...library.knowledge].map((item) => [item.id, item]))
export const timeline = z.array(timelineSchema).parse(timelineData)
export const counterfactuals = z.array(puzzleSchema).parse(counterfactualData)
export const sources = z.array(sourceSchema).parse(sourceData)
export const sourceById = new Map(sources.map((source) => [source.id, source]))

function validateChapter(item: Chapter) {
  const { dialogue, questions, firstScene, knowledgeIds, caseIds, rewardIds } = item
  const sceneIds = new Set(dialogue.map((scene) => scene.id))
  if (sceneIds.size !== dialogue.length || !sceneIds.has(firstScene)) throw new Error('对话索引无效')
  if (caseIds.some((id) => !caseById.has(id)) || knowledgeIds.some((id) => !entryById.has(id)) ||
      rewardIds.some((id) => !entryById.has(id) && !caseById.has(id))) throw new Error('章节资料引用无效')
  if (new Set(questions.map((question) => question.id)).size !== questions.length) throw new Error('题目重复')

  for (const scene of dialogue) {
    if (new Set(scene.choices.map((choice) => choice.id)).size !== scene.choices.length ||
        scene.choices.some((choice) => choice.next !== null && !sceneIds.has(choice.next))) throw new Error('对话去向无效')
  }
  for (const question of [...questions, ...(item.id === 'CH05' ? counterfactuals : [])]) {
    const groups = new Map(question.groups.map((group) => [group.id, group]))
    if (groups.size !== question.groups.length ||
        new Set(question.rows.map((row) => row.id)).size !== question.rows.length) throw new Error('题目栏位重复')
    if (question.mode === 'order' && (!question.sortGroup ||
        groups.get(question.sortGroup)?.options.length !== question.rows.filter((row) =>
          row.slots.some((slot) => slot.groupId === question.sortGroup)).length)) throw new Error('排序材料数量有误')
    for (const row of question.rows) {
      if (new Set(row.slots.map((slot) => slot.groupId)).size !== row.slots.length) throw new Error('题目槽位重复')
      for (const slot of row.slots) {
        const options = groups.get(slot.groupId)?.options
        if (![slot.answer, ...slot.alternatives].every((id) => options?.some((option) => option.id === id))) {
          throw new Error('题目答案未在材料中出现')
        }
      }
    }
    if (question.caseId && !caseIds.includes(question.caseId)) throw new Error('题目案例超出本章')
  }
}

export function validateContent() {
  for (const item of chapters) validateChapter(item)
  if (new Set(chapters.map((item) => item.id)).size !== chapters.length ||
      new Set([...entryById.keys(), ...caseById.keys()]).size !== library.people.length + library.knowledge.length + library.cases.length) {
    throw new Error('档案编号重复')
  }
  if ([...chapters.flatMap((item) => item.questions), ...counterfactuals, ...timeline,
    ...library.people, ...library.knowledge, ...library.cases].some((entry) =>
    entry.sourceIds.some((id) => !sourceById.has(id)))) throw new Error('档案出处引用无效')
  if (timeline.some((event) => !chapterById.has(event.chapter)) ||
      [...entryById.values()].some((entry) => entry.relatedIds.some((id) => !entryById.has(id) && !caseById.has(id)))) {
    throw new Error('馆藏跨档关联无效')
  }
}
validateContent()
