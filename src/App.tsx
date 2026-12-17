import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CrtOverlay } from './components/CrtOverlay'
import { FloatingHearts } from './components/FloatingHearts'
import { PixelWipe } from './components/PixelWipe'
import { SoundToggle } from './components/SoundToggle'
import { OverlayRootContext } from './lib/overlay'
import { LoadingScreen } from './screens/LoadingScreen'
import { QuestionScreen } from './screens/QuestionScreen'
import { WinScreen } from './screens/WinScreen'
import type { Screen, WipePhase } from './types'

/** ?play skips the loader and goes straight to the question. */
const initialScreen = (): Screen =>
  new URLSearchParams(window.location.search).has('play') ? 'question' : 'loading'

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
  const [screen, setScreen] = useState<Screen>(initialScreen)
  const [attempts, setAttempts] = useState(0)
  const [wipe, setWipe] = useState<WipePhase>('hold')
  const [overlayRoot, setOverlayRoot] = useState<HTMLElement | null>(null)
  const pending = useRef<Screen | null>(null)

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
  const go = useCallback((next: Screen) => {
    pending.current = next
    setWipe((phase) => (phase === 'idle' ? 'cover' : phase))
  }, [])

  const onCovered = useCallback(() => {
    const next = pending.current
    pending.current = null
    if (next) setScreen(next)
    setWipe('reveal')
  }, [])

  const onRevealed = useCallback(() => setWipe(pending.current ? 'cover' : 'idle'), [])

  const toQuestion = useCallback(() => go('question'), [go])
  const toWin = useCallback(
    (count: number) => {
      setAttempts(count)
      go('win')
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
              key={screen}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0.2 : 0 }}
            >
              {screen === 'loading' && <LoadingScreen onStart={toQuestion} />}
              {screen === 'question' && <QuestionScreen onYes={toWin} />}
              {screen === 'win' && <WinScreen attempts={attempts} onReplay={toQuestion} />}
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
