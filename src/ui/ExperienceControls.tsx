import { useEffect, useRef, useState } from 'react'
import { achievements, earnedAchievements, type Campaign } from '../game/campaign'
import { useExperience } from './experience'
import styles from './ExperienceControls.module.css'

export function SettingsControl() {
  const { preferences, soundAvailable, update } = useExperience()
  const dialog = useRef<HTMLDialogElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={button} type="button" className={styles.settingsButton} aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>设置</button>
    <dialog ref={dialog} className={styles.settings} aria-labelledby="settings-heading" onClose={() => button.current?.focus()}>
      <h2 id="settings-heading">体验设置</h2>
      <div className={styles.options}>
        <label><input type="checkbox" checked={soundAvailable && preferences.sound} disabled={!soundAvailable}
          onChange={(event) => update('sound', event.target.checked)} />
          <span><strong>音效</strong><small>{soundAvailable ? '只在翻阅、核对和签发时播放短音。' : '当前浏览器无法播放短音。'}</small></span></label>
        <label><input type="checkbox" checked={preferences.reduceMotion} onChange={(event) => update('reduceMotion', event.target.checked)} />
          <span><strong>减少动画</strong><small>即时显示画面与对白。也会遵从设备的减少动态效果设置。</small></span></label>
        <label><input type="checkbox" checked={preferences.instantDialogue} onChange={(event) => update('instantDialogue', event.target.checked)} />
          <span><strong>对话即时显示</strong><small>对白一次显示全文，可保留页面转场。</small></span></label>
      </div>
      <form method="dialog"><button type="submit" className={styles.close}>完成</button></form>
    </dialog>
  </>
}

export function AchievementNotice({ progress }: { progress: Campaign | null }) {
  const previous = useRef<{ runId: string; ids: Set<string> } | null>(null)
  const [notice, setNotice] = useState<string[]>([])
  useEffect(() => {
    if (!progress) { previous.current = null; setNotice([]); return }
    const ids = new Set(earnedAchievements(progress).filter((id): id is string => typeof id === 'string'))
    const last = previous.current
    previous.current = { runId: progress.runId, ids }
    if (!last || last.runId !== progress.runId) { setNotice([]); return }
    const unlocked = achievements.filter((item) => ids.has(item.id) && !last.ids.has(item.id)).map((item) => item.title)
    if (unlocked.length > 0) setNotice(unlocked)
  }, [progress])
  useEffect(() => {
    if (notice.length === 0) return
    const timer = window.setTimeout(() => setNotice([]), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])
  return <div className={styles.announcer} role="status">
    {notice.length > 0 && <div className={styles.toast}><strong>成就解锁</strong><span>{notice.join('、')}</span></div>}
  </div>
}
