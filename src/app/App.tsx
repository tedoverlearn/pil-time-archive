import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { HashRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { ArchivePage, EnrollmentPage, HomePage } from '../features/home/ArchivePages'
import { PracticePage, PuzzlePage } from '../features/puzzles/PuzzlePage'
import { chapterById, type Chapter } from '../content/model'
import { nextChapter, unlocked, type Campaign } from '../game/campaign'
import { createProgress, resumePath, routesFor, stages, type Progress } from '../game/rules'
import { SessionProvider, useSession } from '../game/session'
import { ActionLink, ArchiveMark, PageHeading, SaveLabel, SaveNotice } from '../ui/Interface'
import { AchievementNotice, SettingsControl } from '../ui/ExperienceControls'
import { ExperienceProvider } from '../ui/experience'
import styles from './App.module.css'

const FinalePage = lazy(() => import('../features/finale/FinalePage'))
const chapterViews = () => import('../features/chapters/ChapterPages')
const ChapterPage = lazy(() => chapterViews().then(({ ChapterPage }) => ({ default: ChapterPage })))
const DialoguePage = lazy(() => chapterViews().then(({ DialoguePage }) => ({ default: DialoguePage })))
const MapPage = lazy(() => chapterViews().then(({ MapPage }) => ({ default: MapPage })))
const StudyPage = lazy(() => chapterViews().then(({ StudyPage }) => ({ default: StudyPage })))
const archiveViews = () => import('../features/archive/CollectionPages')
const ReceiptPage = lazy(() => archiveViews().then(({ ReceiptPage }) => ({ default: ReceiptPage })))
const CollectionPage = lazy(() => archiveViews().then(({ CollectionPage }) => ({ default: CollectionPage })))
const CollectionEntry = lazy(() => archiveViews().then(({ CollectionEntry }) => ({ default: CollectionEntry })))
const TimelinePage = lazy(() => archiveViews().then(({ TimelinePage }) => ({ default: TimelinePage })))
const AchievementsPage = lazy(() => archiveViews().then(({ AchievementsPage }) => ({ default: AchievementsPage })))

function Screen({ render }: { render: (progress: Campaign) => ReactNode }) {
  const { progress, status } = useSession()
  if (status === 'loading') return <p className={styles.loading} role="status">正在读取档案……</p>
  if (!progress) return <Navigate to="/enroll" replace />
  return render(progress)
}

function ChapterScreen({ minimum = 'ready', render }: {
  minimum?: Progress['stage']
  render: (chapter: Chapter, record: Progress, campaign: Campaign, task?: string) => ReactNode
}) {
  const { chapterId, questionId } = useParams()
  const chapter = chapterId && chapterById.get(chapterId)
  if (!chapter) return <Navigate to="/chapters" replace />
  return <Screen render={(progress) => {
    if (!unlocked(progress, chapter.id)) return <div className="page">
      <PageHeading title="章节尚未开放" description="前序案卷归档后开放此章。" />
      <ActionLink to="/chapters">返回历史地图</ActionLink>
    </div>
    const record = progress.records[chapter.id] ?? createProgress(progress.name, progress.runId, chapter)
    if (stages.indexOf(record.stage) < stages.indexOf(minimum)) return <Navigate to={resumePath(record, chapter)} replace />
    return render(chapter, record, progress, questionId)
  }} />
}

function Frame() {
  const { pathname } = useLocation()
  const { progress } = useSession()
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)

  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return <div className={styles.frame}>
    <button type="button" className={styles.skip} onClick={() => main.current?.focus()}>跳转到主内容</button>
    <header className={styles.header}>
      <div className={styles.navbar}>
        <Link to="/" className={styles.brand} aria-label="时空档案局首页">
          <ArchiveMark /><span>PIL<span className={styles.brandDivider} />时空档案局</span>
        </Link>
        {progress && <nav aria-label="主导航">
          <NavLink to="/archive">档案局</NavLink>
          <NavLink to="/chapters">历史地图</NavLink>
          <NavLink to="/collection">馆藏</NavLink>
          <NavLink to="/timeline">时间轴</NavLink>
          <NavLink to="/achievements">成就</NavLink>
        </nav>}
        <div className={styles.headerTools}><div className={styles.headerSave}><SaveLabel /></div><SettingsControl /></div>
      </div>
    </header>
    <main ref={main} tabIndex={-1} className={styles.main}>
      <SaveNotice />
      <AchievementNotice progress={progress} />
      <div key={pathname} className={styles.route}>
      <Suspense fallback={<p className={styles.loading} role="status">正在打开档案……</p>}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/enroll" element={<EnrollmentPage />} />
        <Route path="/archive" element={<Screen render={(progress) => <ArchivePage progress={progress} />} />} />
        <Route path="/chapters" element={<Screen render={(progress) => <MapPage progress={progress} />} />} />
        <Route path="/chapters/:chapterId" element={<ChapterScreen render={(chapter, record) => <ChapterPage chapter={chapter} progress={record} />} />} />
        <Route path="/chapters/:chapterId/dialogue" element={<ChapterScreen minimum="dialogue" render={(chapter, record) => <DialoguePage key={chapter.id} chapter={chapter} progress={record} />} />} />
        <Route path="/chapters/:chapterId/study" element={<ChapterScreen minimum="study" render={(chapter, record) => <StudyPage chapter={chapter} progress={record} />} />} />
        <Route path="/play/:chapterId/:questionId" element={<ChapterScreen minimum="puzzle" render={(chapter, record, _, questionId) =>
          record.stage !== 'puzzle' || chapter.questions[record.questionIndex].id !== questionId
            ? <Navigate to={resumePath(record, chapter)} replace /> : <PuzzlePage chapter={chapter} progress={record} />} />} />
        <Route path="/chapters/:chapterId/receipt" element={<ChapterScreen minimum="report" render={(chapter, record, progress) =>
          <ReceiptPage chapter={chapter} record={record} progress={progress} />} />} />
        <Route path="/practice/:chapterId" element={<ChapterScreen minimum="report" render={(chapter) => <PracticePage key={chapter.id} chapter={chapter} />} />} />
        <Route path="/collection" element={<Screen render={(progress) => <CollectionPage progress={progress} />} />} />
        <Route path="/collection/:id" element={<Screen render={(progress) => <CollectionEntry progress={progress} />} />} />
        <Route path="/timeline" element={<Screen render={(progress) => <TimelinePage progress={progress} />} />} />
        <Route path="/achievements" element={<Screen render={(progress) => <AchievementsPage progress={progress} />} />} />
        <Route path="/finale" element={<Screen render={(progress) => {
          const next = nextChapter(progress)
          return next ? <Navigate to={routesFor(next).intro} replace /> : <FinalePage progress={progress} />
        }} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      </div>
    </main>
    <footer className={styles.footer}><span>PIL: THE TIME ARCHIVE</span><span>国际私法课程作品</span></footer>
  </div>
}

export function App() {
  return <HashRouter><ExperienceProvider><SessionProvider><Frame /></SessionProvider></ExperienceProvider></HashRouter>
}
