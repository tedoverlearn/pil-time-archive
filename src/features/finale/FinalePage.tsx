import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { caseById, chapterById, counterfactuals } from '../../content/model'
import { endingDecision, knownLabels, pendingLabels, releaseLabels, type Campaign, type Ending, type EndingRecord, type Signing } from '../../game/campaign'
import { getDraft, routesFor } from '../../game/rules'
import { useSession } from '../../game/session'
import { Action, ActionLink, CaseFacts, PageHeading, Paper, Tag } from '../../ui/Interface'
import { useExperience } from '../../ui/experience'
import { Worksheet } from '../puzzles/PuzzlePage'
import styles from './FinalePage.module.css'

const endings: Record<Ending, { title: string; account: string; speaker: string; line: string }> = {
  A: {
    title: '三联开架',
    account: '顾遥接过三张装订在一起的纸，依次读到受理、适用规则和判决流通条件。她把维修案的查询单折好。这次，「还没有判决」有自己的位置。程见微把署名补入公开修订记录。',
    speaker: '顾遥', line: '这回我知道该继续等什么了。',
  },
  B: {
    title: '留一联待核',
    account: '顾遥拿到两张已签的纸和一张补件单。程见微退回全量目录，与她一起说明本轮开放的范围。下一班调查员从已标明的缺口接手。',
    speaker: '程见微', line: '把有把握的那部分送出去。剩下的，把具体缺哪页也告诉读者。',
  },
  C: {
    title: '整齐的闭架',
    account: '所有窗格同时亮起「完成」。顾遥却在维修卷里找不到判决，于是撤下导览稿并提交退件。档案局暂停该版开放，回执背面保留本轮合并的签名。',
    speaker: '顾遥', line: '我收到了你的回执。那我现在该告诉读者，钱已经拿到了吗？',
  },
}

function SignedReceipt({ record, history, revise }: { record: EndingRecord; history: EndingRecord[]; revise: () => void }) {
  const ending = endings[record.ending]
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])
  return <div className="page">
    <header className={styles.endingHero} data-ending={record.ending}>
      <div>
        <span className={styles.endingKicker}>剧情创作 · 最终回执</span>
        <h1 ref={title} tabIndex={-1}>{ending.title}</h1>
        <p>{ending.account}</p>
      </div>
    </header>
    <div className="sectionStack">
      <EndingSlips record={record} />
      <Paper className={`${styles.signed} archiveFolio`}>
        <h2>{ending.speaker}</h2><blockquote>{ending.line}</blockquote>
        <dl>
          <div><dt>公开方式</dt><dd>{record.release && releaseLabels[record.release]}</dd></div>
          {record.known && <div><dt>已核结论</dt><dd>{knownLabels[record.known]}</dd></div>}
          {record.pending && <div><dt>待核事实</dt><dd>{pendingLabels[record.pending]}</dd></div>}
          {record.variant && <div><dt>随卷副本</dt><dd>{counterfactuals.find((item) => item.id === record.variant)?.title}</dd></div>}
        </dl>
        <div className="actions"><Action onClick={revise}>回到签发前复核</Action><ActionLink to="/collection" secondary>回看馆藏</ActionLink>
          <ActionLink to="/archive" secondary>返回档案局</ActionLink></div>
      </Paper>
      <Paper className={styles.signed}><h2>历次签发</h2><ol>
        {history.map((item, index) => <li key={index}>{endings[item.ending].title} · {item.release && releaseLabels[item.release]}</li>)}
      </ol></Paper>
    </div>
  </div>
}

function EndingSlips({ record }: { record: EndingRecord }) {
  if (record.ending === 'C') return <div className={styles.mergedSlip}>
    <Tag tone="attention">公开索引已退回</Tag>
    <h2>统一归属地</h2>
    <p>受理法院、适用法律与判决状态在索引里挤成同一栏。维修卷仍无判决，顾遥保留原件供下一轮复核。</p>
  </div>
  const slips = [
    { title: '管辖', text: '原卷中的法院条款用于审查谁有权受理。' },
    { title: '法律适用', text: '合同选择乙法，适用范围与条件另行核对。' },
    { title: '判决流通', text: record.ending === 'A' ? '原维修卷尚无判决。乙国财产记录为未来的执行请求提供线索。' :
      `本轮附补件单：${record.pending ? pendingLabels[record.pending] : '待核事实'}。` },
  ]
  return <ol className={styles.slips} aria-label="三联回执的开放范围">
    {slips.map((slip, index) => <li key={slip.title} data-pending={record.ending === 'B' && index === 2}>
      <h2>{slip.title}</h2><p>{slip.text}</p>
    </li>)}
  </ol>
}

export default function FinalePage({ progress }: { progress: Campaign }) {
  const { send } = useSession()
  const { play } = useExperience()
  const { finale } = progress
  const recent = finale.history.at(-1)
  const finaleIsNew = !finale.active && !recent
  useEffect(() => {
    if (finaleIsNew) send({ type: 'open-finale' })
  }, [finaleIsNew, send])

  if (!finale.active && recent) return <SignedReceipt record={recent} history={finale.history}
    revise={() => { play('paper'); send({ type: 'revise-signature' }) }} />

  const signature = finale.signing
  const chosen = counterfactuals.find((item) => item.id === finale.variant)
  const known = caseById.get('C00A')!
  const future = caseById.get('C05B')!
  const decision = endingDecision(progress)
  function edit(patch: Partial<Signing>) {
    send({ type: 'edit-signature', signing: { ...signature, ...patch } })
  }

  return <div className="page">
    <Link to="/archive" className="backLink">← 返回档案局</Link>
    <PageHeading above="Q05-07 · 最终校勘" title="签发最后回执"
      description="三份原件再次回到同一张桌上。选择开放方式，给读者留下一条能查验的记录。" />
    <div className={styles.desk}>
      <div className="sectionStack">
        <Paper className={styles.signed}>
          <h2>签发依据</h2>
          <details><summary>原维修卷 · 三问与判决状态</summary>
            <CaseFacts file={known} />
            <p>甲国法院条款、乙法条款和乙国财产各进入不同的审查。原卷仍无判决。</p>
            <Link to="/collection/C00A">打开原始维修卷</Link>
          </details>
          <details><summary>事故时间线 · 谁批准、谁执行</summary>
            <ol><li>程见微批准馆内预览。</li><li>页灯沿用签收标识写入待发布索引。</li>
              <li>错误预览到达顾遥的试阅窗口。</li><li>程见微暂停原定对外公开。</li></ol>
            <Link to={routesFor(chapterById.get('CH05')!).receipt}>查看日志校勘回执</Link>
          </details>
          <details><summary>2035 年模拟卷 · 假设与待核条件</summary>
            <CaseFacts file={future} />
            <Link to="/collection/C05B">查看假设案完整论证</Link>
          </details>
        </Paper>
        <Paper className={styles.signed}>
          <h2>Q05-06 · 只变一个事实</h2>
          <p>并列归档需要附一份反事实副本。两条路线各自保留草稿。</p>
          <div className={styles.radioOptions}>
            {counterfactuals.map((item, index) => <label key={item.id}>
              <input type="radio" name="counterfactual" checked={chosen?.id === item.id}
                onChange={() => send({ type: 'choose-variant', id: item.id })} />
              {index === 0 ? '复核米拉的住所变化' : '复核有判决时的维修卷副本'}
            </label>)}
          </div>
          {chosen && <Worksheet key={chosen.id} question={chosen} draft={getDraft(finale, chosen.id)}
            send={(action) => send({ type: 'counterfactual', id: chosen.id, action })} />}
        </Paper>
      </div>
      <Paper className={styles.signature}>
        <h2>公开方式</h2>
        <fieldset className={styles.radioOptions}>
          <legend>选择签发方式</legend>
          {(Object.keys(releaseLabels) as (keyof typeof releaseLabels)[]).map((value) => <label key={value}>
            <input type="radio" name="release" checked={signature.release === value}
              onChange={() => edit({ release: value, conflictAccepted: false })} />{releaseLabels[value]}
          </label>)}
        </fieldset>
        {signature.release && (signature.release === 'merged' ?
          <div className={styles.conflict}>
            <h3>冲突摘要</h3>
            <p>统一归档会把法院、准据法和判决流通压入同一归属地。原维修卷无判决，公开索引仍会将其显示为已经完成。</p>
            <label><input type="checkbox" checked={signature.conflictAccepted}
              onChange={(event) => edit({ conflictAccepted: event.target.checked })} />已阅读冲突摘要，确认统一归档</label>
          </div> : <>
            <label>已核结论
              <select value={signature.known ?? ''} onChange={(event) => edit({ known: (event.target.value || null) as Signing['known'] })}>
                <option value="">选择一项已核结论</option>
                {Object.entries(knownLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label>假设卷待核条件
              <select value={signature.pending ?? ''} onChange={(event) => edit({ pending: (event.target.value || null) as Signing['pending'] })}>
                <option value="">选择一项待核条件</option>
                {Object.entries(pendingLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <Tag tone="pending">保留 2035 年假设标签</Tag>
          </>)}
        <div className={styles.requirements} role="status">
          {decision.missing.length > 0 ? <ul>{decision.missing.map((reason) => <li key={reason}>{reason}</li>)}</ul> :
            <p>回执已具备签发条件。</p>}
        </div>
        <div><Action disabled={!decision.ending || !finale.active} onClick={() => { play('seal'); send({ type: 'sign' }) }}>签发回执</Action></div>
      </Paper>
    </div>
  </div>
}
