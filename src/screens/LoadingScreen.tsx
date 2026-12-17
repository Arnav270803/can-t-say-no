import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GameTitle } from '../components/GameTitle'
import { Hud } from '../components/Hud'
import { PixelHeart } from '../components/PixelHeart'
import { PixelSprite } from '../components/PixelSprite'
import { Tagline } from '../components/Tagline'
import { TypedText } from '../components/TypedText'
import { PLAYER_NAME } from '../config'
import { sfx } from '../lib/sound'
import { ARROW_RIGHT } from '../lib/sprites'
import { useNeverEndingProgress } from '../lib/useNeverEndingProgress'

const LINES = [
  'LOADING COURAGE...',
  'INSERT COIN TO CONTINUE...',
  'CONVINCING MY HEART TO BEHAVE...',
  '99%... ALMOST...',
  'YOU LOOK LOVELY TODAY BTW...',
  'POLISHING PICKUP LINES...',
  'DO NOT REFRESH. SERIOUSLY.',
]
const LINE_MS = 2200
const PRESS_START_MS = 8000
const SECRET_TAPS = 5
const TAP_WINDOW_MS = 1200
const SEGMENTS = 20

/**
 * A loader that never finishes. Hidden ways through: ?play in the URL
 * (handled by App), tapping the title 5 times, or PRESS START after ~8 s.
 */
export function LoadingScreen({ onStart }: { onStart: () => void }) {
  const [line, setLine] = useState(0)
  const [canStart, setCanStart] = useState(false)
  const taps = useRef({ count: 0, last: 0 })
  const started = useRef(false)

  const start = useCallback(() => {
    if (started.current) return
    started.current = true
    sfx.start()
    onStart()
  }, [onStart])

  useEffect(() => {
    const id = window.setInterval(() => setLine((l) => (l + 1) % LINES.length), LINE_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const id = window.setTimeout(() => setCanStart(true), PRESS_START_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!canStart) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        start()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canStart, start])

  const onTitleTap = () => {
    const now = performance.now()
    const t = taps.current
    t.count = now - t.last < TAP_WINDOW_MS ? t.count + 1 : 1
    t.last = now
    sfx.blip()
    if (t.count >= SECRET_TAPS) start()
  }

  return (
    <div className="screen" data-testid="screen-loading">
      <Hud left={`1UP  ${PLAYER_NAME}`} right="HI 99999" />

      {/* weighted spacers keep title, heart and loading bar evenly spread on any screen height */}
      <div className="flex w-full max-w-[560px] flex-1 flex-col items-center">
        <div className="min-h-[16px] grow-3" />
        <GameTitle size="hero" onTap={onTitleTap} />
        <Tagline className="mt-5">a love story in 8-bit</Tagline>

        <div className="min-h-[20px] grow-2 tiny:hidden" />
        <HeroHeart className="tiny:hidden" />
        <div className="min-h-[20px] grow-2" />

        <div className="w-full max-w-[440px] lg:max-w-[528px]">
          <LoadingBar line={LINES[line]} lineKey={line} />

          <div className="mt-6 flex h-[32px] items-center justify-center lg:h-[38px]">
            <AnimatePresence>
              {canStart && (
                <motion.button
                  type="button"
                  data-testid="press-start"
                  onClick={start}
                  className="px-4 py-2 font-pixel text-[12px] leading-none text-gold lg:text-[14px]"
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 16 }}
                >
                  <span className="flex animate-blink items-center gap-3">
                    <PixelSprite sprite={ARROW_RIGHT} size={8} />
                    PRESS START
                  </span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          <p className="mt-2 text-center font-vt text-[20px] leading-tight text-blush/75 lg:text-[24px]">
            Hold on… something important is loading.
          </p>
        </div>
        <div className="min-h-[12px] grow-[2.5]" />
      </div>
    </div>
  )
}

const HEART_SIZE = 'w-[126px] md:w-[144px] lg:w-[162px]'

function HeroHeart({ className = '' }: { className?: string }) {
  return (
    <div className={`relative grid shrink-0 place-items-center py-3 ${className}`} aria-hidden="true">
      {/* heartbeat: pixel echoes ripple out on the "lub" and the "dub" */}
      <PixelHeart tone="pink" className={`heart-echo col-start-1 row-start-1 ${HEART_SIZE}`} />
      <PixelHeart tone="blush" className={`heart-echo heart-echo--dub col-start-1 row-start-1 ${HEART_SIZE}`} />
      <PixelHeart
        tone="pink"
        className={`col-start-1 row-start-1 animate-beat drop-shadow-[6px_6px_0_#6b0a38] ${HEART_SIZE}`}
      />
      <PixelHeart variant="mini" tone="blush" size={14} className="absolute top-[36%] -left-[38px] animate-bob" />
      <PixelHeart
        variant="mini"
        tone="gold"
        size={14}
        className="absolute -top-[12px] -right-[30px] animate-bob [animation-delay:0.5s]"
      />
      <PixelHeart
        variant="mini"
        tone="pink"
        size={21}
        className="absolute -right-[44px] bottom-[4%] animate-bob [animation-delay:1s]"
      />
    </div>
  )
}

function LoadingBar({ line, lineKey }: { line: string; lineKey: number }) {
  const progress = useNeverEndingProgress()
  const pct = Math.min(99, Math.floor(progress))
  const perSegment = 100 / SEGMENTS
  const filled = Math.min(SEGMENTS - 1, Math.floor(progress / perSegment))
  // the next block fills in quarters, so the stall visibly creeps back and forth
  const partial = Math.floor(((progress - filled * perSegment) / perSegment) * 4) / 4

  return (
    <div>
      <div className="mb-5 flex min-h-[40px] items-end justify-between gap-4 lg:min-h-[48px]">
        <p className="min-w-0 flex-1 font-pixel text-[10px] leading-[1.8] text-cream lg:text-[12px]">
          <TypedText key={lineKey} segments={[{ text: line }]} speed={34} />
        </p>
        <p
          className="shrink-0 font-pixel text-[28px] leading-none text-gold text-px-shadow-sm lg:text-[34px]"
          aria-hidden="true"
        >
          {pct}
          <span className="text-[12px] lg:text-[14px]">%</span>
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Loading"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="px-panel flex gap-[3px] p-[5px]"
      >
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span key={i} className="relative h-[20px] flex-1 bg-wine-700 min-[400px]:h-[22px] lg:h-[26px]">
            {i < filled && (
              <span className="absolute inset-0 bg-pink shadow-[inset_0_-4px_0_#b8125f,inset_0_4px_0_#ff85b8]" />
            )}
            {i === filled && partial > 0 && (
              <span
                className="absolute inset-y-0 left-0 animate-blink bg-gold shadow-[inset_0_-4px_0_#c48f22,inset_0_4px_0_#fff0c2]"
                style={{ width: `${partial * 100}%` }}
              />
            )}
          </span>
        ))}
      </div>
    </div>
  )
}
