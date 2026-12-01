import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

type Cue = 'paper' | 'check' | 'seal'
type Preferences = { sound: boolean; reduceMotion: boolean; instantDialogue: boolean }
type Experience = {
  preferences: Preferences
  reducedMotion: boolean
  soundAvailable: boolean
  update: (key: keyof Preferences, value: boolean) => void
  play: (cue: Cue) => void
}

const defaults: Preferences = { sound: false, reduceMotion: false, instantDialogue: false }
const key = 'pil-experience-1'
const motionQuery = '(prefers-reduced-motion: reduce)'
const ExperienceContext = createContext<Experience | null>(null)
let audio: AudioContext | undefined

function initialPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    return {
      sound: saved?.sound === true,
      reduceMotion: saved?.reduceMotion === true,
      instantDialogue: saved?.instantDialogue === true,
    }
  } catch {
    return defaults
  }
}

const cues: Record<Cue, number[]> = { paper: [330], check: [414, 552], seal: [330, 440, 552] }

function playCue(cue: Cue) {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'closed') return
    if (audio.state !== 'running') void audio.resume().catch(() => {})
    const start = audio.currentTime
    for (const [index, frequency] of cues[cue].entries()) {
      const time = start + index * 0.055
      const note = audio.createOscillator()
      const volume = audio.createGain()
      const length = cue === 'paper' ? .075 : .145
      note.type = cue === 'paper' ? 'triangle' : 'sine'
      note.frequency.value = frequency
      volume.gain.setValueAtTime(.0001, time)
      volume.gain.exponentialRampToValueAtTime(.055, time + .018)
      volume.gain.exponentialRampToValueAtTime(.0001, time + length)
      note.connect(volume).connect(audio.destination)
      note.start(time)
      note.stop(time + length)
      note.onended = () => { note.disconnect(); volume.disconnect() }
    }
  } catch {
    // The visual and textual feedback remain available if the browser blocks audio.
  }
}

export function ExperienceProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(initialPreferences)
  const [systemMotion, setSystemMotion] = useState(() => window.matchMedia(motionQuery).matches)
  const reducedMotion = preferences.reduceMotion || systemMotion
  const soundAvailable = typeof window.AudioContext === 'function'

  useEffect(() => {
    const query = window.matchMedia(motionQuery)
    const change = (event: MediaQueryListEvent) => setSystemMotion(event.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reducedMotion)
  }, [reducedMotion])

  function update(setting: keyof Preferences, value: boolean) {
    const next = { ...preferences, [setting]: value }
    setPreferences(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Settings still apply for the current session.
    }
    if (setting === 'sound' && soundAvailable) {
      if (value) playCue('paper')
      else if (audio?.state === 'running') void audio.suspend().catch(() => {})
    }
  }

  return <ExperienceContext.Provider value={{ preferences, reducedMotion, soundAvailable, update,
    play: (cue) => { if (soundAvailable && preferences.sound) playCue(cue) },
  }}>{children}</ExperienceContext.Provider>
}

export function useExperience() {
  const experience = useContext(ExperienceContext)
  if (!experience) throw new Error('体验设置未挂载')
  return experience
}
