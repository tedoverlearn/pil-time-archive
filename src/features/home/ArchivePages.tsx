import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { caseById, chapterById, chapters } from '../../content/model'
import { archived, collected, continueCampaign, earnedAchievements, nextChapter, type Campaign } from '../../game/campaign'
import { resumePath, routesFor } from '../../game/rules'
import { useSession } from '../../game/session'
import { Action, ActionLink, ChapterArt, PageHeading, Paper, SaveLabel, Tag } from '../../ui/Interface'
import styles from './ArchivePages.module.css'

export function HomePage() {
  const { progress, status } = useSession()
  const active = progress ? chapterById.get(progress.activeChapterId) : undefined
  const record = active && progress?.records[active.id]
  const checkpoint = record?.stage === 'puzzle' ? active?.questions[record.questionIndex].title :
    record?.stage === 'dialogue' ? active?.location : record?.stage === 'study' ? '案卷与评注' : '档案局'
  return <>
    <section className={styles.hero} aria-labelledby="home-title">
      <div className={styles.heroBody}>
        <div className={styles.heroCopy}>
          <h1 id="home-title">PIL时空档案局</h1>
          <p className={styles.subtitle}>跨越千年的法律追踪</p>
          <p className={styles.kicker}>PIL: THE TIME ARCHIVE</p>
          <p className={styles.heroDescription}>午夜前，一张「已执行」的回执送到了阅档室。案卷里没有判决。追查盖章的来路，把被压在一起的历史卷宗一份份分开。</p>
          <div className="actions">
            {status === 'loading' ? <span role="status">正在读取档案……</span> : progress ?
              <><ActionLink to={continueCampaign(progress)}>继续调查</ActionLink><Link className={styles.lightLink} to="/enroll">新调查</Link></> :
              <ActionLink to="/enroll">开始调查 <span aria-hidden="true">↗</span></ActionLink>}
          </div>
          {progress && <p className={styles.checkpoint}>{nextChapter(progress) ?
            `${active?.title ?? chapters[0].title} · ${checkpoint}` : '六章已归档 · 最终回执'}</p>}
        </div>
        <aside className={styles.receipt} aria-label="异常回执">
          <p className={styles.receiptMeta}>档案局 · 案卷交接</p>
          <p className={styles.receiptTitle}>三联回执</p>
          <ul>
            <li><span>管辖</span><span>谁有权审理</span></li>
            <li><span>法律适用</span><span>按什么规则处理</span></li>
            <li><span>承认与执行</span><span>裁判怎样跨境生效</span></li>
          </ul>
          <span className={styles.stamp}>待校勘</span>
        </aside>
      </div>
    </section>
    <section className={styles.homeBrief} aria-labelledby="open-case">
      <div><p>序章 · 阅档室</p><h2 id="open-case">{chapters[0].title}</h2></div>
      <p>{chapters[0].objective}</p>
    </section>
  </>
}

export function EnrollmentPage() {
  const { status, progress, start } = useSession()
  const [name, setName] = useState('')
  const navigate = useNavigate()
  return <div className={`page ${styles.enrollment}`}>
    <Link to="/" className="backLink">← 返回首页</Link>
    <PageHeading above="档案局 · 调查员登记" title="领取调查员通行证"
      description="驻档助手页灯已接管交接。你要复原第一份异常案卷。" />
    <Paper>
      <form className={styles.form} onSubmit={(event) => {
        event.preventDefault()
        start(name)
        navigate('/archive')
      }}>
        <label htmlFor="investigator">调查员称呼</label>
        <input id="investigator" value={name} maxLength={20} autoComplete="off" onChange={(event) => setName(event.target.value)}
          placeholder="调查员" aria-describedby="investigator-help" />
        <p id="investigator-help">可留空，默认称呼为「调查员」。</p>
        {progress && <p className={styles.replacement}>开始新调查会替换这台设备上当前的调查进度。</p>}
        <div className="actions">
          <Action type="submit" disabled={status === 'loading'}>{progress ? '确认开始新调查' : '领取通行证'}</Action>
          {progress && <ActionLink to={continueCampaign(progress)} secondary>返回当前调查</ActionLink>}
        </div>
      </form>
    </Paper>
    <details className={styles.firstVisit}>
      <summary>首次调查指南</summary>
      <ol><li>在档案局接手案卷，再进入场景听取线索。</li>
        <li>先读案情，再校勘卷宗。每次核对后可查看理由和出处。</li>
        <li>完成归档会开放下一站。页面显示「调查已保存」后可随时离开。</li></ol>
    </details>
  </div>
}

export function ArchivePage({ progress }: { progress: Campaign }) {
  const incomplete = nextChapter(progress)
  const original = chapterById.get(progress.activeChapterId)
  const current = original && progress.records[original.id] && !archived(progress, original.id) ? original : incomplete
  const record = current && progress.records[current.id]
  const done = chapters.filter((item) => archived(progress, item.id)).length
  const solved = Object.values(progress.records).flatMap((item) => Object.values(item.drafts)).filter((item) => item.result).length
  const total = chapters.reduce((sum, item) => sum + item.questions.length, 0)
  return <div className="page">
    <PageHeading above="调查员工作台" title="档案局" description="页灯已把异常案卷转交给你。" />
    <div className={styles.dashboard}>
      <Paper className={styles.player}>
        <div className={styles.playerMarker} aria-hidden="true">档</div>
        <h2>{progress.name}</h2><p>时空调查员</p>
        <dl>
          <div><dt>校勘记录</dt><dd>{solved} / {total}</dd></div>
          <div><dt>章节归档</dt><dd>{done} / {chapters.length}</dd></div>
          <div><dt>馆藏入档</dt><dd>{collected(progress).size} 件</dd></div>
          <div><dt>成就</dt><dd>{earnedAchievements(progress).length} 件</dd></div>
        </dl>
        <progress max={total} value={solved} aria-label="校勘进度" />
        <SaveLabel />
      </Paper>
      <Paper className={styles.dossier}>
        <ChapterArt chapterId={current?.id ?? 'CH05'} className={styles.dossierArt} />
        <div className={styles.dossierCopy}>
          <div className="actions"><Tag tone={current ? 'pending' : 'good'}>{record ? '调查中' : current ? '待接手' : '六章已归档'}</Tag></div>
          <h2>{current?.title ?? '最终签发桌'}</h2>
          {current && <p>{caseById.get(current.caseId)?.title} · {current.period}</p>}
          <p>{current?.objective ?? '校勘原维修卷、事故日志和 2035 年假设档，决定以哪种方式向读者开放。'}</p>
          <div className="actions">
            <ActionLink to={current ? record ? resumePath(record, current) : routesFor(current).intro : '/finale'}>
              {record ? '继续调查' : current ? '接手这份案卷' : '打开最终回执'}
            </ActionLink>
            <ActionLink to="/chapters" secondary>打开历史地图</ActionLink>
          </div>
        </div>
      </Paper>
    </div>
  </div>
}
