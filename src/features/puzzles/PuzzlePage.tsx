import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { caseById, type Chapter, type Puzzle } from '../../content/model'
import { evaluate, flattenSlots, getDraft, getOrder, reviseDraft, routesFor, slotKey, type Draft, type GameAction, type Progress } from '../../game/rules'
import { useSession } from '../../game/session'
import { Action, CaseFacts, PageHeading, Paper, SourceList, Tag } from '../../ui/Interface'
import { useExperience } from '../../ui/experience'
import styles from './PuzzlePage.module.css'

export function PuzzlePage({ progress, chapter }: { progress: Progress; chapter: Chapter }) {
  const { send } = useSession()
  const { play } = useExperience()
  const navigate = useNavigate()
  const paths = routesFor(chapter)
  const index = progress.questionIndex
  const question = chapter.questions[index]
  const file = caseById.get(question.caseId ?? chapter.caseId)!
  const finalTask = index === chapter.questions.length - 1
  return <div className="page">
    <Link to={paths.study} className="backLink">← 查阅案卷与评注</Link>
    <PageHeading above={`${chapter.number} · ${chapter.title}`} title="校勘桌" />
    <div className={styles.mobileJump}>
      <Action secondary onClick={() => document.getElementById('worksheet-title')?.focus()}>跳到本题</Action>
    </div>
    <div className={styles.desk}>
      <aside className={styles.sidebar} aria-label="参考案卷">
        <Paper className="archiveFolio"><h2 id="reference-facts" tabIndex={-1}>{file.title}</h2><CaseFacts file={file} /></Paper>
        <ol className={styles.steps} aria-label="校勘步骤">
          {chapter.questions.map((item, index) => <li key={item.id} aria-current={index === progress.questionIndex ? 'step' : undefined}>
            <span>{index + 1}. {item.title}</span>
            {index < progress.questionIndex && <Tag tone="good">已确认</Tag>}
          </li>)}
        </ol>
      </aside>
      <Worksheet key={question.id} question={question} draft={getDraft(progress, question.id)} position={{ index, total: chapter.questions.length }}
        caseJump send={(action) => send({ type: 'chapter', id: chapter.id, action })}
        nextLabel={finalTask ? '归档并查看回执' : '继续校勘'}
        onNext={() => {
          play(finalTask ? 'seal' : 'paper')
          send({ type: 'chapter', id: chapter.id, action: { type: 'advance' } })
          navigate(finalTask ? paths.receipt : paths.task(index + 1), finalTask ? { state: { stamped: true } } : undefined)
        }} />
    </div>
  </div>
}

type Selection = { group: string; option: string }

export function PracticePage({ chapter }: { chapter: Chapter }) {
  const [index, setIndex] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const question = chapter.questions[index]
  const file = caseById.get(question.caseId ?? chapter.caseId)!
  const last = index === chapter.questions.length - 1
  function answer(action: GameAction) {
    setDrafts((prior) => ({ ...prior, [question.id]: reviseDraft(question, getDraft({ drafts: prior }, question.id), action) }))
  }
  return <div className="page">
    <Link to={routesFor(chapter).receipt} className="backLink">← 返回已归档回执</Link>
    <PageHeading title="重访练习" description={`${chapter.title} · 本次使用练习副本。`} />
    <div className={styles.desk}>
      <aside className={styles.sidebar}><Paper>
        <h2 id="reference-facts" tabIndex={-1}>{file.title}</h2><CaseFacts file={file} />
      </Paper></aside>
      <Worksheet key={question.id} question={question} draft={getDraft({ drafts }, question.id)}
        position={{ index, total: chapter.questions.length }} caseJump send={answer}
        nextLabel={last ? '重新开始练习' : '继续练习'} onNext={() => {
          if (last) setDrafts({})
          setIndex(last ? 0 : index + 1)
        }} />
    </div>
  </div>
}

type WorksheetProps = {
  question: Puzzle
  draft: Draft
  send: (action: GameAction) => void
  position?: { index: number; total: number }
  caseJump?: boolean
  nextLabel?: string
  onNext?: () => void
}

export function Worksheet({ question, draft, position, send, caseJump, nextLabel, onNext }: WorksheetProps) {
  const { play } = useExperience()
  const [selection, setSelection] = useState<Selection | null>(null)
  const [message, setMessage] = useState('')
  const [example, setExample] = useState(false)
  const [undo, setUndo] = useState<GameAction | null>(null)
  const focusHeading = useRef<HTMLHeadingElement>(null)
  const groupMap = new Map(question.groups.map((group) => [group.id, group]))
  const direct = question.mode !== 'slots'
  const order = question.sortGroup ? getOrder(question, draft) : []
  const allSlots = flattenSlots(question)
  const orderSlots = allSlots.filter((slot) => slot.groupId === question.sortGroup)
  const orderGroup = question.sortGroup && groupMap.get(question.sortGroup)
  const canCheck = order.length > 0 || Object.keys(draft.answers).length > 0
  const index = position?.index ?? 0
  const firstIssue = draft.issues[0]
  const slotId = (key: string) => question.id + '-slot-' + key

  useEffect(() => {
    if (index > 0) focusHeading.current?.focus({ preventScroll: true })
  }, [index])

  function adjacent(index: number, step: -1 | 1) {
    for (let i = index + step; i >= 0 && i < order.length; i += step) {
      if (!draft.confirmed.includes(orderSlots[i].key)) return i
    }
    return -1
  }

  function move(index: number, step: -1 | 1) {
    const next = adjacent(index, step)
    if (next === -1) return
    const changed = [...order]
    ;[changed[index], changed[next]] = [changed[next], changed[index]]
    setUndo({ type: 'arrange', order })
    send({ type: 'arrange', order: changed })
    setMessage(`已将材料从第 ${index + 1} 位移动到第 ${next + 1} 位。`)
  }

  function place(target: string, groupId: string) {
    if (!selection) {
      setMessage('先选一张材料卡，再选这个栏位。')
      return
    }
    if (selection.group !== groupId) {
      setMessage(`这个栏位需要「${groupMap.get(groupId)!.title}」材料。`)
      return
    }
    apply(target, selection.option)
    setMessage('材料已放入栏位。')
    setSelection(null)
  }

  function apply(slot: string, option: string) {
    const previous = draft.answers[slot]
    if (previous === option) return
    setUndo(previous ? { type: 'place', slot, option: previous } : { type: 'remove', slot })
    send({ type: 'place', slot, option })
  }

  function check() {
    const answers = { ...draft.answers, ...Object.fromEntries(orderSlots.map((slot, entry) => [slot.key, order[entry]])) }
    if (evaluate(question, answers).complete) play('check')
    setMessage('')
    setSelection(null)
    setUndo(null)
    send({ type: 'check' })
  }

  return <section className={styles.worksheet} aria-labelledby="worksheet-title" onKeyDown={(event) => {
    if (event.key === 'Escape' && selection) {
      setSelection(null)
      setMessage('已取消选中。')
    }
  }}>
    <div className={styles.worksheetHeading}>
      <div className={styles.worksheetProgress}>
        {position && <Tag tone={draft.result ? 'good' : 'neutral'}>第 {index + 1} / {position.total} 项</Tag>}
        <progress max={allSlots.length} value={draft.confirmed.length} aria-label="本题确认进度" />
        <span>{draft.confirmed.length} / {allSlots.length} 已确认</span>
      </div>
      <h2 id="worksheet-title" ref={focusHeading} tabIndex={-1}>{question.title}</h2>
      <p>{question.prompt}</p>
      {!draft.result && !direct && <p className={styles.keyboardNote}>先点材料，再点栏位。鼠标也可以拖放。</p>}
      {!draft.result && question.id === 'Q00-01' && <details className={styles.quickGuide}>
        <summary>第一次校勘</summary>
        <ol>
          <li>从参考案卷了解三份文件各写了什么。</li>
          <li>选一张材料卡，再选它回答的问题。放错时可撤回上一步。</li>
          <li>点「核对案卷」。已确认项目会保留，遇到困难可以查看提示或示范。</li>
        </ol>
      </details>}
      <div className={styles.mobileJump}>
        <div className="actions">
          {caseJump && <Action secondary onClick={() => document.getElementById('reference-facts')?.focus()}>回看案情</Action>}
          <Action secondary onClick={() => document.getElementById('worksheet-actions')?.focus()}>跳到核对区</Action>
        </div>
      </div>
    </div>
    {question.comparison && <div className={styles.comparison}>
      {question.comparison.map((line) => <p key={line}>{line}</p>)}
    </div>}
    {orderGroup && <fieldset className={styles.palette}>
      <legend>{orderGroup.title} · 按先后排列</legend>
      <ol className={styles.orderList}>
        {order.map((id, positionIndex) => {
          const slot = orderSlots[positionIndex]
          const locked = draft.confirmed.includes(slot.key)
          const label = orderGroup.options.find((option) => option.id === id)!.label
          return <li key={id} id={slotId(slot.key)} tabIndex={-1}>
            <p>{positionIndex + 1}. {label}</p>
            <div className="actions">
              {locked ? <Tag tone="good">已确认</Tag> : !draft.result && <>
                <Action secondary disabled={adjacent(positionIndex, -1) === -1} onClick={() => move(positionIndex, -1)}>上移</Action>
                <Action secondary disabled={adjacent(positionIndex, 1) === -1} onClick={() => move(positionIndex, 1)}>下移</Action>
              </>}
            </div>
            {draft.issues.includes(slot.key) && <p className={styles.slotHint}>{draft.hintLevel >= 2 ? slot.hint : '待复核这一位置'}</p>}
          </li>
        })}
      </ol>
    </fieldset>}
    {!draft.result && !direct && <div className={styles.palettes} aria-label="可用材料">
      {question.groups.map((group) => <fieldset className={styles.palette} key={group.id}>
        <legend>{group.title}</legend>
        <div className={styles.options}>
          {group.options.map((option) => {
            const selected = selection?.group === group.id && selection.option === option.id
            return <button key={option.id} type="button" className={styles.option} aria-pressed={selected} draggable
              onClick={() => {
                setSelection(selected ? null : { group: group.id, option: option.id })
                setMessage(selected ? '已取消选中。' : `已选中「${option.label}」，请选择栏位。`)
              }}
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', option.label)
                event.dataTransfer.effectAllowed = 'copy'
                setSelection({ group: group.id, option: option.id })
                setMessage('')
              }}>{option.label}</button>
          })}
        </div>
      </fieldset>)}
    </div>}
    <div className={styles.sheet} aria-label="校勘案卷">
      {question.rows.filter((row) => row.slots.some((slot) => slot.groupId !== question.sortGroup))
        .map((row) => <section className={styles.sheetRow} key={row.id} aria-labelledby={`${question.id}-${row.id}`}>
        <h3 id={`${question.id}-${row.id}`}>{row.label}</h3>
        <div className={styles.slots}>
          {row.slots.filter((slot) => slot.groupId !== question.sortGroup).map((slot) => {
            const group = groupMap.get(slot.groupId)!
            const key = slotKey(row.id, slot.groupId)
            const answer = group.options.find((option) => option.id === draft.answers[key])
            const confirmed = draft.confirmed.includes(key)
            const issue = draft.issues.includes(key)
            if (direct) return <fieldset className={styles.direct} key={key} id={slotId(key)} tabIndex={-1}>
              <legend>{group.title}</legend>
              {confirmed || draft.result ? <p>{answer?.label} <Tag tone="good">已确认</Tag></p> :
                <div className={styles.options}>{group.options.map((option) =>
                  <button className={styles.option} type="button" key={option.id} aria-pressed={answer?.id === option.id}
                    onClick={() => { setMessage(''); apply(key, option.id) }}>
                    {option.label}
                  </button>)}</div>}
              {issue && <p className={styles.slotHint}>{draft.hintLevel >= 2 ? slot.hint : '待复核'}</p>}
            </fieldset>
            return <div className={styles.slotCell} key={key}>
              <button id={slotId(key)} className={styles.slot} type="button" disabled={confirmed || !!draft.result}
                aria-label={`${row.label} · ${group.title}`} data-state={confirmed ? 'confirmed' : issue ? 'issue' : 'open'}
                aria-describedby={`${question.id}-${row.id}-${slot.groupId}-value`}
                data-target={selection?.group === group.id || undefined}
                onClick={() => place(key, group.id)}
                onDragOver={(event) => {
                  if (selection?.group === group.id) event.preventDefault()
                }} onDrop={(event) => { event.preventDefault(); place(key, group.id) }}>
                <small>{group.title}</small>
                <span id={`${question.id}-${row.id}-${slot.groupId}-value`}>
                  {answer?.label ?? (slot.optional ? '可留空' : '放入材料')}{confirmed && <small className={styles.confirmed}>已确认</small>}
                </span>
              </button>
              {issue && <p className={styles.slotHint}>{draft.hintLevel >= 2 ? slot.hint : '待复核'}</p>}
            </div>
          })}
        </div>
      </section>)}
    </div>
    {draft.result ? <div className={styles.feedback} role="status">
      <Tag tone="good">{draft.result === 'guided' ? '经提示形成' : '已核对'}</Tag>
      <h3>校勘说明</h3><p>{question.explanation}</p>
      <SourceList ids={question.sourceIds} />
    </div> : <>
      <div className={styles.message} role="status">
        {message || (draft.issues.length ? '已保留正确的栏位。请复核标出的材料。' : '')}
      </div>
      {firstIssue && <div><Action secondary onClick={() => document.getElementById(slotId(firstIssue))?.focus()}>跳到待复核项</Action></div>}
      {draft.hintLevel > 0 && <div className={styles.hint}><strong>提示</strong><p>{question.hint}</p>
        {draft.hintLevel >= 2 && draft.issues.length === 0 && <ul>
          {question.rows.flatMap((row) => row.slots.map((slot) =>
            <li key={slotKey(row.id, slot.groupId)}>{slot.hint}</li>))}
        </ul>}
      </div>}
      {example && <div className={styles.hint}>
        <h3>示范案卷</h3>
        <ul>{question.rows.map((row) => <li key={row.id}>{row.label} · {row.slots.map((slot) =>
          groupMap.get(slot.groupId)!.options.find((option) => option.id === slot.answer)!.label).join(' / ')}</li>)}</ul>
        <p>{question.explanation}</p>
        <Action onClick={() => { play('check'); send({ type: 'use-example' }); setSelection(null); setUndo(null) }} secondary>按示范复原</Action>
      </div>}
    </>}
    <div className={`actions ${styles.worksheetActions}`} id="worksheet-actions" tabIndex={-1} aria-label="校勘操作">
      {draft.result ? onNext && <Action onClick={onNext}>{nextLabel}</Action> : <>
        <Action disabled={!canCheck} onClick={check}>核对案卷</Action>
        {draft.hintLevel < 2 && <Action secondary onClick={() => { setMessage(''); send({ type: 'hint' }) }}>
          {draft.hintLevel === 0 ? '查看提示' : '查看进一步提示'}
        </Action>}
        <Action secondary onClick={() => setExample(!example)}>{example ? '收起示范' : '查看示范'}</Action>
        {undo && <Action secondary onClick={() => {
          send(undo)
          setUndo(null)
          setMessage('已撤回上一次改动。')
        }}>撤回上一步</Action>}
        <Action secondary disabled={!canCheck} onClick={() => {
          send({ type: 'clear-unconfirmed' })
          setSelection(null)
          setUndo(null)
          setMessage('已清除未确认的材料。')
        }}>清除未确认</Action>
      </>}
    </div>
  </section>
}
