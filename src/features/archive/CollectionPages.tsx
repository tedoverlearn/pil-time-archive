import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { caseById, chapters, entryById, library, timeline, type Chapter } from '../../content/model'
import { achievements, archived, collected, earnedAchievements, nextChapter, type Campaign } from '../../game/campaign'
import { getDraft, routesFor, type Progress } from '../../game/rules'
import { ActionLink, CaseFacts, ChapterArt, PageHeading, Paper, SourceList, Tag } from '../../ui/Interface'
import { useExperience } from '../../ui/experience'
import styles from './CollectionPages.module.css'

export function ReceiptPage({ record, chapter, progress }: { record: Progress; chapter: Chapter; progress: Campaign }) {
  const next = nextChapter(progress)
  const paths = routesFor(chapter)
  const { state } = useLocation()
  const recorded = chapters.filter((item) => archived(progress, item.id)).length
  return <div className="page">
    <Link to="/archive" className="backLink">← 返回档案局</Link>
    <PageHeading above={chapter.number + ' · 调查回执'} title={chapter.id === 'CH01' ? '三份卷宗，已归档' : chapter.title + ' · 已归档'} description={chapter.closing} />
    <div className="sectionStack">
      <Paper className={`${styles.receipt} archiveFolio`}>
        <div className={styles.receiptHeader}>
          <div className="actions"><Tag tone="good">章节通关</Tag><Tag>剧情创作</Tag></div>
          <span className={styles.stamp} data-stamped={state?.stamped === true}>已归档</span>
        </div>
        <h2>{caseById.get(chapter.caseId)?.title}</h2>
        <p><strong>{progress.name}</strong> · 档案校勘人</p>
        <div className={styles.receiptProgress}>
          <progress max={chapters.length} value={recorded} aria-label="全篇归档进度" />
          <span>{recorded} / {chapters.length} 章</span>
        </div>
        <ol className={styles.findings}>
          {chapter.questions.map((question) => <li key={question.id}>
            <div className="actions"><strong>{question.title}</strong>
              <Tag tone="good">{getDraft(record, question.id).result === 'guided' ? '经提示形成' : '已核对'}</Tag>
            </div>
            <p>{question.explanation}</p>
            <SourceList ids={question.sourceIds} />
          </li>)}
        </ol>
      </Paper>
      <Paper className={styles.rewards}>
        <h2>入档奖励</h2>
        <ul>{record.rewards.map((id) => <li key={id}><Link to={'/collection/' + id}>
          {caseById.get(id)?.title ?? entryById.get(id)?.title}
        </Link></li>)}</ul>
        <div className="actions">
          <ActionLink to={next ? routesFor(next).intro : '/finale'}>{next ? '继续主线 · ' + next.title : '前往最终签发桌'}</ActionLink>
          <ActionLink to="/collection" secondary>打开馆藏</ActionLink>
          <ActionLink to={paths.study} secondary>回看案情与评注</ActionLink>
          <ActionLink to={'/practice/' + chapter.id} secondary>重访练习</ActionLink>
        </div>
      </Paper>
    </div>
  </div>
}

const shelfLabels = { cases: '案件档案', people: '人物图鉴', knowledge: '理论卡牌' } as const
type Shelf = keyof typeof shelfLabels
const earlyPeriods: Record<string, string> = {
  gaius: '公元 2 世纪 · 罗马法',
  pomponius: '古罗马 · 外事裁判官记载',
  agobard: '9 世纪 · 加洛林时期',
}

export function CollectionPage({ progress }: { progress: Campaign }) {
  const { play } = useExperience()
  const [params, setParams] = useSearchParams()
  const shelf = params.get('shelf')
  const selected: Shelf = shelf === 'people' || shelf === 'knowledge' ? shelf : 'cases'
  const rewards = collected(progress)
  const items = library[selected].filter((entry) => rewards.has(entry.id))
  const owningChapter = (id: string) => chapters.findIndex((chapter) => chapter.rewardIds.includes(id))
  if (selected === 'people') items.sort((left, right) => owningChapter(left.id) - owningChapter(right.id))
  return <div className="page">
    <Link to="/archive" className="backLink">← 返回档案局</Link>
    <PageHeading title="馆藏" description={'调查员 ' + progress.name + ' 已收录 ' + rewards.size + ' 件资料。'} />
    <nav className={styles.shelves} aria-label="馆藏分类">
      {(Object.keys(shelfLabels) as Shelf[]).map((key) => <button key={key} type="button" aria-pressed={selected === key}
        onClick={() => { if (key !== selected) { play('paper'); setParams(key === 'cases' ? {} : { shelf: key }) } }}>
        {shelfLabels[key]} <span>{library[key].filter((item) => rewards.has(item.id)).length}</span>
      </button>)}
    </nav>
    {items.length === 0 ? <Paper className={styles.rewards}>
      <h2>等候卷宗入档</h2>
      <p>对应章节归档后，可从这里查阅全文和出处。</p>
      <div><ActionLink to="/chapters">打开历史地图</ActionLink></div>
    </Paper> : <div className={selected === 'people' ? styles.peopleGrid : styles.grid} key={selected}>
      {items.map((item) => {
        const era = chapters.find((chapter) => chapter.rewardIds.includes(item.id))
        return <Paper key={item.id} className={selected === 'people' ? styles.personCard : `${styles.rewards} ${styles.shelfCard}`}>
          {selected === 'people' && <div className={styles.personCover}>
            <ChapterArt chapterId={era?.id} className={styles.personArt} />
            <span aria-hidden="true" className={styles.monogram}>{Array.from(item.title)[0]}</span>
            {era && <span className={styles.personEra}>{earlyPeriods[item.id] ?? (('label' in item && item.label === '虚构角色') ? era.location : era.period)}</span>}
          </div>}
          <div className={styles.cardCopy}>
            <Tag tone={'label' in item && item.label === '虚构角色' ? 'pending' : 'neutral'}>{'category' in item ? item.category : item.label}</Tag>
            <h2><Link to={'/collection/' + item.id} onClick={() => play('paper')}>{item.title}</Link></h2>
            <p>{'issue' in item ? item.issue : item.body}</p>
          </div>
        </Paper>
      })}
    </div>}
  </div>
}

export function CollectionEntry({ progress }: { progress: Campaign }) {
  const { id } = useParams()
  const item = id ? caseById.get(id) ?? entryById.get(id) : undefined
  const unlocked = collected(progress)
  if (!item || !unlocked.has(item.id)) return <div className="page">
    <PageHeading title="档案尚未入馆" /><ActionLink to="/collection">返回馆藏</ActionLink>
  </div>
  const chaptersForItem = chapters.filter((chapter) => chapter.rewardIds.includes(item.id))
  const related = 'relatedIds' in item
    ? item.relatedIds
    : library.knowledge.filter((entry) => entry.relatedIds.includes(item.id) || chaptersForItem.some((chapter) => chapter.knowledgeIds.includes(entry.id))).map((entry) => entry.id)
  return <div className="page">
    <Link to="/collection" className="backLink">← 返回馆藏</Link>
    <PageHeading title={item.title} above={<Tag>{'category' in item ? item.category : item.label}</Tag>} />
    <div className="sectionStack">
      <Paper className={`${styles.rewards} archiveFolio`}>
        {'category' in item ? <>
          <h2>案情</h2><CaseFacts file={item} />
          <h2>争点</h2><p>{item.issue}</p>
          <h2>论证</h2><p>{item.analysis}</p>
          <h2>学习总结</h2><p>{item.takeaway}</p>
        </> : <p>{item.body}</p>}
        <SourceList ids={item.sourceIds} />
      </Paper>
      <Paper className={styles.rewards}>
        <h2>关联章节与资料</h2>
        <ul>
          {chaptersForItem.map((chapter) => <li key={chapter.id}><Link to={routesFor(chapter).receipt}>{chapter.title}</Link></li>)}
          {related.filter((id) => unlocked.has(id)).map((id) => <li key={id}><Link to={'/collection/' + id}>
            {caseById.get(id)?.title ?? entryById.get(id)?.title}
          </Link></li>)}
        </ul>
      </Paper>
    </div>
  </div>
}

export function TimelinePage({ progress }: { progress: Campaign }) {
  const [filter, setFilter] = useState('')
  const events = timeline.filter((event) => archived(progress, event.chapter) && (!filter || event.chapter === filter))
  const documented = events.filter((event) => event.kind !== '未来假设')
  const hypothetical = events.filter((event) => event.kind === '未来假设')
  return <div className="page">
    <PageHeading title="历史时间轴" description="章节归档后开放相关节点。条约的缔结与生效分别标明。" />
    <label className={styles.timelineFilter}>阅读范围
      <select value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">全部已入档节点</option>
        {chapters.filter((chapter) => archived(progress, chapter.id)).map((chapter) => <option value={chapter.id} key={chapter.id}>{chapter.title}</option>)}
      </select>
    </label>
    {events.length === 0 ? <Paper className={styles.rewards}><p>首批节点随序章归档。</p><div><ActionLink to="/chapters">打开历史地图</ActionLink></div></Paper> :
      <div className="sectionStack">
        {documented.length > 0 && <section className="sectionStack">
          <h2>历史记录与制度发展</h2><TimelineEntries events={documented} />
        </section>}
        {hypothetical.length > 0 && <section className="sectionStack">
          <h2>教学假设</h2><TimelineEntries events={hypothetical} />
        </section>}
      </div>}
  </div>
}

function TimelineEntries({ events }: { events: typeof timeline }) {
  return <ol className={styles.timeline}>{events.map((event) => {
    const chapter = chapters.find((item) => item.id === event.chapter)!
    const people = library.people.filter((person) => chapter.rewardIds.includes(person.id) &&
      person.sourceIds.some((id) => event.sourceIds.includes(id)))
    return <li key={event.id} data-kind={event.kind}>
      <Paper className={styles.rewards}>
        <div className="actions"><h3>{event.date}</h3><Tag tone={event.kind === '未来假设' ? 'pending' : 'neutral'}>{event.kind}</Tag></div>
        <p>{event.body}</p>
        <div className="actions">
          <Link to={routesFor(chapter).receipt}>{chapter.title}</Link>
          {[...people, ...chapter.caseIds.map((id) => caseById.get(id)!)].map((item) =>
            <Link key={item.id} to={'/collection/' + item.id}>{item.title}</Link>)}
        </div>
        <SourceList ids={event.sourceIds} />
      </Paper>
    </li>
  })}</ol>
}

export function AchievementsPage({ progress }: { progress: Campaign }) {
  const earned = earnedAchievements(progress)
  return <div className="page"><PageHeading title="调查成就" description={'已取得 ' + earned.length + ' / ' + achievements.length + ' 项'} />
    <div className={styles.grid}>{achievements.map((item) => <Paper key={item.id} className={styles.rewards}>
      <Tag tone={earned.includes(item.id) ? 'good' : 'neutral'}>{earned.includes(item.id) ? '已取得' : '待取得'}</Tag>
      <h2>{item.title}</h2><p>{item.description}</p>
    </Paper>)}</div>
  </div>
}
