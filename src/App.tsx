import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CrtOverlay } from './components/CrtOverlay'
import { FloatingHearts } from './components/FloatingHearts'
import { PixelWipe } from './components/PixelWipe'
import { SoundToggle } from './components/SoundToggle'
import { STEPS } from './flow'
import { OverlayRootContext } from './lib/overlay'
import { unlockAudioOnFirstGesture } from './lib/sound'
import { LoadingScreen } from './screens/LoadingScreen'
import { WinScreen } from './screens/WinScreen'
import type { Answers, Scene, WipePhase } from './types'

/** ?q=N jumps straight to question N (for testing); ?play skips the loader to question 1. */
function initialScene(): Scene {
  const params = new URLSearchParams(window.location.search)
  const q = Number(params.get('q'))
  if (params.has('q') && Number.isInteger(q)) return Math.min(STEPS.length, Math.max(1, q)) - 1
  return params.has('play') ? 0 : 'loading'
}

const sceneKey = (scene: Scene) => (typeof scene === 'number' ? STEPS[scene].id : scene)

/** Resolves once both pixel fonts are in (or after `timeoutMs`), so the boot reveal never shows fallback type. */
function fontsReady(timeoutMs: number): Promise<void> {
  const loads = Promise.all([document.fonts.load('16px "Press Start 2P"'), document.fonts.load('16px "VT323"')])
  const timeout = new Promise((resolve) => window.setTimeout(resolve, timeoutMs))
  return Promise.race([loads, timeout])
    .catch(() => undefined)
    .then(() => undefined)
}

export default function App() {
  const reduced = useReducedMotion() ?? false
  const [scene, setScene] = useState<Scene>(initialScene)
  /** her answers to every question so far: the one object that gets handed on */
  const [answers, setAnswers] = useState<Answers>({})
  const [wipe, setWipe] = useState<WipePhase>('hold')
  const [overlayRoot, setOverlayRoot] = useState<HTMLElement | null>(null)
  const pending = useRef<Scene | null>(null)

  // Sound is on from the start: her first tap, click or key press anywhere unlocks it.
  useEffect(() => unlockAudioOnFirstGesture(), [])

  // Boot: the screen starts covered in pixels and dissolves in once the fonts are ready.
  useEffect(() => {
    let alive = true
    void fontsReady(1500).then(() => {
      if (alive) setWipe((phase) => (phase === 'hold' ? 'reveal' : phase))
    })
    return () => {
      alive = false
    }
  }, [])

  /** Pixel-wipe to another screen. Calls made mid-transition are queued. */
  const go = useCallback((next: Scene) => {
    pending.current = next
    setWipe((phase) => (phase === 'idle' ? 'cover' : phase))
  }, [])

  const onCovered = useCallback(() => {
    const next = pending.current
    pending.current = null
    if (next !== null) setScene(next)
    setWipe('reveal')
  }, [])

  const onRevealed = useCallback(() => setWipe(pending.current !== null ? 'cover' : 'idle'), [])

  const toFirstStep = useCallback(() => go(0), [go])
  /** A step stores an answer mid-step (e.g. Q3's pick, which she can still change). */
  const updateAnswers = useCallback((answer: Answers) => setAnswers((prev) => ({ ...prev, ...answer })), [])
  /** A step finished: keep its answer, then on to the next step (or the win screen). */
  const finishStep = useCallback(
    (index: number, answer: Answers) => {
      setAnswers((prev) => ({ ...prev, ...answer }))
      go(index + 1 < STEPS.length ? index + 1 : 'win')
    },
    [go],
  )

  return (
    <MotionConfig reducedMotion="user">
      <OverlayRootContext value={overlayRoot}>
        <div className="stage-bg fixed inset-x-0 top-0 h-dvh overflow-hidden">
          <FloatingHearts />
          <div className="floor" aria-hidden="true" />

          <AnimatePresence mode="wait" initial={false}>
            <motion.main
              key={sceneKey(scene)}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0.2 : 0 }}
            >
              {scene === 'loading' && <LoadingScreen onStart={toFirstStep} />}
              {typeof scene === 'number' && (
                <StepScene index={scene} saved={answers} onUpdate={updateAnswers} onDone={finishStep} />
              )}
              {scene === 'win' && (
                <WinScreen attempts={answers.q1?.noAttempts ?? 0} pick={answers.q3} onReplay={toFirstStep} />
              )}
            </motion.main>
          </AnimatePresence>

          {/* runaway NO, pop-ups and effects are portalled here (see lib/overlay.ts) */}
          <div ref={setOverlayRoot} className="pointer-events-none fixed inset-0 z-50" />

          <SoundToggle />
          <PixelWipe phase={wipe} onCovered={onCovered} onRevealed={onRevealed} />
          <CrtOverlay />
        </div>
      </OverlayRootContext>
    </MotionConfig>
  )
}

/** Renders question step `index` from the flow. */
function StepScene({
  index,
  saved,
  onUpdate,
  onDone,
}: {
  index: number
  saved: Answers
  onUpdate: (answer: Answers) => void
  onDone: (index: number, answer: Answers) => void
}) {
  const { Screen, stage } = STEPS[index]
  return (
    <Screen
      level={index + 1}
      stage={stage}
      saved={saved}
      onUpdate={onUpdate}
      onDone={(answer) => onDone(index, answer)}
    />
  )
}
