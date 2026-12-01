import { z } from 'zod'
import { chapter, chapterById, chapters, counterfactuals } from '../content/model'
import {
  chapterProgressSchema, createProgress, draftSchema, gameReducer, getDraft, resumePath, reviseDraft, validChapterProgress,
  type GameAction, type Progress,
} from './rules'

const releaseSchema = z.enum(['parallel', 'conditional', 'merged'])
const knownSchema = z.enum(['no-judgment', 'preview-only'])
const pendingSchema = z.enum(['domestic-adoption', 'third-party'])
const endingSchema = z.enum(['A', 'B', 'C'])
const signingSchema = z.object({
  release: releaseSchema.nullable(),
  known: knownSchema.nullable(),
  pending: pendingSchema.nullable(),
  conflictAccepted: z.boolean(),
})
const recordSchema = signingSchema.extend({
  ending: endingSchema, variant: z.string().nullable(),
})
const finaleSchema = z.object({
  variant: z.string().nullable(),
  drafts: z.record(z.string(), draftSchema),
  signing: signingSchema,
  history: z.array(recordSchema),
  active: z.boolean(),
})

const profileSchema = z.object({
  name: z.string().min(1).max(20),
  runId: z.string().min(1),
  activeChapterId: z.string(),
  records: z.record(z.string(), chapterProgressSchema),
  readCourtSource: z.boolean(),
  finale: finaleSchema,
})

export const campaignSchema = profileSchema.refine((progress) => {
  return !!chapterById.get(progress.activeChapterId) &&
    Object.entries(progress.records).every(([id, record]) => {
      const item = chapterById.get(id)
      return !!item && record.runId === progress.runId && validChapterProgress(record, item)
    }) &&
    (progress.finale.variant === null || counterfactuals.some((item) => item.id === progress.finale.variant))
}, '调查记录无效')

export type Campaign = z.infer<typeof campaignSchema>
export type Signing = z.infer<typeof signingSchema>
export type EndingRecord = z.infer<typeof recordSchema>
export type Ending = z.infer<typeof endingSchema>

const blankSigning: Signing = { release: null, known: null, pending: null, conflictAccepted: false }

export function createCampaign(name: string, runId: string): Campaign {
  return {
    name: name.trim().slice(0, 20) || '调查员',
    runId,
    activeChapterId: chapters[0].id,
    records: {},
    readCourtSource: false,
    finale: { variant: null, drafts: {}, signing: blankSigning, history: [], active: false },
  }
}

export function migrateChapterSave(progress: Progress): Campaign {
  return {
    ...createCampaign(progress.name, progress.runId),
    activeChapterId: chapter.id,
    records: { [chapter.id]: progress },
  }
}

export function archived(progress: Campaign, id: string) {
  return progress.records[id]?.stage === 'report'
}

export function unlocked(progress: Campaign, id: string) {
  const index = chapters.findIndex((item) => item.id === id)
  return index >= 0 && (!!progress.records[id] || chapters.slice(0, index).every((item) => archived(progress, item.id)))
}

export function nextChapter(progress: Campaign) {
  return chapters.find((item) => !archived(progress, item.id))
}

export function collected(progress: Campaign) {
  return new Set(Object.values(progress.records).flatMap((record) => record.rewards))
}

export function continueCampaign(progress: Campaign) {
  if (!nextChapter(progress)) return '/finale'
  const active = chapterById.get(progress.activeChapterId)
  const record = progress.records[progress.activeChapterId]
  if (active && record && record.stage !== 'report') return resumePath(record, active)
  return '/archive'
}

export const achievements = [
  { id: 'two-links', title: '同地异因', description: '核对摩德纳作为审理地与履行地的两条联系。' },
  { id: 'disposition', title: '主文校勘', description: '查阅真实裁判出处并核对上诉裁判的程序结果。' },
  { id: 'one-change', title: '一处改变', description: '签发回执时附上任一核对过的反事实。' },
]

export function earnedAchievements(progress: Campaign) {
  return [
    progress.records.CH01?.drafts['Q01-02']?.result && 'two-links',
    progress.readCourtSource && progress.records.CH04?.drafts['Q04-02']?.result && 'disposition',
    progress.finale.history.some((record) => record.variant !== null) && 'one-change',
  ].filter(Boolean)
}

export const releaseLabels = {
  parallel: '并列归档', conditional: '附条件开放', merged: '统一归档',
} as const
export const knownLabels = {
  'no-judgment': '原维修案尚无判决',
  'preview-only': '程见微仅批准馆内预览',
} as const
export const pendingLabels = {
  'domestic-adoption': '2035 年相关法域的国内法采纳状态',
  'third-party': '第三人取得财产权的条件',
} as const

export function endingDecision(progress: Campaign): { ending?: Ending; missing: string[] } {
  const { signing, variant } = progress.finale
  if (nextChapter(progress)) return { missing: ['先归档全部六章。'] }
  if (!signing.release) return { missing: ['选择本轮的公开方式。'] }
  if (signing.release === 'merged') return signing.conflictAccepted ? { ending: 'C', missing: [] } :
    { missing: ['阅读冲突摘要并确认统一归档。'] }
  const missing: string[] = []
  if (!signing.known) missing.push('选择一项已有材料支持的结论。')
  if (!signing.pending) missing.push('为 2035 年假设卷选择一项仍待核的事实。')
  if (signing.release === 'parallel') {
    if (!progress.records.CH00?.drafts['Q00-02']?.result) missing.push('核对维修案中尚无判决的证据。')
    if (!progress.records.CH05?.drafts['Q05-05']?.result) missing.push('核对授权、写入、试阅与停发的顺序。')
    if (!variant || !progress.finale.drafts[variant]?.result) missing.push('任选一份反事实副本并核对。')
  }
  return missing.length ? { missing } : { ending: signing.release === 'parallel' ? 'A' : 'B', missing }
}

export type CampaignAction =
  | { type: 'chapter'; id: string; action: GameAction }
  | { type: 'read-court-source' }
  | { type: 'open-finale' }
  | { type: 'choose-variant'; id: string }
  | { type: 'counterfactual'; id: string; action: GameAction }
  | { type: 'edit-signature'; signing: Signing }
  | { type: 'sign' }
  | { type: 'revise-signature' }

export function campaignReducer(progress: Campaign, action: CampaignAction): Campaign {
  if (action.type === 'chapter') {
    const content = chapterById.get(action.id)
    if (!content || !unlocked(progress, content.id)) return progress
    const record = progress.records[content.id] ?? createProgress(progress.name, progress.runId, content)
    const updated = gameReducer(record, action.action, content)
    if (record === updated) return progress
    return { ...progress, activeChapterId: content.id, records: { ...progress.records, [content.id]: updated } }
  }
  if (action.type === 'read-court-source') {
    return unlocked(progress, 'CH04') && !progress.readCourtSource ? { ...progress, readCourtSource: true } : progress
  }
  if (nextChapter(progress)) return progress
  const finale = progress.finale
  if (action.type === 'open-finale') return finale.active ? progress : { ...progress, finale: { ...finale, active: true } }
  if (action.type === 'revise-signature') {
    return { ...progress, finale: { ...finale, active: true, signing: blankSigning } }
  }
  if (!finale.active) return progress

  switch (action.type) {
    case 'choose-variant':
      return counterfactuals.some((item) => item.id === action.id) ?
        { ...progress, finale: { ...finale, variant: action.id } } : progress
    case 'counterfactual': {
      const question = counterfactuals.find((item) => item.id === action.id)
      if (!question || finale.variant !== action.id) return progress
      const draft = getDraft(finale, question.id)
      const next = reviseDraft(question, draft, action.action)
      return draft === next ? progress : { ...progress, finale: { ...finale, drafts: { ...finale.drafts, [question.id]: next } } }
    }
    case 'edit-signature':
      return { ...progress, finale: { ...finale, signing: action.signing } }
    case 'sign': {
      const { ending } = endingDecision(progress)
      if (!ending) return progress
      const variant = finale.variant && finale.drafts[finale.variant]?.result ? finale.variant : null
      const history = [...finale.history, { ...finale.signing, ending, variant }]
      return { ...progress, finale: { ...finale, active: false, history } }
    }
  }
}
