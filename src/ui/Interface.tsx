import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { chapters, library, sourceById, type CaseFile, type LibraryEntry } from '../content/model'
import { useSession } from '../game/session'
import materialStudies from '../assets/chapter-material-studies.webp'
import styles from './Interface.module.css'

export function ArchiveMark() {
  return <span aria-hidden="true" className={styles.mark}>
    <i /><i /><i />
  </span>
}

export function ActionLink({ to, children, secondary = false }: {
  to: string
  children: ReactNode
  secondary?: boolean
}) {
  return <Link className={secondary ? styles.secondary : styles.action} to={to}>{children}</Link>
}

export function Action({ children, onClick, secondary = false, disabled = false, type = 'button' }: {
  children: ReactNode
  onClick?: () => void
  secondary?: boolean
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return <button className={secondary ? styles.secondary : styles.action}
    onClick={onClick} disabled={disabled} type={type}>{children}</button>
}

export function Tag({ children, tone = 'neutral' }: {
  children: ReactNode
  tone?: 'neutral' | 'good' | 'pending' | 'attention'
}) {
  return <span className={styles.tag} data-tone={tone}>{children}</span>
}

export function Paper({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={[styles.paper, className].filter(Boolean).join(' ')}>{children}</section>
}

export function PageHeading({ title, description, above }: { title: string; description?: string; above?: ReactNode }) {
  return <header className={styles.pageHeading}>
    {above && <div className={styles.eyebrow}>{above}</div>}
    <h1>{title}</h1>
    {description && <p>{description}</p>}
  </header>
}

export function ChapterArt({ chapterId = 'CH01', className }: { chapterId?: string; className?: string }) {
  const index = chapters.findIndex((item) => item.id === chapterId)
  return <div aria-hidden="true" className={[styles.chapterArt, className].filter(Boolean).join(' ')}>
    <img src={materialStudies} alt="" decoding="async" style={{
      '--art-col': `${-(index % 3 + 0.5) * 100 / 3}%`,
      '--art-row': index < 3 ? '-25%' : '-75%',
    } as CSSProperties} />
  </div>
}

export function SourceList({ ids }: { ids: string[] }) {
  const { send } = useSession()
  if (!ids.length) return null
  return <details className={styles.sources}>
    <summary>查看出处</summary>
    <ul>
      {ids.map((id) => {
        const source = sourceById.get(id)
        return source && <li key={id}>
          <a href={source.url} target="_blank" rel="noreferrer" onClick={() => {
            if (id === 'H17') send({ type: 'read-court-source' })
          }}>{source.title}{source.links[0] && <span> · {source.links[0].label}</span>}</a>
          <p>{source.credit}</p>
          <p>{source.locator}</p>
          {source.links.length > 1 && <p className="actions">{source.links.slice(1).map((link) =>
            <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label}</a>)}</p>}
        </li>
      })}
    </ul>
  </details>
}

export function CaseFacts({ file = library.case }: { file?: CaseFile }) {
  return <div className={styles.caseFacts}>
    <Tag tone={file.category === '面向未来的假设案例' ? 'pending' : 'neutral'}>{file.category}</Tag>
    <ul>{file.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
  </div>
}

export function ReadingCard({ entry }: { entry: LibraryEntry }) {
  return <Paper>
    <div className={styles.readingCard}>
      <Tag>{entry.label}</Tag><h3>{entry.title}</h3><p>{entry.body}</p>
      <SourceList ids={entry.sourceIds} />
    </div>
  </Paper>
}

export function SaveLabel() {
  const { progress, status, savedAt } = useSession()
  if (!progress) return null
  const labels = {
    loading: '正在读取',
    empty: '还未保存',
    saving: '正在保存',
    saved: '调查已保存',
    recovered: '已恢复备份',
    unavailable: '仅保留本次会话',
    conflict: '发现更新存档',
  }
  return <span className={styles.saveLabel} aria-live="polite"
    title={savedAt ? `最近保存于 ${new Date(savedAt).toLocaleString('zh-CN')}` : undefined}>
    <i aria-hidden="true" data-status={status} />{labels[status]}
  </span>
}

export function SaveNotice() {
  const { status, reload } = useSession()
  if (status !== 'unavailable' && status !== 'conflict' && status !== 'recovered') return null
  const message = {
    unavailable: '未能读取或写入本机档案。本次可以继续调查，重新打开后可能无法恢复这段进度。',
    conflict: '另一张标签页已经保存了更新的档案。本页暂时保留当前调查。',
    recovered: '已从上一个完整档案恢复。',
  }[status]
  return <div className={styles.notice} role="status">
    <span>{message}</span>
    {status === 'conflict' && <button className={styles.secondary} onClick={() => { void reload() }}>载入最新存档</button>}
  </div>
}
