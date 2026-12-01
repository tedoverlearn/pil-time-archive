import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { IncompatibleSave, loadSave, SaveConflict, writeSave } from '../persistence/save'
import { campaignReducer, createCampaign, type Campaign, type CampaignAction } from './campaign'

export type SaveStatus = 'loading' | 'empty' | 'saving' | 'saved' | 'recovered' | 'unavailable' | 'conflict'

type Session = {
  progress: Campaign | null
  status: SaveStatus
  savedAt: string | null
  send: (action: CampaignAction) => void
  start: (name: string) => void
  reload: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

type SessionAction = CampaignAction | { type: 'replace'; progress: Campaign | null }

function reduceSession(progress: Campaign | null, action: SessionAction): Campaign | null {
  if (action.type === 'replace') return action.progress
  return progress ? campaignReducer(progress, action) : null
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [progress, send] = useReducer(reduceSession, null)
  const [status, setStatus] = useState<SaveStatus>('loading')
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const persistence = useRef({
    revision: null as number | null,
    generation: 0,
    sequence: 0,
    writable: false,
    scheduled: null as Campaign | null,
    queue: Promise.resolve(),
  })

  const reload = useCallback(async () => {
    const state = persistence.current
    const generation = ++state.generation
    state.writable = false
    setStatus('loading')
    await state.queue
    try {
      const loaded = await loadSave()
      if (state.generation !== generation) return
      state.revision = loaded.revision
      state.scheduled = loaded.snapshot?.progress ?? null
      state.writable = true
      send({ type: 'replace', progress: state.scheduled })
      setSavedAt(loaded.snapshot?.savedAt ?? null)
      setStatus(loaded.recovered ? 'recovered' : loaded.snapshot ? 'saved' : 'empty')
    } catch {
      if (state.generation === generation) setStatus('unavailable')
    }
  }, [])

  useEffect(() => { void reload() }, [reload])

  useEffect(() => {
    const state = persistence.current
    if (!progress || state.scheduled === progress || !state.writable) return
    state.scheduled = progress
    const generation = state.generation
    const sequence = ++state.sequence
    setStatus('saving')
    state.queue = state.queue.then(async () => {
      if (state.generation !== generation || !state.writable) return
      try {
        const snapshot = await writeSave(progress, state.revision)
        state.revision = snapshot.revision
        if (state.generation === generation && state.sequence === sequence) {
          setSavedAt(snapshot.savedAt)
          setStatus('saved')
        }
      } catch (error) {
        state.writable = false
        if (state.generation !== generation) return
        setStatus(error instanceof SaveConflict ? 'conflict' : 'unavailable')
        if (error instanceof IncompatibleSave) setSavedAt(null)
      }
    })
  }, [progress])

  function start(name: string) {
    const runId = globalThis.crypto?.randomUUID?.() ?? String(Date.now())
    send({ type: 'replace', progress: createCampaign(name, runId) })
  }

  return <SessionContext.Provider value={{ progress, status, savedAt, send, start, reload }}>
    {children}
  </SessionContext.Provider>
}

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('调查会话未挂载')
  return session
}
