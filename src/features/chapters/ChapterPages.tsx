import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { caseById, chapters, library, type Chapter } from '../../content/model'
import { archived, nextChapter, unlocked, type Campaign } from '../../game/campaign'
import { routesFor, resumePath, type Progress } from '../../game/rules'
import { useSession } from '../../game/session'
import { Action, ActionLink, CaseFacts, ChapterArt, PageHeading, Paper, ReadingCard, SourceList, Tag } from '../../ui/Interface'
import { useExperience } from '../../ui/experience'
import styles from './ChapterPages.module.css'

export function MapPage({ progress }: { progress: Campaign }) {
  const count = chapters.filter((item) => archived(progress, item.id)).length
  const active = progress.records[progress.activeChapterId]
  const current = active && !archived(progress, progress.activeChapterId) ? progress.activeChapterId : nextChapter(progress)?.id
  return <div className="page">
    <Link to="/archive" className="backLink">← 返回档案局</Link>
    <PageHeading title="历史地图" description="沿着案卷的时间顺序调查。已归档的地点可以随时重访。" />
    <div className={styles.mapProgress}>
      <strong>章节路线</strong><progress value={count} max={chapters.length} aria-label="地图归档进度" />
      <span>{count} / {chapters.length} 已归档</span>
    </div>
    <ol className={styles.mapGrid}>{chapters.map((chapter, index) => {
      const open = unlocked(progress, chapter.id)
      const done = archived(progress, chapter.id)
      const state = done ? 'archived' : current === chapter.id ? 'current' : open ? 'open' : 'locked'
      return <li key={chapter.id} data-state={state} data-era={chapter.id} aria-current={state === 'current' ? 'step' : undefined}>
        <Paper className={styles.mapTile}>
          <div className={styles.tileVisual}>
            <ChapterArt chapterId={chapter.id} className={styles.tileArt} />
            <span className={styles.mapStation}>{chapter.number}</span>
          </div>
          <div className={styles.mapInfo}>
            <Tag tone={done ? 'good' : open ? 'pending' : 'neutral'}>
              {done ? '已入档' : state === 'current' ? '当前调查' : open ? '已开放' : '待解锁'}
            </Tag>
            <p className={styles.period}>{chapter.period}</p>
            <h2>{chapter.title}</h2>
            <p>{open ? chapter.location : `归档「${chapters[index - 1].title}」后开放。`}</p>
            {open && <div><ActionLink to={routesFor(chapter).intro} secondary={done}>{done ? '重访章节' : '查看章节案卷'}</ActionLink></div>}
          </div>
        </Paper>
      </li>
    })}</ol>
  </div>
}

type ChapterProps = { progress: Progress; chapter: Chapter }

export function ChapterPage({ progress, chapter }: ChapterProps) {
  const { send } = useSession()
  const { play } = useExperience()
  const navigate = useNavigate()
  const chapterPaths = routesFor(chapter)
  const firstCase = caseById.get(chapter.caseId)!
  return <div className="page">
    <Link to="/chapters" className="backLink">← 返回历史地图</Link>
    <PageHeading above={`${chapter.number} · ${chapter.period}`} title={chapter.title} description={chapter.objective} />
    <Paper className={`${styles.mapCard} ${styles.arrival}`}>
      <div className={styles.arrivalVisual}>
        <ChapterArt chapterId={chapter.id} className={styles.mapArt} />
        <span>{chapter.location}</span>
      </div>
      <div className={styles.mapInfo}>
        <Tag>{firstCase.category}</Tag>
        <h2>{chapter.caseIds.map((id) => caseById.get(id)!.title).join(' / ')}</h2>
        <p>{chapter.id === 'CH01' ? '在抄写室见托马索，从听证、契约和迟延三份卷纸入手。' : chapter.location}</p>
        <div>
          {progress.stage === 'ready' ? <Action onClick={() => {
            play('paper')
            send({ type: 'chapter', id: chapter.id, action: { type: 'open-chapter' } })
            navigate(chapterPaths.dialogue)
          }}>{chapter.id === 'CH01' ? '进入抄写室调查' : `进入${chapter.location}`}</Action> :
            <ActionLink to={resumePath(progress, chapter)}>{progress.stage === 'report' ? '查看调查回执' : '继续调查'}</ActionLink>}
        </div>
      </div>
    </Paper>
  </div>
}

function DialogueText({ text, active }: { text: string; active: boolean }) {
  const { reducedMotion, preferences } = useExperience()
  const [revealed, setRevealed] = useState(0)
  const [skip, setSkip] = useState(false)
  const letters = Array.from(text)
  const instant = !active || reducedMotion || preferences.instantDialogue || skip
  const count = instant ? letters.length : revealed
  const complete = count >= letters.length

  useEffect(() => {
    if (instant) { setSkip(true); return }
    let start: number | null = null
    let frame = 0
    const duration = Math.min(1180, letters.length * 25)
    const advance = (time: number) => {
      start ??= time
      const ratio = Math.min(1, (time - start) / duration)
      setRevealed(Math.ceil(ratio * letters.length))
      if (ratio < 1) frame = requestAnimationFrame(advance)
    }
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [instant, letters.length])

  return <div className={styles.dialogueText} data-revealing={!complete}>
    <blockquote><span className="srOnly">{text}</span><span aria-hidden="true">
      {letters.slice(0, count).join('')}<span className={styles.unrevealed}>{letters.slice(count).join('')}</span>
    </span></blockquote>
    {active && !reducedMotion && !preferences.instantDialogue && <button type="button" className={styles.reveal}
      onClick={() => setSkip(true)} aria-disabled={complete}>{complete ? '全文已显示' : '立即显示全文'}</button>}
  </div>
}

export function DialoguePage({ progress, chapter }: ChapterProps) {
  const { send } = useSession()
  const { play } = useExperience()
  const navigate = useNavigate()
  const scene = chapter.dialogue.find((item) => item.id === progress.dialogueId)!
  const active = progress.stage === 'dialogue'
  const line = useRef<HTMLDivElement>(null)
  const priorId = useRef(scene.id)
  const chapterPaths = routesFor(chapter)
  useEffect(() => {
    if (priorId.current !== scene.id) line.current?.focus({ preventScroll: true })
    priorId.current = scene.id
  }, [scene.id])

  return <div className="page">
    <Link to={chapterPaths.intro} className="backLink">← 返回章节案卷</Link>
    <PageHeading above={chapter.period} title={chapter.id === 'CH01' ? '抄写室' : chapter.location} />
    <Paper className={styles.scene}>
      <ChapterArt chapterId={chapter.id} className={styles.sceneArt} />
      <div className={styles.sceneContent}>
        <div className={styles.dialogueLine} ref={line} tabIndex={-1}>
          <div className="actions"><strong>{scene.speaker}</strong><Tag>剧情创作</Tag></div>
          <DialogueText key={scene.id} text={scene.text} active={active} />
        </div>
        {active ? <div className={styles.choices}>
          {scene.choices.map((choice) => <Action key={choice.id} secondary={scene.choices.length > 1} onClick={() => {
            play('paper')
            send({ type: 'chapter', id: chapter.id, action: { type: 'reply', choiceId: choice.id } })
            if (choice.next === null) navigate(chapterPaths.study)
          }}>{choice.label}</Action>)}
        </div> : <div><ActionLink to={chapterPaths.study}>打开案卷与评注</ActionLink></div>}
        {progress.trail.length > 1 && <details className={styles.transcript}>
          <summary>回看本段对话</summary>
          <ol>{progress.trail.slice(0, -1).map((id) => {
            const previous = chapter.dialogue.find((item) => item.id === id)!
            return <li key={id}><strong>{previous.speaker}</strong>　{previous.text}</li>
          })}</ol>
        </details>}
      </div>
    </Paper>
  </div>
}

export function StudyPage({ progress, chapter }: ChapterProps) {
  const { send } = useSession()
  const { play } = useExperience()
  const navigate = useNavigate()
  const chapterPaths = routesFor(chapter)
  const authors = library.people.filter((item) => item.sourceIds.length > 0 && chapter.rewardIds.includes(item.id))
  return <div className="page">
    <Link to={chapterPaths.dialogue} className="backLink">← 回看对话</Link>
    <PageHeading above={`${chapter.number} · 阅读桌`} title="案卷与评注"
      description="先把教学案情和历史资料摊在桌上，再开始校勘。" />
    <div className="sectionStack">
      {chapter.caseIds.map((id) => {
        const file = caseById.get(id)!
        return <Paper key={id} className={`${styles.studyPaper} archiveFolio`}>
          <h2>{file.title}</h2><CaseFacts file={file} />
          <p><strong>争点</strong>　{file.issue}</p>
          <SourceList ids={file.sourceIds} />
        </Paper>
      })}
      <section className="sectionStack" aria-labelledby="reading-title">
        <h2 id="reading-title">{chapter.id === 'CH01' ? '读懂三份卷纸' : '本章的理论与制度'}</h2>
        <div className={styles.readingGrid}>
          {library.knowledge.filter((item) => chapter.knowledgeIds.includes(item.id)).map((entry) =>
            <ReadingCard key={entry.id} entry={entry} />)}
        </div>
        {authors.length > 0 && <details className={styles.transcript}>
          <summary>查看本章历史人物</summary>
          <div className={styles.readingGrid}>
            {authors.map((entry) => <ReadingCard key={entry.id} entry={entry} />)}
          </div>
        </details>}
      </section>
      <div className="actions">
        {progress.stage === 'report' ? <ActionLink to={chapterPaths.receipt}>返回调查回执</ActionLink> :
          <Action onClick={() => {
            play('paper')
            send({ type: 'chapter', id: chapter.id, action: { type: 'open-puzzle' } })
            navigate(chapterPaths.task(progress.questionIndex))
          }}>{progress.stage === 'puzzle' ? '返回校勘桌' : '开始校勘'}</Action>}
      </div>
    </div>
  </div>
}
